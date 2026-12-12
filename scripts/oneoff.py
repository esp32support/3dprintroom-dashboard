# TEMPORARY one-off: correct isus_2_zlijeb to Basic Brown (user-confirmed 2026-12-12). Removed right after the run.
import urllib.request as _ur
_secret = os.environ["FILAMENT_SYNC_SECRET"]
_body = json.dumps({"printName": "isus_2_zlijeb", "startTime": "2026-12-10 00:04:07",
                    "material": "PLA", "colorHex": "664033", "weight": 67.93}).encode()
_req = _ur.Request("https://3dprintroom-dashboard.pages.dev/api/gcode-sync", data=_body, method="POST",
                   headers={"X-Sync-Secret": _secret, "Content-Type": "application/json", "User-Agent": USER_AGENT})
with _ur.urlopen(_req, timeout=15) as _r:
    print("ONEOFF-RESULT", _r.status, _r.read().decode())
