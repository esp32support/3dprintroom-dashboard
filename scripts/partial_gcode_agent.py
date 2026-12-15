"""LAN-side helper: grams used PER COLOUR by prints that were stopped or failed.

The cloud worker records how far a stopped print got (/api/print-partial: pct). This script runs on a computer on
the same network as the Bambu A1, pulls that print's .3mf from the printer's SD card (/cache, read-only FTPS),
adds up the extrusion per tool up to that percentage (gcode M73 P<pct> markers = the printer's own progress) and
writes grams per colour back to the same entry. The dashboard then shows them next to the quick estimate.
It never uploads, deletes or renames anything on the printer and never touches spool weights.

Secrets stay out of the repo. Set before running (or the script asks):
  SYNC_SECRET          the dashboard's LOCAL_SYNC_SECRET
  PRINTER_ACCESS_CODE  the A1's LAN access code
Optional: PRINTER_IP (default 192.168.1.254)

  python partial_gcode_agent.py            one pass
  python partial_gcode_agent.py --watch    repeat every 5 minutes
  python partial_gcode_agent.py --selftest check the parser, no network
"""
import ftplib
import getpass
import io
import json
import math
import os
import re
import ssl
import sys
import time
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

BASE = "https://3dprintroom-dashboard.pages.dev"
IP = os.environ.get("PRINTER_IP", "192.168.1.254")
UA = "Mozilla/5.0 (compatible; partial-gcode-agent)"   # Cloudflare rejects the default Python UA
AREA = math.pi * (1.75 / 2) ** 2                          # mm^2 of 1.75 mm filament


def per_tool_progress(lines, pct):
    """Return (mm per tool when progress first reached pct, mm per tool for the whole file).

    shortcut: every positive E move counts, so un-retracts are included; they scale with real extrusion, and the
    result is only used as a ratio against the slicer's own grams, so it cancels out. Upgrade if a print ever
    retracts very unevenly between colours.
    """
    tool, rel, reached = 0, True, False
    totals, at_pct = {}, {}
    for line in lines:
        if line.startswith(";"):
            continue
        if line.startswith("M83"):
            rel = True
        elif line.startswith("M82"):
            rel = False
        elif line.startswith("M73 "):
            m = re.search(r"P(\d+)", line)
            if m and not reached and int(m.group(1)) >= pct:
                reached, at_pct = True, dict(totals)
        elif re.match(r"T\d+\s*$", line):
            if int(line[1:]) < 200:                      # T255 / T1000 are "no tool" markers
                tool = int(line[1:])
        elif rel and line.startswith("G1") and " E" in line:
            m = re.search(r" E(-?[\d.]+)", line)
            if m and float(m.group(1)) > 0:
                totals[tool] = totals.get(tool, 0.0) + float(m.group(1))
    return at_pct, totals


def per_colour(gcode_lines, slicer, pct):
    """slicer: {filament id: (type, colour, used_g)}. Tool Tn is filament id n+1 (confirmed on the RM52 shroud)."""
    at_pct, totals = per_tool_progress(gcode_lines, pct)
    out = []
    for t in sorted(totals):
        fid = str(t + 1)
        if fid not in slicer or totals[t] <= 0:
            continue
        typ, colour, grams = slicer[fid]
        out.append({"material": typ, "color": colour, "grams": grams * at_pct.get(t, 0.0) / totals[t]})
    return out


def selftest():
    g = ["M83", "T0", "G1 X1 E10", "M73 P10 R9", "G1 X2 E10", "T1", "G1 X3 E4", "M73 P50 R5", "G1 X4 E10", "T0", "G1 E10"]
    at, tot = per_tool_progress(g, 50)
    assert tot == {0: 30.0, 1: 14.0}, tot
    assert at == {0: 20.0, 1: 4.0}, at
    pc = per_colour(g, {"1": ("PETG", "#000000", 90.0), "2": ("PLA", "#000000", 4.0)}, 50)
    assert [round(c["grams"], 1) for c in pc] == [60.0, 1.1], pc
    print("selftest ok")


class ImplicitFTPS(ftplib.FTP_TLS):
    """Bambu printers speak implicit FTPS: TLS from the first byte on port 990."""

    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self._sock = None

    @property
    def sock(self):
        return self._sock

    @sock.setter
    def sock(self, value):
        if value is not None and not isinstance(value, ssl.SSLSocket):
            value = self.context.wrap_socket(value)
        self._sock = value


def api(secret, path, body=None):
    req = urllib.request.Request(BASE + path, headers={"X-Sync-Secret": secret, "User-Agent": UA, "Content-Type": "application/json"},
                                 data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def one_pass(secret, code):
    pending = []
    for key, p in api(secret, "/api/print-partial")["partials"].items():
        pct = p.get("pct") or (round(p["layer"] / p["totalLayers"] * 100) if p.get("layer") and p.get("totalLayers") else 0)
        if pct > 0 and "perColour" not in p and p.get("outcome") in ("FAILED", "IDLE", "PAUSE"):
            pending.append((key, pct))
    if not pending:
        print("nothing pending")
        return

    ctx = ssl.create_default_context()
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
    ftp = ImplicitFTPS(context=ctx)
    ftp.connect(IP, 990, timeout=20)
    ftp.login("bblp", code)
    ftp.prot_p()
    cached = [n.split("/")[-1] for n in ftp.nlst("/cache") if n.lower().endswith(".3mf")]

    for key, pct in pending:
        name, start = key.rsplit("__", 1)
        match = sorted((f for f in cached if name.lower() in f.lower()),
                       key=lambda f: ftp.sendcmd(f"MDTM /cache/{f}"), reverse=True)
        if not match:
            print(f"{key}: no .3mf in /cache yet (it is only kept until the next print of that project)")
            continue
        print(f"{key}: {pct}% from {match[0]} (printer file dated {ftp.sendcmd('MDTM /cache/' + match[0])[4:]} UTC), downloading ...")
        buf = io.BytesIO()
        ftp.retrbinary(f"RETR /cache/{match[0]}", buf.write)
        z = zipfile.ZipFile(buf)
        slicer = {f.get("id"): (f.get("type"), f.get("color"), float(f.get("used_g") or 0))
                  for f in ET.fromstring(z.read("Metadata/slice_info.config")).iter("filament")}
        gname = next(n for n in z.namelist() if n.endswith(".gcode"))
        result = per_colour(z.read(gname).decode("utf8", "ignore").splitlines(), slicer, pct)
        if not result:
            print(f"{key}: could not map tools to slicer filaments, left alone")
            continue
        api(secret, "/api/print-partial", {"printName": name, "startTime": start, "perColour": result})
        print(f"{key}: " + ", ".join(f"{c['grams']:.1f} g {c['material']}" for c in result))
    ftp.quit()


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
        sys.exit(0)
    sec = os.environ.get("SYNC_SECRET") or getpass.getpass("Dashboard SYNC_SECRET: ").strip()
    acc = os.environ.get("PRINTER_ACCESS_CODE") or getpass.getpass(f"A1 LAN access code for {IP}: ").strip()
    while True:
        try:
            one_pass(sec, acc)
        except (OSError, ftplib.all_errors, ValueError, KeyError) as e:
            print(f"pass failed: {e}")
        if "--watch" not in sys.argv:
            break
        time.sleep(300)
