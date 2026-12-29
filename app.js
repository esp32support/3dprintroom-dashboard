const levels = ["good", "warning", "high", "critical"];

function byId(id)
{
    return document.getElementById(id);
}

function formatTime(seconds)
{
    const value = Number(seconds) || 0;
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = value % 60;

    if (h > 0)
        return `${h} h ${m} min`;

    if (m > 0)
        return `${m} min ${s} s`;

    return `${s} s`;
}

// Uptime specifically, NOT the hours-based formatTime above - a device
// that's been up for a week read as "160 h 12 min", which nobody parses
// as "just under 7 days" at a glance. Cascades mo/w/d/h/m, listing every
// non-zero unit ("1mo 1d 1h 1m", "1w 1d 1h"). Zero units are skipped
// rather than padded ("2d 2h", not "2d 2h 0m"), so the string stays
// short even though it can span five units.
//
// "mo" for month, not "m" - m is already minutes, and this string can
// legitimately contain both at once ("1mo 1d 1h 1m").
//
// A month here is 30 days flat. Calendar months vary 28-31, but uptime is
// an elapsed-duration readout rather than a date calculation, so a fixed
// divisor is both correct enough and stable (the displayed value never
// jumps around depending on which months it happens to span).
//
// formatTime is deliberately left alone for print duration/ETA, where
// hours are the conventional unit.
function formatUptime(seconds)
{
    const value = Math.max(0, Math.floor(Number(seconds) || 0));

    const MINUTE = 60;
    const HOUR = 3600;
    const DAY = 86400;
    const WEEK = 604800;
    const MONTH = 30 * DAY;

    // Each unit takes its remainder from the PREVIOUS unit, not from the
    // original value - computing every term against `value` independently
    // double-counts, since the divisors aren't multiples of each other
    // (a week doesn't divide a 30-day month). Caught by test: exactly 30
    // days rendered "1mo 2d" instead of "1mo".
    let rem = value;

    const months = Math.floor(rem / MONTH);
    rem -= months * MONTH;

    const weeks = Math.floor(rem / WEEK);
    rem -= weeks * WEEK;

    const days = Math.floor(rem / DAY);
    rem -= days * DAY;

    const hours = Math.floor(rem / HOUR);
    rem -= hours * HOUR;

    const minutes = Math.floor(rem / MINUTE);

    const parts = [];

    if (months > 0)
        parts.push(`${months}mo`);

    if (weeks > 0)
        parts.push(`${weeks}w`);

    if (days > 0)
        parts.push(`${days}d`);

    if (hours > 0)
        parts.push(`${hours}h`);

    if (minutes > 0)
        parts.push(`${minutes}m`);

    // Only fall back to seconds when the device genuinely hasn't been up a
    // full minute yet - otherwise a fresh boot would render as "".
    if (parts.length === 0)
        return `${value}s`;

    return parts.join(" ");
}

function clamp(value, min, max)
{
    return Math.min(max, Math.max(min, value));
}

// On mobile the status LEDs are duplicated further down the page (see
// index.html's #mobileStatusStrip) rather than reordered via CSS, since
// they live in a different container than the header original and CSS
// can't reorder across containers. Centralizing the mirroring here (vs
// touching every setDot/setText call site) keeps the two copies in sync
// automatically wherever they're updated.
const MOBILE_STATUS_DOT_MIRROR = {
    wifiDot: "wifiDotMobile",
    brokerDot: "brokerDotMobile",
    mqttDot: "mqttDotMobile",
    watchdogDot: "watchdogDotMobile",
    printerWifiDot: "printerWifiDotMobile",
    printerMqttDot: "printerMqttDotMobile",
};

const MOBILE_STATUS_TEXT_MIRROR = {
    printerEsp32Temp: "printerEsp32TempMobile",
};

function setText(id, value)
{
    const el = byId(id);

    if (el)
        el.textContent = value;

    const mirrorId = MOBILE_STATUS_TEXT_MIRROR[id];

    if (mirrorId)
    {
        const mirrorEl = byId(mirrorId);

        if (mirrorEl)
            mirrorEl.textContent = value;
    }
}

function setBar(id, value, max, color)
{
    const el = byId(id);

    if (!el)
        return;

    el.style.width = `${clamp((value / max) * 100, 0, 100)}%`;
    el.style.backgroundColor = color;
}

function alarmClass(level)
{
    return levels[clamp(Number(level) || 0, 0, 3)];
}

function colorForLevel(level)
{
    switch (alarmClass(level))
    {
        case "critical":
            return "var(--red)";
        case "high":
            return "var(--orange)";
        case "warning":
            return "var(--yellow)";
        default:
            return "var(--green)";
    }
}

function colorForAirState(state)
{
    // 0=Excellent 1=Good 2=Fair 3=Moderate 4=Poor 5=Very Poor 6=Hazardous
    switch (Number(state) || 0)
    {
        case 6:
            return "var(--black)";
        case 5:
            return "var(--darkred)";
        case 4:
            return "var(--red)";
        case 3:
            return "var(--orange)";
        case 2:
            return "var(--yellow)";
        default:
            return "var(--green)";
    }
}

function trendClass(direction)
{
    const value = String(direction || "STABLE").toLowerCase();

    if (value === "rising")
        return "trend rising";

    if (value === "falling")
        return "trend falling";

    return "trend stable";
}

function setTrend(id, direction, strength)
{
    const el = byId(id);

    if (!el)
        return;

    const directionLabel = direction || "STABLE";
    const strengthLabel = strength && strength !== "None" ? strength : "Stable";
    const prefix = directionLabel === "RISING" ? "↑ " : directionLabel === "FALLING" ? "↓ " : "- ";

    el.textContent = prefix + strengthLabel;
    el.className = trendClass(directionLabel);
}

function healthLabel(ok)
{
    return ok ? "OK" : "FAULT";
}

function setDot(id, ok)
{
    const el = byId(id);

    if (el)
        el.classList.toggle("ok", !!ok);

    const mirrorId = MOBILE_STATUS_DOT_MIRROR[id];

    if (mirrorId)
    {
        const mirrorEl = byId(mirrorId);

        if (mirrorEl)
            mirrorEl.classList.toggle("ok", !!ok);
    }
}

function setSensorState(id, name, ok)
{
    const el = byId(id);

    if (!el)
        return;

    el.textContent = `${name} ${healthLabel(ok)}`;
    el.style.borderLeftColor = ok ? "var(--green)" : "var(--red)";
}

function updateStatus(data)
{
    const tempAvg = Number.isFinite(data.tempAvg)
        ? data.tempAvg
        : (data.tempAHT + data.tempBME) / 2;

    const humAvg = Number.isFinite(data.humAvg)
        ? data.humAvg
        : (data.humAHT + data.humBME) / 2;

    setText("tempAvg", tempAvg.toFixed(1));
    setText("tempAHT", `${data.tempAHT.toFixed(2)} °C`);
    setText("tempBME", `${data.tempBME.toFixed(2)} °C`);
    setBar("tempBar", tempAvg, 45, tempAvg >= 35 ? "var(--orange)" : "var(--cyan)");

    setText("humAvg", humAvg.toFixed(1));
    setText("humAHT", `${data.humAHT.toFixed(1)} %`);
    setText("humBME", `${data.humBME.toFixed(1)} %`);
    setBar("humBar", humAvg, 100, humAvg >= 70 ? "var(--orange)" : "var(--cyan)");

    setText("aqi", data.aqi);
    setText("tvoc", `${data.tvoc} ppb`);
    setText("eco2", `${data.eco2} ppm`);

    setBar("tvocBar", data.tvoc, 500, data.tvoc >= 300 ? "var(--orange)" : "var(--cyan)");
    setBar("eco2Bar", data.eco2, 2000, data.eco2 >= 1200 ? "var(--orange)" : "var(--cyan)");

    const airColor = colorForAirState(data.airQualityState);

    const aqiDial = byId("aqiDial");
    if (aqiDial)
        aqiDial.style.borderColor = airColor;

    setTrend("temperatureTrend", data.temperatureTrendText, data.temperatureTrendStrengthText);
    setTrend("humidityTrend", data.humidityTrendText, data.humidityTrendStrengthText);
    setTrend("tvocTrend", data.tvocTrendText, data.tvocTrendStrengthText);
    setTrend("eco2Trend", data.eco2TrendText, data.eco2TrendStrengthText);

    setText("ssid", data.ssid || "--");
    setText("ip", data.ip || "--");

    setDot("wifiDot", true);
    setDot("mqttDot", data.mqttConnected);
    setDot("watchdogDot", !data.watchdogSafeMode && data.watchdogHealthy);
    setText("heap", `${Math.round(data.freeHeap / 1024)} kB`);
    setText("espTemp", `${Number(data.espTemp).toFixed(1)} °C`);
    setText("uptime", formatUptime(data.uptime));
    setText("firmware", data.firmware || "--");
    setText("connectionState", "ONLINE");

    setText("bootCountTotal", data.bootCountTotal ?? "--");
    renderBootHistory(data.bootHistory);

    setText("pressureDetail", `${data.pressure.toFixed(1)} hPa`);
    // When the DEVICE last published (its own clock, sent as "now"), not when
    // this browser tab happened to receive/load the message. A retained
    // message arriving at page load used to show the page-load time here.
    // Falls back to the browser time only for firmware that does not send
    // "now" yet.
    setText("lastUpdate", formatDeviceTime(data.now) ||
        new Date().toLocaleTimeString([], { hour12: false }));

    setSensorState("ahtState", "AHT21", data.ahtOK !== false);
    setSensorState("bmeState", "BME280", data.bmeOK !== false);
    setSensorState("ensState", "ENS160", data.ensOK !== false);

    renderHistory(data.history);
    renderSystemEvents(data.systemEvents);

    updateMasterOtaCard(data);
}

// Master already publishes otaBusy/otaProgress/otaStatus in its regular
// status payload (see mqtt_manager.cpp - print_watch's own ota_trigger.py
// already reads these same fields to watch progress) - purely a display
// addition here, no firmware change needed for this card.
function updateMasterOtaCard(data)
{
    const card = byId("masterOtaCard");

    if (!card)
        return;

    if (!data.otaBusy)
    {
        card.hidden = true;
        return;
    }

    card.hidden = false;
    setText("masterOtaStatus", data.otaStatus || "Updating...");
    setBar("masterOtaBar", Number(data.otaProgress) || 0, 100, "var(--cyan)");
    setText("masterOtaPercent", `${Number(data.otaProgress) || 0}%`);
}

function renderHistory(items)
{
    const list = byId("historyList");

    if (!list)
        return;

    list.innerHTML = "";

    if (!items || items.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No alarm history";
        list.appendChild(empty);
        return;
    }

    [...items].reverse().forEach(item =>
    {
        const row = document.createElement("div");
        row.className = "historyItem";
        row.style.borderLeftColor = colorForLevel(item.level);

        const left = document.createElement("div");

        const title = document.createElement("strong");
        const message = document.createElement("small");

        title.textContent = item.text || "GOOD";
        message.textContent = item.message || "";

        left.appendChild(title);
        left.appendChild(message);

        const time = document.createElement("span");
        time.textContent = item.time || "--";

        row.appendChild(left);
        row.appendChild(time);

        list.appendChild(row);
    });
}

function detailForResetReason(reason)
{
    switch (reason)
    {
        case "Power-on":
            return "Cold start - power was applied (includes a USB flash/reset).";
        case "External reset pin":
            return "EN pin pulled low - the physical reset button or an external circuit.";
        case "Software (ESP.restart)":
            return "The firmware called ESP.restart() itself, e.g. after an OTA update.";
        case "Software panic/crash":
            return "The firmware crashed (exception / bad memory access) and auto-rebooted.";
        case "Interrupt watchdog":
            return "An interrupt handler ran too long and tripped the interrupt watchdog.";
        case "Task watchdog (loop stalled)":
            return "loop() didn't return in time - something blocked it too long.";
        case "Other watchdog":
            return "A watchdog fired for a reason outside the categories above.";
        case "Deep sleep wake":
            return "Woke from deep sleep (this firmware doesn't use deep sleep).";
        case "Brownout (power sag)":
            return "Supply voltage dropped too low - check the USB cable/power supply.";
        case "SDIO reset":
            return "Reset via the SDIO slave interface (not used by this device).";
        case "Remote reboot (dashboard)":
        case "Remote reboot (LAN dashboard)":
            return "You (or someone with the reboot password) triggered this restart intentionally.";
        case "Firmware update (remote/MQTT)":
            return "A firmware update was triggered remotely and applied successfully.";
        case "Firmware update (LAN upload)":
            return "A firmware update was uploaded via the LAN dashboard and applied successfully.";
        case "Dashboard files update (remote/MQTT)":
            return "The LAN dashboard's files (HTML/CSS/JS) were updated remotely.";
        default:
            return "Reset reason not recognized by the firmware.";
    }
}

function colorForResetReason(reason)
{
    const text = (reason || "").toLowerCase();

    if (text.includes("brownout") || text.includes("panic") || text.includes("watchdog"))
        return "var(--red)";

    if (text.includes("unknown") || text.includes("sdio") || text.includes("external"))
        return "var(--orange)";

    return "var(--green)";  // Power-on, Software (ESP.restart), Deep sleep wake
}

function renderBootHistory(items, listId = "bootHistoryList")
{
    const list = byId(listId);

    if (!list)
        return;

    list.innerHTML = "";

    if (!items || items.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No boot history yet";
        list.appendChild(empty);
        return;
    }

    // Already newest-first from the device, unlike the alarm history array.
    items.forEach(item =>
    {
        const row = document.createElement("div");
        row.className = "historyItem";
        row.style.borderLeftColor = colorForResetReason(item.reason);

        const left = document.createElement("div");
        const title = document.createElement("strong");
        const detail = document.createElement("small");
        title.textContent = item.reason || "Unknown";
        detail.textContent = item.activity
            ? `${detailForResetReason(item.reason)} (was ${item.activity})`
            : detailForResetReason(item.reason);
        left.appendChild(title);
        left.appendChild(detail);

        // A full "YYYY-MM-DD HH:MM:SS" string as one nowrap line overflowed
        // this column's width and got clipped mid-time ("11:57:5...") - date
        // and time as two stacked lines each fit comfortably instead.
        const time = document.createElement("div");
        time.className = "historyTimestamp";

        if (item.time && item.time !== "pending")
        {
            const [isoDate, timePart] = item.time.split(" ");
            // Device stores/reports ISO "YYYY-MM-DD" (24h clock already, no
            // AM/PM anywhere in the firmware's format) - reformatted here
            // for display only, not touching the stored value itself.
            const [y, m, d] = (isoDate || "").split("-");
            const dateLine = document.createElement("span");
            dateLine.textContent = (y && m && d) ? `${d}.${m}.${y}` : (isoDate || "");
            const timeLine = document.createElement("span");
            timeLine.textContent = timePart || "";
            time.appendChild(dateLine);
            time.appendChild(timeLine);
        }
        else
        {
            const line = document.createElement("span");
            line.textContent = "syncing...";
            time.appendChild(line);
        }

        row.appendChild(left);
        row.appendChild(time);

        list.appendChild(row);
    });
}

function renderSystemEvents(items)
{
    const list = byId("systemEventsList");

    if (!list)
        return;

    list.innerHTML = "";

    if (!items || items.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No events this session yet";
        list.appendChild(empty);
        return;
    }

    // Already newest-first from the device (RAM-only log, cleared on reboot).
    items.forEach(item =>
    {
        const row = document.createElement("div");
        row.className = "historyItem";
        row.style.borderLeftColor = "var(--cyan)";

        const left = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = item.text || "--";
        left.appendChild(title);

        const time = document.createElement("span");
        time.textContent = item.time || "--";

        row.appendChild(left);
        row.appendChild(time);

        list.appendChild(row);
    });
}

// "2026-11-16 12:34:56" -> "12:34:56" for today, "16.11. 12:34:56" otherwise.
function formatDeviceTime(now)
{
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(String(now || ""));

    if (!m)
        return "";

    const today = new Date();
    const sameDay = Number(m[1]) === today.getFullYear()
        && Number(m[2]) === today.getMonth() + 1
        && Number(m[3]) === today.getDate();

    return sameDay ? m[4] : m[3] + "." + m[2] + ". " + m[4];
}

function setOffline()
{
    setDot("wifiDot", false);
    setDot("mqttDot", false);
    setDot("watchdogDot", false);
    setText("connectionState", "OFFLINE");
}

// This browser tab's own MQTT connection lifecycle - separate from the
// device's own System Events log. Kept in memory only (resets on reload);
// exists specifically to give real evidence next time the status dots go
// red and don't self-recover, instead of guessing after the fact.
const connectionLogEntries = [];

function connectionLog(msg)
{
    connectionLogEntries.unshift({
        time: new Date().toLocaleTimeString([], { hour12: false }),
        msg,
    });

    if (connectionLogEntries.length > 30)
        connectionLogEntries.length = 30;

    renderConnectionLog();
}

function renderConnectionLog()
{
    const list = byId("connectionLogList");

    if (!list)
        return;

    list.innerHTML = "";

    if (connectionLogEntries.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No events yet this session.";
        list.appendChild(empty);
        return;
    }

    connectionLogEntries.forEach(entry =>
    {
        const row = document.createElement("div");
        row.className = "historyItem";
        row.style.borderLeftColor = "var(--cyan)";

        const title = document.createElement("strong");
        title.textContent = entry.msg;

        const time = document.createElement("span");
        time.textContent = entry.time;

        row.appendChild(title);
        row.appendChild(time);

        list.appendChild(row);
    });
}

// ===== Printer tab =====

// The printer reports tray colours as hex RRGGBBAA; CSS wants #RRGGBB.
function trayColorCss(hex)
{
    if (!hex || hex.length < 6)
        return "#2a3136";   // unknown - neutral grey

    return "#" + hex.slice(0, 6);
}

// Mix a hex colour toward black (amt < 0) or white (amt > 0), |amt| in
// 0..1. Used only to derive the light/shadow stops of the spool artwork
// below from the one real filament colour.
function spoolShade(hex, amt)
{
    let h = String(hex || "").replace("#", "").slice(0, 6);

    if (h.length !== 6 || /[^0-9a-fA-F]/.test(h))
        h = "9aa4ad";

    let r = parseInt(h.slice(0, 2), 16);
    let g = parseInt(h.slice(2, 4), 16);
    let b = parseInt(h.slice(4, 6), 16);

    const target = amt < 0 ? 0 : 255;
    const p = Math.min(1, Math.abs(amt));

    r = Math.round((target - r) * p + r);
    g = Math.round((target - g) * p + g);
    b = Math.round((target - b) * p + b);

    return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
}

// Straight-line RGB interpolation between two #rrggbb strings.
function lerpHex(a, b, t)
{
    const pa = String(a).replace("#", "");
    const pb = String(b).replace("#", "");
    const ar = parseInt(pa.slice(0, 2), 16), ag = parseInt(pa.slice(2, 4), 16), ab = parseInt(pa.slice(4, 6), 16);
    const br = parseInt(pb.slice(0, 2), 16), bg = parseInt(pb.slice(2, 4), 16), bb = parseInt(pb.slice(4, 6), 16);
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return "#" + [r, g, bl].map(x => x.toString(16).padStart(2, "0")).join("");
}

let spoolSvgUid = 0;

// The reusable filament-reel graphic - one inline SVG, no bitmap, no
// background (see assets/spools/spool.svg for the readable design source).
// A real 1 kg reel seen from a ~3/4 front angle: near-circular front kraft
// flange (vent slots, hub, recessed hole, printed marks), a ridged
// filament cylinder wound around the core and extending back to a darker,
// partly-hidden rear flange, plus contact shadow / edge highlights for
// depth. The winding colour is the ONLY thing that varies - taken
// straight from the passed hex (the existing f.colorHex / tray.color, not
// a second colour system); colorName only triggers a translucent
// treatment for clear/natural stock. Same asset at every size: library
// cards, AMS Lite tiles, External.
function filamentSpoolSvg(colorHex, colorName)
{
    const id = "sp" + (++spoolSvgUid);
    const base = spoolShade(colorHex, 0);
    const wLight = lerpHex(base, spoolShade(colorHex, 0.55), 1);
    const wMid = base;
    const wDark = spoolShade(colorHex, -0.40);
    const wDarker = spoolShade(colorHex, -0.62);

    const translucent = /transparent|clear|natural|translu/i.test(colorName || "");
    const windOpacity = translucent ? 0.5 : 1;

    // Traced from Bambu Studio's own filament-card spool: a kraft reel
    // seen at a slight 3/4 turn about a vertical axis, so the FRONT FLANGE
    // reads as a VERTICAL ELLIPSE (taller than wide) and dominates; the
    // wound-filament cylinder recedes to the RIGHT at a moderate depth,
    // showing a ridged coloured band on the right and a thin rim around
    // the flange, and the darker kraft REAR FLANGE peeks past it on the
    // upper right. Concentric cardboard rings, a small printed stamp, a
    // raised hub and a dark recessed hole finish the flange. Only the
    // winding colour varies with the filament.
    const T = -3;
    const FCX = 38, FCY = 50, FRX = 26, FRY = 38;   // front flange - vertically elongated, dominant
    const NCX = 40, NCY = 49, NRX = 25, NRY = 36;   // winding near cap - just inside the flange edge
    const XCX = 53, XCY = 47, XRX = 21, XRY = 31;   // winding far cap - SHALLOW depth, thin body
    const RCX = 54, RCY = 46, RRX = 22, RRY = 32;   // rear flange - small, only a sliver peeks

    // Wound-filament cylinder: ellipses stacked far -> near, each stroked
    // so the seam between layers reads as one turn of coil. Near slices
    // paint last (lit); far slices sit in shadow and shrink slightly.
    const nd = 16;
    let barrel = "";

    for (let k = nd; k >= 0; k--)
    {
        const s = k / nd;                                    // 1 = far, 0 = near
        const cx = (NCX + (XCX - NCX) * s).toFixed(2);
        const cy = (NCY + (XCY - NCY) * s).toFixed(2);
        const rx = (NRX + (XRX - NRX) * s).toFixed(2);
        const ry = (NRY + (XRY - NRY) * s).toFixed(2);
        const fill = lerpHex(wLight, wDarker, s * 0.7 + 0.16);
        barrel += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${T} ${cx} ${cy})"`
            + ` fill="${fill}" stroke="${k % 2 ? wLight : wDark}" stroke-width="0.5" stroke-opacity="0.4" opacity="${windOpacity}"/>`;
    }

    return `<svg viewBox="0 0 86 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Filament spool" focusable="false">`
        + `<defs>`
        + `<radialGradient id="${id}ff" cx="32%" cy="26%" r="90%">`
        + `<stop offset="0" stop-color="#f4d9b1"/><stop offset="0.55" stop-color="#d8b384"/><stop offset="1" stop-color="#a07a48"/>`
        + `</radialGradient>`
        + `<radialGradient id="${id}rf" cx="54%" cy="48%" r="84%">`
        + `<stop offset="0" stop-color="#8a6f47"/><stop offset="1" stop-color="#4d3a25"/>`
        + `</radialGradient>`
        + `<linearGradient id="${id}bs" x1="0" y1="0" x2="0.25" y2="1">`
        + `<stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="0.36" stop-color="#fff" stop-opacity="0"/>`
        + `<stop offset="0.64" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.4"/>`
        + `</linearGradient>`
        + `</defs>`
        // contact shadow
        + `<ellipse cx="42" cy="91" rx="33" ry="6" fill="#000" opacity="0.2"/>`
        + `<ellipse cx="36" cy="91" rx="19" ry="4" fill="#000" opacity="0.2"/>`
        // ---- rear flange (kraft, in shadow) ----
        + `<ellipse cx="${RCX + 1.5}" cy="${RCY + 1.5}" rx="${RRX}" ry="${RRY}" transform="rotate(${T} ${RCX} ${RCY})" fill="#000" opacity="0.16"/>`
        + `<ellipse cx="${RCX}" cy="${RCY}" rx="${RRX}" ry="${RRY}" transform="rotate(${T} ${RCX} ${RCY})" fill="url(#${id}rf)"/>`
        + `<ellipse cx="${RCX}" cy="${RCY}" rx="${RRX}" ry="${RRY}" transform="rotate(${T} ${RCX} ${RCY})" fill="none" stroke="#3d2f1f" stroke-width="1.3" opacity="0.8"/>`
        // ---- wound-filament cylinder ----
        + barrel
        + `<ellipse cx="${((NCX + XCX) / 2).toFixed(1)}" cy="${((NCY + XCY) / 2).toFixed(1)}" rx="${((NRX + XRX) / 2 + 1).toFixed(1)}" ry="${((NRY + XRY) / 2 + 1).toFixed(1)}" transform="rotate(${T} ${(NCX + XCX) / 2} ${(NCY + XCY) / 2})" fill="url(#${id}bs)" opacity="${windOpacity}"/>`
        + `<ellipse cx="${NCX}" cy="${NCY}" rx="${NRX}" ry="${NRY}" transform="rotate(${T} ${NCX} ${NCY})" fill="none" stroke="${wDark}" stroke-width="1" opacity="0.5"/>`
        // AO where the coil tucks behind the front flange
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX - 0.5}" ry="${FRY - 0.5}" transform="rotate(${T} ${FCX} ${FCY})" fill="none" stroke="#000" stroke-width="2.5" opacity="0.12"/>`
        // ---- front flange ----
        + `<g transform="rotate(${T} ${FCX} ${FCY})">`
        + `<ellipse cx="${FCX + 1.2}" cy="${FCY + 1.5}" rx="${FRX + 1.2}" ry="${FRY + 1.2}" fill="#000" opacity="0.15"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX}" ry="${FRY}" fill="url(#${id}ff)"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX}" ry="${FRY}" fill="none" stroke="#785937" stroke-width="1.6" opacity="0.85"/>`
        // concentric cardboard rings
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX - 5}" ry="${FRY - 6.5}" fill="none" stroke="#b78c5d" stroke-width="0.9" opacity="0.4"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX - 11}" ry="${FRY - 14}" fill="none" stroke="#b78c5d" stroke-width="0.9" opacity="0.34"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="${FRX - 2}" ry="${FRY - 2}" fill="none" stroke="#f4dcbb" stroke-width="1" opacity="0.22"/>`
        // printed stamp
        + `<ellipse cx="${FCX}" cy="${FCY - 19}" rx="8" ry="6" fill="none" stroke="#836747" stroke-width="0.8" opacity="0.5"/>`
        + `<text x="${FCX}" y="${FCY - 17}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="5" fill="#7a5c3a" opacity="0.6">3D</text>`
        // raised hub + recessed centre hole
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="11" ry="13" fill="#d0a978"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="11" ry="13" fill="none" stroke="#7a5c3a" stroke-width="1.3"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="5.5" ry="6.8" fill="#160f08"/>`
        + `<ellipse cx="${FCX}" cy="${FCY}" rx="5.5" ry="6.8" fill="none" stroke="#090603" stroke-width="1"/>`
        + `<path d="M${FCX - 3.2} ${FCY - 3.6} A5.5 6.8 0 0 1 ${FCX + 2} ${FCY - 5.6}" fill="none" stroke="#fff" stroke-width="0.9" opacity="0.12" stroke-linecap="round"/>`
        + `</g>`
        // top-left sheen on the front flange
        + `<path d="M${FCX - 16} ${FCY - 22} A${FRX} ${FRY} ${T} 0 1 ${FCX + 2} ${FCY - 35}" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.3" stroke-linecap="round"/>`
        + `</svg>`;
}

// Euclidean RGB distance - used to match a Task API color against the
// library tolerantly instead of requiring an exact hex string match. Task
// API's amsDetail color is confirmed to sometimes report a generic/default
// value rather than the precise measured AMS color (e.g. black as
// "000000" when the library's real entry is "161616") - an exact-match
// deduction silently skips these forever, since the library lookup just
// finds nothing and returns. Small distances (near-black vs true black)
// should still match; genuinely different colors (black vs blue) are far
// enough apart that a reasonable threshold never confuses them.
function colorDistance(hexA, hexB)
{
    if (!hexA || !hexB || hexA.length < 6 || hexB.length < 6)
        return Infinity;

    const a = parseInt(hexA.slice(0, 6), 16);
    const b = parseInt(hexB.slice(0, 6), 16);

    const dr = ((a >> 16) & 0xFF) - ((b >> 16) & 0xFF);
    const dg = ((a >> 8) & 0xFF) - ((b >> 8) & 0xFF);
    const db = (a & 0xFF) - (b & 0xFF);

    return Math.sqrt(dr * dr + dg * dg + db * db);
}

// Same threshold used everywhere a Task API color needs correcting against
// the library - single source of truth so display and deduction never
// disagree on what counts as "close enough".
const COLOR_MATCH_THRESHOLD = 80;

// deductionLog[key][hex] holds either a plain number (grams - the
// original, pre-2026-08-29 shape) or { grams, filamentId } (current
// shape, written by processFilamentDeductions below). filamentId
// disambiguates two different filaments that share an identical color -
// confirmed live: PLA Cotton White and PETG Basic White are both
// FFFFFF, so a plain color-distance guess (renderTodayTotals used to do
// exactly this) always picked whichever one happened to sort first in
// the library array, silently mislabeling every PETG White/Black print
// as PLA. A bare number means no filamentId was ever recorded (an entry
// written before this fix) - callers needing the filament fall back to
// the old color-distance guess only in that case.
function gramsOf(entry)
{
    return typeof entry === "object" && entry !== null ? entry.grams : (entry || 0);
}

function filamentIdOf(entry)
{
    return typeof entry === "object" && entry !== null ? entry.filamentId : null;
}

// Best-effort color correction for DISPLAY - Task API's raw amsDetail
// color is the same approximate/sometimes-wrong field the deduction logic
// already treats with suspicion (see colorDistance's own comment above);
// showing that raw value verbatim can visibly contradict the spool that
// actually got decremented (confirmed live: a chip rendered orange for a
// print that used yellow). Falls back to the raw hex when nothing in the
// library is close enough to guess from.
function resolveLibraryColor(hex, material)
{
    const h = (hex || "").slice(0, 6).toUpperCase();
    const m = (material || "").toUpperCase();

    const match = filamentLibrary.filaments
        .filter(f => f.material.toUpperCase() === m)
        .map(f => ({ f, dist: colorDistance(h, (f.colorHex || "").toUpperCase()) }))
        .sort((a, b) => a.dist - b.dist)
        .find(c => c.dist <= COLOR_MATCH_THRESHOLD);

    return match ? match.f.colorHex : hex;
}

// Rough hue-bucket approximation for auto-created filament library entries
// (see syncAmsToLibrary) - there's no API for Bambu's own color names, so
// this is just a reasonable starting label the user can rename via Edit.
function guessColorName(hex)
{
    if (!hex || hex.length < 6)
        return "Unknown";

    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    if (max < 40)
        return "Black";

    if (min > 215 && delta < 25)
        return "White";

    if (delta < 20)
        return "Gray";

    let hue = 0;

    if (max === r)
        hue = 60 * (((g - b) / delta) % 6);
    else if (max === g)
        hue = 60 * ((b - r) / delta + 2);
    else
        hue = 60 * ((r - g) / delta + 4);

    if (hue < 0)
        hue += 360;

    if (hue < 15 || hue >= 345)
        return "Red";
    if (hue < 45)
        return "Orange";
    if (hue < 70)
        return "Yellow";
    if (hue < 160)
        return "Green";
    if (hue < 200)
        return "Cyan";
    if (hue < 255)
        return "Blue";
    if (hue < 290)
        return "Purple";

    return "Pink";
}

// Bambu's stg_cur sub-stage codes, while gcode_state is RUNNING/PREPARE.
// Ported directly from BambuStudio's own get_stage_string() in
// src/slic3r/GUI/DeviceManager.cpp - the actual source of the on-screen
// text, not a reverse-engineered guess. -1 and 255 both mean "idle/no
// stage" depending on printer generation; not shown here since the caller
// only displays this while actively running/preparing.
const STAGE_TEXT = {
    0: "Printing",
    1: "Auto bed leveling",
    2: "Heatbed preheating",
    3: "Vibration compensation",
    4: "Changing filament",
    5: "M400 pause",
    6: "Paused (filament ran out)",
    7: "Heating nozzle",
    8: "Calibrating dynamic flow",
    9: "Scanning bed surface",
    10: "Inspecting first layer",
    11: "Identifying build plate type",
    12: "Calibrating Micro Lidar",
    13: "Homing toolhead",
    14: "Cleaning nozzle tip",
    15: "Checking extruder temperature",
    16: "Paused by the user",
    17: "Pause (front cover fall off)",
    18: "Calibrating the micro lidar",
    19: "Calibrating flow ratio",
    20: "Pause (nozzle temperature malfunction)",
    21: "Pause (heatbed temperature malfunction)",
    22: "Filament unloading",
    23: "Pause (step loss)",
    24: "Filament loading",
    25: "Motor noise cancellation",
    26: "Pause (AMS offline)",
    27: "Pause (low speed of the heatbreak fan)",
    28: "Pause (chamber temperature control problem)",
    29: "Cooling chamber",
    30: "Pause (Gcode inserted by user)",
    31: "Motor noise showoff",
    32: "Pause (nozzle clumping)",
    33: "Pause (cutter error)",
    34: "Pause (first layer error)",
    35: "Pause (nozzle clog)",
    36: "Measuring motion precision",
    37: "Enhancing motion precision",
    38: "Measure motion accuracy",
    39: "Nozzle offset calibration",
    40: "High temperature auto bed levelling",
    41: "Auto Check: Quick Release Lever",
    42: "Auto Check: Door and Upper Cover",
    43: "Laser Calibration",
    44: "Auto Check: Platform",
    45: "Confirming BirdsEye Camera location",
    46: "Calibrating BirdsEye Camera",
    47: "Auto bed leveling - phase 1",
    48: "Auto bed leveling - phase 2",
    49: "Heating chamber",
    50: "Adjusting heatbed temperature",
    51: "Printing calibration lines",
    52: "Auto Check: Material",
    53: "Live View Camera Calibration",
    54: "Waiting for heatbed to reach target temperature",
    55: "Auto Check: Material Position",
    56: "Cutting Module Offset Calibration",
    57: "Measuring Surface",
    58: "Thermal preconditioning for first layer optimization",
    59: "Homing Blade Holder",
    60: "Calibrating Camera Offset",
    61: "Calibrating Blade Holder Position",
    62: "Hotend Pick and Place Test",
    63: "Waiting for the Chamber temperature to equalize",
    64: "Preparing Hotend",
    65: "Calibrating the detection position of nozzle clumping",
    66: "Purifying the chamber air",
    67: "Measuring Rotary Attachment",
    68: "The toolhead moves above the purge chute",
    69: "Cooling down the nozzle",
    70: "The toolhead moves to the center of the heatbed",
    71: "Active Arc Fitting",
    72: "Hotend Type Detection",
    73: "Build plate alignment detection",
    74: "Heatbed surface foreign object detection",
    75: "Heatbed underside foreign object detection",
    76: "Pre-extrusion before printing",
    77: "Preparing AMS",
};

function stageText(stgCur)
{
    return STAGE_TEXT[Number(stgCur)] || "Working...";
}

// Firmware packs per-tray usage as "id:color:type:amount;id:color:type:amount"
function parseTrayUsage(packed)
{
    if (!packed)
        return [];

    return packed.split(";").filter(Boolean).map(chunk =>
    {
        const [id, color, type, amount] = chunk.split(":");
        return { id: Number(id), color, type, amount };
    });
}

function usageChip(entry)
{
    const chip = document.createElement("span");
    chip.className = "usageChip";

    const sw = document.createElement("span");
    sw.className = "swatch";
    sw.style.background = trayColorCss(entry.color);

    const label = document.createElement("span");
    label.textContent = `${entry.type || "?"} ${entry.amount || ""}`.trim();

    chip.appendChild(sw);
    chip.appendChild(label);
    return chip;
}

// Mirrors Bambu Studio's own AMS panel look (A1-A4 spool graphics). The
// separate curated Filament card below is a manually-managed inventory,
// not a live view of these slots - see the filament library section.
// Cached so onToggleSlotAssignment() can force an immediate re-render
// (showing the new assignment's color name right away) without waiting for
// the next printer MQTT tick.
let lastAmsTrays = null;
let lastAmsTrayNow = null;

// The ONE physical-slot display order for AMS Lite, shared by the Printer
// Info grid (renderAmsGrid) and the Filament tab panel
// (renderFilamentAmsPanels) so the two can never disagree. Visual position
// only - matches Bambu Studio's own AMS panel (A1/A4 top row, A2/A3 bottom
// row); the data for each tile is still keyed purely by physical tray id,
// this only decides the order tiles are appended in.
const AMS_DISPLAY_ORDER = [0, 3, 1, 2];

function renderAmsGrid(trays, trayNow)
{
    lastAmsTrays = trays;
    lastAmsTrayNow = trayNow;

    const grid = byId("amsGrid");

    if (!grid)
        return;

    grid.innerHTML = "";

    if (!trays || trays.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "Waiting for data...";
        grid.appendChild(empty);
        return;
    }

    // Shared by the 4 real AMS slots and the external spool tile.
    function buildSlotTile(slotId, label, tray)
    {
        const isActive = slotId === trayNow;

        // Bambu Studio's own AMS filament picker only offers generic
        // colors/materials, so tray.type/tray.color from the printer are
        // often just a generic default rather than this exact spool's real
        // identity - the library's own explicit slot assignment (set on
        // the Filament Library card below) is the more trustworthy source
        // when one exists for this slot.
        const assignedId = filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[slotId];
        const assigned = assignedId ? filamentLibrary.filaments.find(f => f.id === assignedId) : null;

        // The external mount has no physical presence sensor the way an
        // AMS slot does - Bambu's own reported color/type for it are
        // "sticky", holding whatever was last configured even after the
        // spool is physically removed and cleared in Bambu Studio. remain
        // hitting exactly 0 is Bambu's own actual "nothing loaded" signal
        // here (confirmed live: color/type kept reporting the removed
        // spool's old values while remain read 0, and Bambu Studio's own
        // UI already showed it as empty) - null/undefined means "not
        // reported", not "empty", so only treat an explicit 0 this way.
        // A1-A4's own remain is always reported as a flat 100 on this
        // printer regardless of real usage, so this can't misfire there.
        const extEmpty = slotId === 254 && tray && tray.remain === 0;
        const hasRawTray = tray && tray.type && !extEmpty;

        const slot = document.createElement("div");
        slot.className = "amsSlot" + (isActive ? " active" : "") + (slotId === 254 ? " external" : "");

        // Border matches the actual filament color instead of a generic
        // highlight color, so it reads as "this exact spool" at a glance.
        if (isActive && (assigned || hasRawTray))
            slot.style.borderColor = assigned ? trayColorCss(assigned.colorHex || "") : trayColorCss(tray.color);

        const labelEl = document.createElement("span");
        labelEl.className = "amsSlotLabel";
        labelEl.textContent = label;

        const spool = document.createElement("span");
        spool.className = "amsSpool";
        spool.style.background = assigned ? trayColorCss(assigned.colorHex || "") : (hasRawTray ? trayColorCss(tray.color) : "#2a3136");

        const hole = document.createElement("span");
        hole.className = "amsSpoolHole";
        spool.appendChild(hole);

        const material = document.createElement("span");
        material.className = "amsSlotMaterial" + (assigned || hasRawTray ? "" : " empty");
        material.textContent = assigned ? `${assigned.material} ${assigned.color}` : (hasRawTray ? tray.type : "Empty");

        slot.appendChild(labelEl);
        slot.appendChild(spool);
        slot.appendChild(material);

        grid.appendChild(slot);
    }

    // Shared order (see AMS_DISPLAY_ORDER) - the 2-column grid auto-flows
    // in DOM order, so this reorders which tray gets appended when, not
    // which data belongs to which slot (that's still purely driven by
    // tray.id, untouched).
    const orderedTrays = AMS_DISPLAY_ORDER
        .map(id => trays.find(t => t.id === id))
        .filter(Boolean);

    orderedTrays.forEach(tray => buildSlotTile(tray.id, `A${tray.id + 1}`, tray));

    // External spool - 254 is Bambu's own reserved id for it (confirmed
    // live via the raw vt_tray.id field, matching printerState.trayNow's
    // own long-standing "254 = external spool" comment). CYD relays this
    // the same way as the 4 real AMS trays (see cloud_publish.cpp), so it
    // gets the same "shows Bambu's own generic color before you've assigned
    // anything" fallback the A1-A4 tiles already have - falls back to an
    // empty tray object rather than null for an old CYD build that hasn't
    // picked up that firmware update yet. Always shown alongside A1-A4,
    // even with nothing assigned - not hidden behind any toggle.
    buildSlotTile(254, "EXT", trays.find(t => t.id === 254) || null);

    // Same data, mirrored into the Filament tab's right column (AMS Lite +
    // External). A second VIEW, not a second system - identical trays /
    // trayNow / slotAssignments source. No-op when that tab's DOM is absent.
    renderFilamentAmsPanels(trays, trayNow);
}

// AMS Lite (A1-A4) and External (single id-254 slot) panels on the Filament
// tab. Driven entirely by the same printer MQTT `trays` payload and
// filamentLibrary.slotAssignments that renderAmsGrid() above uses.
function renderFilamentAmsPanels(trays, trayNow)
{
    const amsWrap = byId("filamentAmsLite");
    const extWrap = byId("filamentExternal");
    const amsState = byId("filamentAmsLiteState");
    const extState = byId("filamentExternalState");

    if (!amsWrap && !extWrap)
        return;

    const haveData = Array.isArray(trays) && trays.length > 0;

    function buildTile(slotId, label, tray)
    {
        const isActive = slotId === trayNow;
        const assignedId = filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[slotId];
        const assigned = assignedId ? filamentLibrary.filaments.find(f => f.id === assignedId) : null;

        // Same "explicit 0 means empty, null means not-reported" rule as
        // renderAmsGrid()'s buildSlotTile - only the external mount.
        const extEmpty = slotId === 254 && tray && tray.remain === 0;
        const hasRawTray = tray && tray.type && !extEmpty;

        const tile = document.createElement("div");
        tile.className = (slotId === 254 ? "externalTile" : "amsLiteTile") + (isActive ? " active" : "");

        const labelEl = document.createElement("span");
        labelEl.className = "amsLiteLabel";
        labelEl.textContent = label;

        const sp = document.createElement("span");
        sp.className = "amsLiteSpool";
        sp.innerHTML = filamentSpoolSvg(
            assigned ? (assigned.colorHex || "") : (hasRawTray ? tray.color : ""),
            assigned ? (assigned.color || "") : "");
        sp.style.opacity = (assigned || hasRawTray) ? "" : "0.35";

        const mat = document.createElement("span");
        mat.className = "amsLiteMaterial" + (assigned || hasRawTray ? "" : " empty");
        mat.textContent = assigned ? assigned.material : (hasRawTray ? tray.type : "Empty");

        tile.appendChild(labelEl);
        tile.appendChild(sp);
        tile.appendChild(mat);

        if (assigned && assigned.color)
        {
            const cn = document.createElement("span");
            cn.className = "amsLiteColor";
            cn.textContent = assigned.color;
            tile.appendChild(cn);
        }

        // A real percentage only exists for a slot that's been explicitly
        // mapped to a library spool (A1-A4's own reported `remain` is a flat
        // 100 on this printer - see renderAmsGrid). The external mount does
        // report a real remain when something's loaded.
        let pct = null;

        if (assigned)
        {
            pct = filamentPercent(assigned);
        }
        else if (slotId === 254 && hasRawTray && typeof tray.remain === "number" && tray.remain > 0)
        {
            pct = Math.max(0, Math.min(100, Math.round(tray.remain)));
        }

        if (pct !== null)
        {
            // Number and bar are the same value; both coloured by the shared
            // percentage bands (see filamentPercentBand) so this matches the
            // library card's ring for the same filament.
            const band = filamentPercentBand(pct);
            const bandCls = band === "green" ? "" : band;

            const pctText = document.createElement("span");
            pctText.className = "amsLitePct" + (bandCls ? " " + bandCls : "");
            pctText.textContent = pct + "%";
            tile.appendChild(pctText);

            const bar = document.createElement("span");
            bar.className = "amsLiteBar";

            const fill = document.createElement("i");
            if (bandCls)
                fill.className = bandCls;
            fill.style.width = pct + "%";

            bar.appendChild(fill);
            tile.appendChild(bar);
        }

        return tile;
    }

    function fillPanel(wrap, tiles)
    {
        wrap.innerHTML = "";

        if (!haveData)
        {
            const e = document.createElement("div");
            e.className = "historyItem";
            e.textContent = "Waiting for data...";
            wrap.appendChild(e);
            return;
        }

        tiles.forEach(t => wrap.appendChild(t));
    }

    if (amsWrap)
    {
        // Same physical-slot order as the Printer Info grid - see
        // AMS_DISPLAY_ORDER. Each tile's data is still keyed by physical id.
        fillPanel(amsWrap, AMS_DISPLAY_ORDER.map(id =>
            buildTile(id, `A${id + 1}`, haveData ? (trays.find(t => t.id === id) || null) : null)));
    }

    if (extWrap)
    {
        fillPanel(extWrap, [
            buildTile(254, "Ext. 1", haveData ? (trays.find(t => t.id === 254) || null) : null),
        ]);
    }

    if (amsState)
    {
        amsState.textContent = haveData ? "Online" : "Offline";
        amsState.classList.toggle("online", haveData);
    }

    if (extState)
    {
        const extTray = haveData ? trays.find(t => t.id === 254) : null;
        const extLoaded = !!(extTray && extTray.type && extTray.remain !== 0);
        extState.textContent = !haveData ? "Offline" : (extLoaded ? "Online" : "Empty");
        extState.classList.toggle("online", extLoaded);
    }
}

let lastHistoryItems = [];

// renderPrintHistory rebuilds the whole list from scratch on every call
// (list.innerHTML = "") - it's invoked on every incoming printer MQTT
// message (~5s), so without tracking which items the user had open
// separately from the DOM itself, an expanded item would collapse again
// within a few seconds of opening it, before anyone could actually read
// the detail they just clicked to see.
const expandedHistoryKeys = new Set();

// Same "survive the every-5s rebuild" reasoning as expandedHistoryKeys
// above - persisted outside the render function so toggling "Show more"
// doesn't get reset by the next incoming printer MQTT message.
let historyShowAll = false;

const HISTORY_COLLAPSED_COUNT = 5;

// "Print by object" (sequential multi-copy) plates report a joined
// "name 4 + name 5 + name 8 + ..." string at each between-object
// transition - CYD already hard-truncates this before it ever reaches
// here (confirmed live: "...cep_let..." mid-word), so the segment count
// visible here can't be trusted as the true copy count. Collapse to just
// the base name + "(multiple copies)" rather than display the raw
// garbled/truncated string or claim a specific count that might be wrong.
// Bambu Studio auto-appends the print settings summary to a project's name
// ("Sword Parts - 0.08mm layer, 2 walls, 15% infill") - only the part
// before that is the actual project name, the rest is noise on a display
// this small. Display-only, like shrinkMultiObjectName below - never
// applied to the raw name used as part of a deductionLog/processedPrints
// key elsewhere in this file.
function trimProjectName(name)
{
    if (!name || !name.includes(" - "))
        return name;

    return name.split(" - ")[0].trim();
}

function shrinkMultiObjectName(name)
{
    if (!name || !name.includes(" + "))
        return name;

    const first = name.split(" + ")[0].trim();
    const base = first.replace(/\s+\d+$/, "");

    return `${base} (multiple copies)`;
}

// Progress % of a stopped print: the printer's own percentage, else the (rougher) layer share.
function partialPct(partial)
{
    const pct = partial.pct || (partial.layer && partial.totalLayers ? Math.round(partial.layer / partial.totalLayers * 100) : 0);
    return Math.min(100, pct);
}

// Grams to charge for a stopped print: the gcode per-colour numbers when the LAN agent produced them, otherwise
// the slicer's grams per colour x the printer's progress %.
function partialDeductionPlan(partial, usage)
{
    if (partial.perColour && partial.perColour.length > 0)
        return partial.perColour.map(c => ({ material: c.material, colorHex: (c.color || "").replace("#", "").slice(0, 6).toUpperCase(), weight: c.grams }));

    const pct = partialPct(partial);

    return usage
        .map(e => ({ material: e.type, colorHex: (e.color || "").slice(0, 6).toUpperCase(), weight: (parseFloat(e.amount) || 0) * pct / 100 }))
        .filter(d => d.weight > 0);
}

// Same spool choice as processFilamentDeductions (closest colour within the material, never a sealed Stock spool,
// least-remaining active spool first), so the confirm dialog shows exactly what would be charged.
function findDeductionTarget(d)
{
    const filament = filamentLibrary.filaments
        .filter(f => f.material.toUpperCase() === (d.material || "").toUpperCase())
        .filter(f => !filamentIsStock(f))
        .filter(f => (f.spools || []).some(s => !s.removedAt && s.remaining > 0))   // an empty or cleared card takes nothing
        .map(f => ({ f, dist: colorDistance(d.colorHex, (f.colorHex || "").toUpperCase()) }))
        .sort((a, b) => a.dist - b.dist)
        .find(c => c.dist <= COLOR_MATCH_THRESHOLD)?.f;

    const spool = filament && (filament.spools || []).filter(s => s.remaining > 0 && !s.removedAt).sort((a, b) => a.remaining - b.remaining)[0];

    return filament && spool ? { filament, spool } : null;
}

// Nothing is taken from a spool until this is confirmed. It writes an override, which the existing deduction
// loop settles once per print and colour (a second click or a stale tab cannot charge it twice).
async function onDeductPartial(item, plan)
{
    const lines = [];
    let unmatched = false;

    plan.forEach(d =>
    {
        const target = findDeductionTarget(d);

        if (!target)
        {
            unmatched = true;
            lines.push(`${d.weight.toFixed(1)} g ${d.material}: NO MATCHING SPOOL`);
            return;
        }

        const left = Math.max(0, target.spool.remaining - d.weight);
        lines.push(`${d.weight.toFixed(1)} g ${d.material} from ${target.filament.brand || ""} ${target.filament.color}: ${target.spool.remaining.toFixed(0)} g -> ${left.toFixed(0)} g`.replace("  ", " "));
    });

    if (unmatched)
    {
        window.alert("Cannot deduct - no matching spool for a colour:\n\n" + lines.join("\n"));
        return;
    }

    if (!window.confirm(`Deduct the estimated waste of "${shrinkMultiObjectName(item.name)}" from the spools?\n\n${lines.join("\n")}\n\nThis is an estimate, not a measurement.`))
        return;

    const key = `${item.name}__${item.start}`;
    const rounded = plan.map(d => ({ material: d.material, colorHex: d.colorHex, weight: Math.round(d.weight * 100) / 100 }));

    await withFreshLibrary(lib =>
    {
        lib.historyOverrides[key] = rounded.length === 1
            ? { ...rounded[0], partial: true }
            : { details: rounded, partial: true };
    });

    renderPrintHistory(lastHistoryItems);
}

// How far stopped prints got (written by the cron worker, see functions/api/print-partial.js). Fetched at most once a minute.
let printPartials = {};
let printPartialsFetchedAt = 0;

function refreshPrintPartials()
{
    if (Date.now() - printPartialsFetchedAt < 60000)
        return;

    printPartialsFetchedAt = Date.now();

    fetch("/api/print-partial", { cache: "no-store" })
        .then(r => r.ok ? r.json() : null)
        .then(data =>
        {
            if (data && data.partials && JSON.stringify(data.partials) !== JSON.stringify(printPartials))
            {
                printPartials = data.partials;
                renderPrintHistory(lastHistoryItems);
            }
        })
        .catch(() => {});
}

function renderPrintHistory(items)
{
    lastHistoryItems = items || [];
    refreshPrintPartials();

    const list = byId("printHistoryList");

    if (!list)
        return;

    list.innerHTML = "";

    if (!items || items.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No prints logged yet";
        list.appendChild(empty);
        return;
    }

    const visibleItems = historyShowAll ? items : items.slice(0, HISTORY_COLLAPSED_COUNT);

    // Already newest-first from the device.
    visibleItems.forEach(item =>
    {
        // item.outcome is the printer's own gcode_state at the moment it
        // stopped running - "FINISH" for a normal completion. "PAUSE" is a
        // genuinely different situation from "FAILED"/cancelled (Bambu's
        // firmware uses FAILED for both a real failure AND a user-
        // initiated cancel, but PAUSE means the print is/was just paused,
        // not abandoned - confirmed live: a 15s "PAUSE" entry immediately
        // followed by a fresh full-length print of the same file, which a
        // red "Cancelled/failed" badge misrepresented as filament lost to
        // a failure). Both still skip auto-deduction (see
        // processFilamentDeductions) since there's no reliable way to
        // measure a partial amount from any data source available here -
        // only the wording/color differ.
        const isPause = item.outcome === "PAUSE";

        // An override means someone already confirmed this print's real
        // result and weight (see processFilamentDeductions' own identical
        // reasoning) - showing a red "Cancelled/failed" badge for a print
        // that's already been deducted as a normal completion just reads
        // as a bug ("why does this look wrong but the spool is right").
        const historyKey = `${item.name}__${item.start}`;
        const override = filamentLibrary.historyOverrides[historyKey];
        // A RECOVERED row is built from Bambu Cloud's task list (see recoverOrphanedTasks) for a print the device
        // history never saw: its real outcome is unknown, so it must not read as a failure.
        const isRecovered = item.outcome === "RECOVERED";
        const notFinished = item.outcome && item.outcome !== "FINISH" && (!override || override.partial) && !isRecovered;

        const row = document.createElement("div");
        row.className = "historyItem historyItemClickable";
        row.style.borderLeftColor = notFinished ? (isPause ? "var(--yellow)" : "var(--red)") : "var(--cyan)";
        row.tabIndex = 0;
        row.setAttribute("role", "button");

        const left = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = shrinkMultiObjectName(item.name) || "Untitled";
        left.appendChild(title);

        if (notFinished)
        {
            const badge = document.createElement("span");
            badge.className = "historyOutcomeBadge";
            badge.textContent = isPause ? "Paused" : "Cancelled/failed";
            left.appendChild(badge);
        }
        else if (isRecovered)
        {
            const badge = document.createElement("span");
            badge.className = "historyOutcomeBadge";
            badge.style.color = "var(--muted)";
            badge.textContent = "From Bambu Cloud";
            left.appendChild(badge);
        }

        // Both fall back to the device's own (possibly corrupted) values
        // when no override carries a corrected one - see gcode-sync.js's
        // own comment for how a connectivity outage at the exact moment a
        // print ended can leave Bambu's permanent cloud record with a
        // wrong layer count and duration despite a completely normal print.
        // "RECOVERED" entries (see recoverOrphanedTasks) have no device
        // data at all to fall back to - Task API doesn't report a layer
        // count, so showing "0" would read as another corrupted value
        // rather than the honest "we never actually knew" it is.
        const displayLayers = (override && typeof override.layers === "number")
            ? override.layers
            : (item.outcome === "RECOVERED" ? "?" : (item.layers || 0));

        // See getCorrectedHistoryTimes' own comment - display-only, never
        // affects historyKey/deduction below, which still uses item.start
        // unchanged.
        const correctedTimes = getCorrectedHistoryTimes(item);

        const sub = document.createElement("small");
        sub.textContent = `${displayLayers} layers - ${formatDeviceDate(correctedTimes.start)}`;
        left.appendChild(sub);

        // A recovered override written while its job was still running (see
        // taskLooksStillRunning) carries Bambu's placeholder end time as its
        // durationSeconds - e.g. 14 s for an 81 g print. Don't display that.
        const matchedForDuration = override ? matchTaskForHistoryItem(item) : null;
        const overrideDurationOk = override && typeof override.durationSeconds === "number"
            && durationPlausibleForWeight(
                override.weight || (override.details || []).reduce((t, d) => t + (d.weight || 0), 0)
                    || (matchedForDuration && matchedForDuration.weight) || 0,
                override.durationSeconds);

        const time = document.createElement("span");
        time.textContent = overrideDurationOk
            ? formatTime(override.durationSeconds)
            : printDuration(correctedTimes.start, correctedTimes.end);

        row.appendChild(left);
        row.appendChild(time);

        const isExpanded = expandedHistoryKeys.has(historyKey);

        const detail = document.createElement("div");
        detail.className = "historyDetail";
        detail.hidden = !isExpanded;
        row.setAttribute("aria-expanded", isExpanded ? "true" : "false");

        const usage = parseTrayUsage(item.trays);
        const matchedTask = usage.length === 0 ? matchTaskForHistoryItem(item) : null;
        const resolvedUsage = resolveItemUsage(item);

        // Manual corrections win over everything else - Bambu's own Task
        // API is confirmed unreliable for jobs whose AMS slot wasn't
        // explicitly set during slicing (Bambu Handy jobs, or auto-assigned
        // on the printer's own screen): it falls back to a placeholder
        // (slot 0, or a hardcoded default color) rather than the tray
        // actually used, and there's no way to recover the true value from
        // that API after the fact.
        if (resolvedUsage.length > 0)
        {
            const chips = document.createElement("div");
            chips.className = "usageChips";
            resolvedUsage.forEach(e => chips.appendChild(usageChip(e)));
            detail.appendChild(chips);

            if (override && override.source === "gcode")
            {
                const verified = document.createElement("p");
                verified.className = "gcodeVerified";
                verified.textContent = "Verified from printer's gcode";
                detail.appendChild(verified);
            }
        }
        else
        {
            const none = document.createElement("p");
            // Distinguish "Task API never had this print" (Bambu Handy
            // starts sometimes don't populate amsDetail at all, or the
            // task has aged out of Task API's rolling window) from the
            // A1 AMS-lite's genuine reporting gap, so it's clear "Fix
            // filament" is the only way to recover this one rather than
            // waiting for it to resolve itself.
            none.textContent = item.trays
                ? "No filament usage recorded for this print - the A1's AMS-lite doesn't report enough data to measure it."
                : "No filament usage recorded - Bambu's Task API has no per-color breakdown for this print. Use \"Fix filament\" below to correct it manually.";
            detail.appendChild(none);
        }

        // Stopped/failed print: show an ESTIMATE of the filament already used (display only, never deducted).
        // Quick estimate = slicer grams x the printer's own progress % (layer share only as a fallback, it runs ahead).
        // Per-colour grams come later from the LAN gcode agent (scripts/partial_gcode_agent.py) and win when present.
        const partial = notFinished ? printPartials[historyKey] : null;

        if (override && override.partial)
        {
            const done = document.createElement("p");
            done.className = "gcodeVerified";
            done.textContent = "Estimated waste deducted from the spools (confirmed by you)";
            detail.appendChild(done);
        }
        else if (partial)
        {
            const fullGrams = resolvedUsage.reduce((t, e) => t + (parseFloat(e.amount) || 0), 0);
            const pct = partialPct(partial);
            const quick = fullGrams > 0 && pct > 0 ? fullGrams * pct / 100 : 0;
            const parts = [];

            if (pct > 0)
                parts.push(`stopped at ${pct}%${partial.layer && partial.totalLayers ? ` (layer ${partial.layer}/${partial.totalLayers})` : ""}`);

            if (partial.perColour && partial.perColour.length > 0)
            {
                const sum = partial.perColour.reduce((t, c) => t + c.grams, 0);
                parts.push("used about " + partial.perColour.map(c => `${c.grams.toFixed(1)} g ${c.material}`).join(" + ") + " (from gcode)");

                if (quick > 0 && Math.abs(sum - quick) / quick > 0.15)
                    parts.push(`quick estimate was ${quick.toFixed(0)} g - differs by more than 15%`);
            }
            else if (quick > 0)
                parts.push(`about ${quick.toFixed(0)} g of ${fullGrams.toFixed(0)} g used (estimate)`);

            if (parts.length > 1)
            {
                const wasted = document.createElement("p");
                wasted.className = "gcodeVerified";
                wasted.textContent = parts.join(" - ");
                detail.appendChild(wasted);

                const plan = partialDeductionPlan(partial, resolvedUsage);

                if (plan.length > 0)
                {
                    const dedBtn = document.createElement("button");
                    dedBtn.type = "button";
                    dedBtn.className = "infoBtn";
                    dedBtn.textContent = "Deduct estimated waste...";
                    dedBtn.addEventListener("click", e => { e.stopPropagation(); onDeductPartial(item, plan); });
                    detail.appendChild(dedBtn);
                }
            }
        }

        const fixBtn = document.createElement("button");
        fixBtn.type = "button";
        fixBtn.className = "infoBtn";
        fixBtn.style.marginTop = "8px";
        fixBtn.textContent = override ? "Edit correction" : "Fix filament";
        fixBtn.addEventListener("click", (event) =>
        {
            event.stopPropagation();
            onFixHistoryFilament(item, matchedTask);
        });
        detail.appendChild(fixBtn);

        const times = document.createElement("p");
        times.textContent = `Started ${formatDeviceDate(correctedTimes.start)} - Ended ${formatDeviceDate(correctedTimes.end)}`;
        if (correctedTimes.corrected)
            times.textContent += " (corrected from Task API - device's own clock missed the real start)";
        detail.appendChild(times);

        row.appendChild(detail);

        const toggle = () =>
        {
            const hidden = detail.hidden;
            detail.hidden = !hidden;
            row.setAttribute("aria-expanded", hidden ? "true" : "false");

            if (hidden)
                expandedHistoryKeys.add(historyKey);
            else
                expandedHistoryKeys.delete(historyKey);
        };

        row.addEventListener("click", toggle);
        row.addEventListener("keydown", (event) =>
        {
            if (event.key === "Enter" || event.key === " ")
            {
                event.preventDefault();
                toggle();
            }
        });

        list.appendChild(row);
    });

    if (items.length > HISTORY_COLLAPSED_COUNT)
    {
        const moreBtn = document.createElement("button");
        moreBtn.type = "button";
        moreBtn.className = "infoBtn";
        moreBtn.style.width = "100%";
        moreBtn.style.marginTop = "8px";
        moreBtn.textContent = historyShowAll
            ? "Show less"
            : `Show more (${items.length - HISTORY_COLLAPSED_COUNT} older)`;

        moreBtn.addEventListener("click", () =>
        {
            historyShowAll = !historyShowAll;
            renderPrintHistory(lastHistoryItems);
        });

        list.appendChild(moreBtn);
    }
}

// Firmware timestamps are local "YYYY-MM-DD HH:MM:SS" strings.
function parseDeviceTime(s)
{
    if (!s || s === "unknown" || s === "pending")
        return null;

    const d = new Date(s.replace(" ", "T"));
    return isNaN(d.getTime()) ? null : d;
}

// The device's raw "YYYY-MM-DD HH:MM:SS" is only reformatted for display -
// matching (processedPrints keys, matchTaskForHistoryItem, printDuration)
// keeps using the raw string untouched.
function formatDeviceDate(s)
{
    if (!s || s === "unknown" || s === "pending")
        return s || "?";

    const [datePart, timePart] = s.split(" ");
    const [year, month, day] = (datePart || "").split("-");

    if (!year || !month || !day)
        return s;

    return `${day}.${month}.${year}${timePart ? " " + timePart : ""}`;
}

function printDuration(start, end)
{
    const a = parseDeviceTime(start);
    const b = parseDeviceTime(end);

    if (!a || !b)
        return "--";

    return formatTime(Math.max(0, Math.round((b - a) / 1000)));
}

// Corrects the DISPLAYED start/end/duration for a history entry whose
// device-recorded values are implausible - purely a rendering fix, never
// writes anything anywhere, and never touches the historyKey/deductionLog/
// historyOverrides/processedPrints keys (which all still key off the
// device's own, unchanged item.start) - deliberately, to avoid any risk
// of the nearby-key double-deduction bug class fixed elsewhere in this
// project (see filament-library.js's stripDuplicateDeductions).
// Confirmed live 2026-09-26: a print that started while the Bambu Cloud
// connection was stuck (see bambu_client.cpp) only had its RUNNING
// transition observed once the connection recovered, right near the
// print's real end - historyOnPrintStart() then recorded THAT moment as
// the start, producing an absurd "22 second" print that actually took
// ~11 minutes. Task API's own startTime/endTime come from Bambu's cloud
// side, unaffected by the device's own tracking gap, so this prefers
// Task API's duration whenever it's wildly larger than the device's own -
// a normal print's two independently-sourced durations should agree
// within a few seconds.
function getCorrectedHistoryTimes(item)
{
    const fallback = { start: item.start, end: item.end, corrected: false };

    const deviceStart = parseDeviceTime(item.start);
    const deviceEnd = parseDeviceTime(item.end);

    if (!deviceStart || !deviceEnd)
        return fallback;

    const match = matchTaskForHistoryItem(item);

    if (!match || !match.startTime || !match.endTime)
        return fallback;

    const taskStart = new Date(match.startTime);
    const taskEnd = new Date(match.endTime);

    if (isNaN(taskStart.getTime()) || isNaN(taskEnd.getTime()))
        return fallback;

    const deviceDurationSec = (deviceEnd - deviceStart) / 1000;
    const taskDurationSec = (taskEnd - taskStart) / 1000;
    const diffSec = taskDurationSec - deviceDurationSec;

    // Threshold: device duration under half of Task API's AND at least
    // 60s of absolute difference - avoids "correcting" short prints where
    // a few seconds of ordinary reporting drift would otherwise look like
    // a big ratio.
    if (taskDurationSec <= 0 || deviceDurationSec >= taskDurationSec * 0.5 || diffSec < 60)
        return fallback;

    const correctedStart = formatAsDeviceLocalTime(match.startTime);
    const correctedEnd = formatAsDeviceLocalTime(match.endTime);

    if (!correctedStart || !correctedEnd)
        return fallback;

    return { start: correctedStart, end: correctedEnd, corrected: true };
}

// ===== Historical filament spend (Today / Yesterday / This Week) =====
// Reads filamentLibrary.deductionLog directly instead of the live device
// history array - deductionLog is a permanent, KV-backed ledger of exactly
// what was deducted per print (kept for the last ~200 processed prints,
// see processFilamentDeductions), while CYD's own history is a volatile
// ~20-slot rolling buffer. "Today" happens to always fit in that buffer,
// but "Yesterday"/"This Week" can't - once more than ~20 prints have run
// since the period started, older ones silently fall off the device's own
// list and would undercount. deductionLog isn't subject to that limit.
let selectedSpendPeriod = "today";
// 1-12, defaults to the current calendar month - only consulted when
// selectedSpendPeriod === "month".
let selectedSpendMonth = new Date().getMonth() + 1;

function spendPeriodStart(period)
{
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    if (period === "yesterday")
    {
        start.setDate(start.getDate() - 1);
        return start;
    }

    if (period === "week")
    {
        // Rolling 7 days including today, not "since Monday" - avoids
        // week-start-day ambiguity and just answers "last 7 days".
        start.setDate(start.getDate() - 6);
        return start;
    }

    if (period === "month")
    {
        // Current calendar year - the dropdown only picks a month (1-12),
        // there's no year selector, so this always means "this year".
        return new Date(start.getFullYear(), selectedSpendMonth - 1, 1);
    }

    return start;   // today
}

function spendPeriodEnd(period)
{
    if (period === "yesterday")
    {
        const end = new Date();
        end.setHours(0, 0, 0, 0);
        return end;   // exclusive - up to the start of today
    }

    if (period === "month")
    {
        // Exclusive upper bound: the 1st of the FOLLOWING month. Works
        // the same whether the selected month is the current one (still
        // in progress) or a past one (already fully elapsed) - either
        // way this correctly bounds the whole month.
        const now = new Date();
        return new Date(now.getFullYear(), selectedSpendMonth, 1);
    }

    const end = new Date();
    end.setSeconds(end.getSeconds() + 1);   // inclusive of right now
    return end;
}

// deductionLog keys are "${item.name}__${item.start}" - item.start is
// always a fixed "YYYY-MM-DD HH:MM:SS" device timestamp with no "__" in
// it, so the LAST "__" is always the real separator even if item.name
// itself happens to contain one.
function deductionKeyDate(key)
{
    const idx = key.lastIndexOf("__");
    return idx === -1 ? null : parseDeviceTime(key.slice(idx + 2));
}

function renderTodayTotals()
{
    const list = byId("todayTotalsList");

    if (!list)
        return;

    list.innerHTML = "";

    const start = spendPeriodStart(selectedSpendPeriod);
    const end = spendPeriodEnd(selectedSpendPeriod);

    // Group by colour+material: two different "reds" (e.g. red PLA vs red
    // PETG) stay separate rather than being merged into one bogus total.
    const groups = new Map();
    const printsInPeriod = new Set();

    for (const [key, log] of Object.entries(filamentLibrary.deductionLog || {}))
    {
        const d = deductionKeyDate(key);
        if (!d || d < start || d >= end)
            continue;

        printsInPeriod.add(key);

        for (const [hex, entry] of Object.entries(log || {}))
        {
            const grams = gramsOf(entry);

            if (!grams)
                continue;

            // deductionLog's hex keys are the RAW source color (Task API's
            // targetColor or the live tray reading) at the moment of
            // deduction, not the library's own stored hex - same "BCBCBC
            // vs BBBBBB, both gray" mismatch as elsewhere. filamentId (see
            // its own comment on deductionLog) resolves this exactly when
            // recorded - only a legacy entry from before that falls back
            // to the color-distance guess, which is a REAL mis-pick risk
            // whenever two different materials share a near-identical
            // color: confirmed live, PLA Cotton White and PETG Basic White
            // are both FFFFFF (same for Black), and every PETG White/Black
            // print here showed up as "PLA - White"/"PLA - Black" because
            // the guess always landed on whichever sorted first.
            const recordedId = filamentIdOf(entry);
            const filament = recordedId
                ? filamentLibrary.filaments.find(f => f.id === recordedId)
                : filamentLibrary.filaments
                    .map(f => ({ f, dist: colorDistance(hex, (f.colorHex || "").toUpperCase()) }))
                    .sort((a, b) => a.dist - b.dist)
                    .find(c => c.dist <= COLOR_MATCH_THRESHOLD)?.f;
            const material = filament ? filament.material : "?";
            const canonicalColor = filament ? filament.colorHex : hex;
            const gKey = `${canonicalColor}|${material}`;
            const prev = groups.get(gKey) || { color: canonicalColor, type: material, total: 0, prints: new Set() };
            prev.total += grams;
            prev.prints.add(key);
            groups.set(gKey, prev);
        }
    }

    setText("todayPrintCount", `${printsInPeriod.size} print${printsInPeriod.size === 1 ? "" : "s"}`);

    if (groups.size === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = printsInPeriod.size === 0
            ? "No prints logged in this period"
            : `${printsInPeriod.size} print(s), no filament usage recorded`;
        list.appendChild(empty);
        return;
    }

    groups.forEach(g =>
    {
        const row = document.createElement("div");
        row.className = "historyItem";
        row.style.borderLeftColor = trayColorCss(g.color);

        const left = document.createElement("div");

        const title = document.createElement("strong");
        // Same "Material - Color" convention as the Filament Library cards
        // right below this panel, so the two sections read consistently.
        title.textContent = `${g.type || "?"} - ${guessColorName(g.color)}`;
        left.appendChild(title);

        const sub = document.createElement("small");
        sub.textContent = `${g.prints.size} print(s)`;
        left.appendChild(sub);

        const total = document.createElement("span");
        total.textContent = `${g.total.toFixed(2)}g`;

        row.appendChild(left);
        row.appendChild(total);

        list.appendChild(row);
    });
}

function setSpendPeriod(period)
{
    const monthSelect = byId("spendMonthSelect");

    if (monthSelect)
        monthSelect.hidden = period !== "month";

    if (period === selectedSpendPeriod)
        return;

    selectedSpendPeriod = period;

    document.querySelectorAll(".spendPeriodBtn").forEach(btn =>
    {
        btn.classList.toggle("active", btn.dataset.period === period);
    });

    renderTodayTotals();
}

document.querySelectorAll(".spendPeriodBtn").forEach(btn =>
{
    btn.addEventListener("click", () => setSpendPeriod(btn.dataset.period));
});

const spendMonthSelect = byId("spendMonthSelect");

if (spendMonthSelect)
{
    spendMonthSelect.value = String(selectedSpendMonth);
    spendMonthSelect.addEventListener("change", () =>
    {
        selectedSpendMonth = Number(spendMonthSelect.value);
        renderTodayTotals();
    });
}

// Blanks every live reading rather than leaving the last known numbers on
// screen - with the plug unreachable there is nothing being measured, and
// stale wattage sitting there reads as if it were current.
function setPowerOffline(reason)
{
    setText("powerState", "OFFLINE");

    setText("powerWatts", "--");
    setText("powerVolts", "--");
    setText("powerAmps", "--");

    setText("powerToday", "-- kWh");
    setText("powerYesterday", "-- kWh");
    setText("powerTotal", "-- kWh");

    setText("powerRelayState", "--");
    setRelayButtons(null);

    lastRelayState = null;

    const resultEl = byId("powerToggleResult");

    if (resultEl && reason)
        resultEl.textContent = reason;
}

function updatePower(data)
{
    // master publishes an explicit {"online":false} marker over the
    // retained reading when it can't reach the plug (see power_client.cpp).
    if (data && data.online === false)
    {
        setPowerOffline(data.error ? `Plug unreachable: ${data.error}` : "Plug unreachable.");
        return;
    }

    lastPowerMessageAt = Date.now();

    setText("powerState", "ONLINE");

    const w = Number(data.powerW) || 0;
    const v = Number(data.voltage) || 0;
    const a = Number(data.current) || 0;

    setText("powerWatts", w.toFixed(0));
    setText("powerVolts", v.toFixed(0));
    // 3 decimals, not 2: the plug's BL0937 reports milliamp resolution
    // (e.g. 0.103A), and rounding to 2 threw away that last digit - at
    // this printer's idle draw the whole reading lives in it, where 0.103
    // vs 0.115 displayed identically as "0.10".
    setText("powerAmps", a.toFixed(3));

    // 3 decimals for the same reason as current above - Tasmota reports
    // kWh to milli-kWh (0.021), and 2 decimals rounded a real day's
    // consumption down to "0.02", or to a flat "0.00" for anything under
    // 5Wh. The printer idling overnight lives entirely in that third digit.
    // Read live from the plug via master (see power_client.cpp's
    // refreshPlugIdentity) rather than hardcoded - the previous static
    // string outlived the plug it described by a whole hardware swap,
    // still naming a unit that had been dead for days. Absent on an older
    // master build, so leave whatever's there rather than blanking it.
    if (data.plugInfo)
        setText("powerDeviceInfo", data.plugInfo);

    setText("powerToday", `${(Number(data.todayKwh) || 0).toFixed(3)} kWh`);
    setText("powerYesterday", `${(Number(data.yesterdayKwh) || 0).toFixed(3)} kWh`);
    setText("powerTotal", `${(Number(data.totalKwh) || 0).toFixed(3)} kWh`);

    // relayState is best-effort on the device side (a separate lightweight
    // poll from the wattage/voltage/current numbers above) - absent if
    // that particular request failed, not necessarily if the relay is off.
    if (data.relayState === "ON" || data.relayState === "OFF")
    {
        lastRelayState = data.relayState;
        setText("powerRelayState", data.relayState);
        setRelayButtons(data.relayState);
    }

    recordPowerSample(w, v, a);
}

// ===== Plug Timers (Tasmota's own Timer engine, mirrored 1:1 rather than
// reinvented - master polls the plug's real `Timers` command response and
// republishes it unmodified on TIMER_STATE_TOPIC, see master's
// timer_client.cpp) =====

// Tasmota supports 16 slots per plug, but this dashboard only ever needs a
// handful (start/stop the printer around a schedule) - showing all 16 was
// more clutter than the feature earns. Slots above this are still fully
// usable from Tasmota's own web UI (192.168.1.74/tm) if ever needed; this
// only limits what THIS dashboard renders.
const TIMER_SLOT_COUNT = 3;

const TIMER_ACTION_LABELS = ["Off", "On", "Toggle"];
const TIMER_MODE_LABELS = ["Time", "Sunrise", "Sunset"];
const TIMER_DAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

let timerState = null;
let timerOpenSlots = new Set();
let lastTimerMessageAt = 0;

// A slot's Days field is "0000000" (7 chars, Sun->Sat, 1 = active that
// day) - Tasmota's own convention, confirmed live against the plug before
// any of this was written rather than guessed from documentation (see the
// two boot-loop incidents from an earlier, inferred vendor template).
function timerDaysSummary(days)
{
    if (!days || days.length !== 7)
        return "no days";

    const active = [];

    for (let i = 0; i < 7; i++)
    {
        if (days[i] === "1")
            active.push(TIMER_DAY_LABELS[i]);
    }

    if (active.length === 0)
        return "no days";

    if (active.length === 7)
        return "every day";

    return active.join(",");
}

function timerSlotSummary(t)
{
    if (!t || !t.Enable)
        return "Disabled";

    const when = t.Mode === 0
        ? (t.Time || "--:--")
        : `${TIMER_MODE_LABELS[t.Mode] || "?"}${t.Window ? ` ±${t.Window}m` : ""}`;

    const action = TIMER_ACTION_LABELS[t.Action] || "?";

    return `${timerDaysSummary(t.Days)} ${when} → ${action}${t.Repeat ? "" : " (once)"}`;
}

function setTimersOffline(reason)
{
    setText("timerGlobalState", "--");

    const toggleBtn = byId("timerGlobalToggleBtn");

    if (toggleBtn)
        toggleBtn.disabled = true;

    const resultEl = byId("timerGlobalResult");

    if (resultEl && reason)
        resultEl.textContent = reason;

    timerState = null;

    const list = byId("timerSlotsList");

    if (list)
        list.innerHTML = "";
}

function buildTimerSlotMarkup(slot)
{
    const dayButtons = TIMER_DAY_LABELS.map((label, i) =>
        `<button type="button" class="timerDayBtn" data-day="${i}">${label}</button>`
    ).join("");

    return `
        <button type="button" class="timerSlotHeader">
            <span class="timerSlotDot"></span>
            <span class="timerSlotTitle">Timer ${slot}</span>
            <span class="timerSlotSummary">--</span>
            <span class="timerSlotChevron">▾</span>
        </button>
        <div class="timerSlotBody" hidden>
            <div class="timerFieldRow">
                <label><input type="checkbox" class="timerInput timerEnable"> Enabled</label>
                <label>Action <select class="timerInput timerAction">
                    <option value="0">Off</option>
                    <option value="1">On</option>
                    <option value="2">Toggle</option>
                </select></label>
                <label><input type="checkbox" class="timerInput timerRepeat"> Repeat weekly</label>
            </div>
            <div class="timerFieldRow">
                <label>Mode <select class="timerInput timerMode">
                    <option value="0">Time</option>
                    <option value="1">Sunrise</option>
                    <option value="2">Sunset</option>
                </select></label>
                <label class="timerTimeField">Time <input type="time" class="timerInput timerTime"></label>
                <label class="timerWindowField" hidden>Window (min, +/-) <input type="number" class="timerInput timerWindow" min="0" max="60" style="width:60px"></label>
            </div>
            <div class="timerFieldRow">
                <span>Days:</span>
                <div class="timerDays">${dayButtons}</div>
            </div>
            <div class="timerSlotActions">
                <button type="button" class="infoBtn timerSlotSave">Save</button>
                <span class="timerSlotStatus"></span>
            </div>
        </div>
    `;
}

function fillTimerSlotFields(row, t)
{
    const enableEl = row.querySelector(".timerEnable");
    const actionEl = row.querySelector(".timerAction");
    const repeatEl = row.querySelector(".timerRepeat");
    const modeEl = row.querySelector(".timerMode");
    const timeEl = row.querySelector(".timerTime");
    const windowEl = row.querySelector(".timerWindow");
    const timeField = row.querySelector(".timerTimeField");
    const windowField = row.querySelector(".timerWindowField");

    if (enableEl) enableEl.checked = Boolean(t.Enable);
    if (actionEl) actionEl.value = String(t.Action ?? 0);
    if (repeatEl) repeatEl.checked = Boolean(t.Repeat);
    if (modeEl) modeEl.value = String(t.Mode ?? 0);
    if (timeEl) timeEl.value = t.Time || "00:00";
    if (windowEl) windowEl.value = t.Window ?? 0;

    const mode = Number(t.Mode) || 0;

    if (timeField) timeField.hidden = mode !== 0;
    if (windowField) windowField.hidden = mode === 0;

    const days = (t.Days && t.Days.length === 7) ? t.Days : "0000000";

    row.querySelectorAll(".timerDayBtn").forEach((btn) =>
    {
        const i = Number(btn.dataset.day);
        btn.classList.toggle("active", days[i] === "1");
    });
}

function wireTimerSlotRow(row, slot)
{
    const header = row.querySelector(".timerSlotHeader");

    if (header)
    {
        header.addEventListener("click", () =>
        {
            if (timerOpenSlots.has(slot))
            {
                timerOpenSlots.delete(slot);
            }
            else
            {
                timerOpenSlots.add(slot);

                // Re-fill from the latest known state right when opening,
                // in case this row's fields were last painted before the
                // user's own previous edit (or before any data had
                // arrived at all when the row was first created).
                if (timerState)
                    fillTimerSlotFields(row, timerState[`Timer${slot}`] || {});
            }

            renderTimerSlots();
        });
    }

    const modeEl = row.querySelector(".timerMode");

    if (modeEl)
    {
        modeEl.addEventListener("change", () =>
        {
            const mode = Number(modeEl.value);
            const timeField = row.querySelector(".timerTimeField");
            const windowField = row.querySelector(".timerWindowField");

            if (timeField) timeField.hidden = mode !== 0;
            if (windowField) windowField.hidden = mode === 0;
        });
    }

    row.querySelectorAll(".timerDayBtn").forEach((btn) =>
    {
        btn.addEventListener("click", () => btn.classList.toggle("active"));
    });

    const saveBtn = row.querySelector(".timerSlotSave");

    if (saveBtn)
    {
        saveBtn.addEventListener("click", async () =>
        {
            const statusEl = row.querySelector(".timerSlotStatus");

            const days = TIMER_DAY_LABELS.map((_, i) =>
                row.querySelector(`.timerDayBtn[data-day="${i}"]`).classList.contains("active") ? "1" : "0"
            ).join("");

            const timer = {
                Enable: row.querySelector(".timerEnable").checked ? 1 : 0,
                Mode: Number(row.querySelector(".timerMode").value),
                Time: row.querySelector(".timerTime").value || "00:00",
                Window: Number(row.querySelector(".timerWindow").value) || 0,
                Days: days,
                Repeat: row.querySelector(".timerRepeat").checked ? 1 : 0,
                Output: 1,
                Action: Number(row.querySelector(".timerAction").value),
            };

            saveBtn.disabled = true;
            statusEl.textContent = "Saving...";

            try
            {
                const res = await fetch("/api/trigger-timer-set", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ slot, timer }),
                });
                const data = await res.json();

                statusEl.textContent = res.ok ? "Saved." : `Error: ${data.error || res.statusText}`;

                // The next state publish (master forces an immediate
                // re-poll right after any SET command) will repaint this
                // row from the plug's own confirmed state - closing it now
                // rather than leaving it open indefinitely waiting for
                // that is simpler than tracking a "just saved" flag.
                if (res.ok)
                    timerOpenSlots.delete(slot);
            }
            catch (err)
            {
                statusEl.textContent = `Request failed: ${err.message}`;
            }
            finally
            {
                saveBtn.disabled = false;
            }
        });
    }
}

function renderTimerSlots()
{
    const list = byId("timerSlotsList");

    if (!list || !timerState)
        return;

    for (let slot = 1; slot <= TIMER_SLOT_COUNT; slot++)
    {
        const t = timerState[`Timer${slot}`] || {};
        const isOpen = timerOpenSlots.has(slot);
        let row = list.querySelector(`.timerSlot[data-slot="${slot}"]`);

        if (!row)
        {
            row = document.createElement("div");
            row.className = "timerSlot";
            row.dataset.slot = String(slot);
            row.innerHTML = buildTimerSlotMarkup(slot);
            list.appendChild(row);
            wireTimerSlotRow(row, slot);
        }

        row.classList.toggle("expanded", isOpen);

        const dot = row.querySelector(".timerSlotDot");
        const summary = row.querySelector(".timerSlotSummary");
        const body = row.querySelector(".timerSlotBody");

        if (dot)
            dot.classList.toggle("on", Boolean(t.Enable));

        if (summary)
            summary.textContent = timerSlotSummary(t);

        if (body)
            body.hidden = !isOpen;

        // Only repaint the edit fields while the row is COLLAPSED - a live
        // re-poll landing while the user has this row open editing it
        // would otherwise stomp their in-progress changes with whatever
        // was last saved.
        if (!isOpen)
            fillTimerSlotFields(row, t);
    }
}

function updateTimers(data)
{
    lastTimerMessageAt = Date.now();
    timerState = data;

    setText("timerGlobalState", data.Timers === "ON" ? "ON" : "OFF");

    const toggleBtn = byId("timerGlobalToggleBtn");

    if (toggleBtn)
    {
        toggleBtn.disabled = false;
        toggleBtn.textContent = data.Timers === "ON" ? "Turn OFF" : "Turn ON";
    }

    // Tasmota's global "Timers" switch gates ALL 16 slots at once - a slot
    // with its own Enable=1 still silently never fires while this is OFF.
    // Confirmed live as the actual cause of a "I set a timer and it just
    // doesn't fire" report: the slot itself was configured correctly, only
    // this master switch was off, with nothing in the UI saying so. Scoped
    // to "some slot is actually enabled" rather than always showing this
    // when OFF, so it doesn't nag on every visit when timers are
    // deliberately unused.
    const warningEl = byId("timerGlobalWarning");

    if (warningEl)
    {
        const someSlotEnabled = Object.keys(data).some(
            (key) => /^Timer\d+$/.test(key) && data[key] && data[key].Enable
        );

        const shouldWarn = data.Timers !== "ON" && someSlotEnabled;

        warningEl.hidden = !shouldWarn;

        if (shouldWarn)
            warningEl.textContent = "⚠ Master switch above is OFF - enabled timers below will NOT fire until it's turned ON.";
    }

    renderTimerSlots();
}

// ===== Power history (Min/Max/Average + the line graph) =====
//
// Scoped to the CURRENT PRINT, not an open-ended session - resets
// whenever data.currentStart (the printer's own per-print start
// timestamp, stable across pause/resume, see updatePrinter() below)
// changes to a new value. Persisted to this browser's localStorage, NOT
// to Cloudflare KV - the plug reports every 10s, and print_watch's own KV
// writes already had to be throttled to stay under the free-tier daily
// write limit (see print_watch.py), so writing every power sample
// server-side would blow through that same budget for comparatively
// little benefit. localStorage has no such quota concern (it's local to
// this browser/device), so a write per sample is fine - it just means
// the history is per-device, not shared across browsers.

const POWER_HISTORY_MAX = 360; // ~1 hour of samples at the plug's 10s poll interval
const POWER_HISTORY_STORAGE_KEY = "powerHistoryV1";

const powerHistory = []; // { w, v, a }[]

// Last relay state actually reported by the device - the toggle button
// below sends the OPPOSITE of this, so it always reflects reality even if
// someone flips the plug by hand (Tasmota's own web UI, physical button)
// rather than only through this dashboard.
let lastRelayState = null;

// The print (by its data.currentStart value) the current powerStats/
// powerHistory belong to - null until the first print start is seen.
let lastPrintStart = null;

const powerStats = {
    w: { min: Infinity, max: -Infinity, sum: 0, count: 0 },
    v: { min: Infinity, max: -Infinity, sum: 0, count: 0 },
    a: { min: Infinity, max: -Infinity, sum: 0, count: 0 },
};

// ===== Energy per print (Usage History card) =====
//
// The old Usage History table showed the whole DAY's min/max/avg watts
// smeared across every print and every idle gap in between - not
// actionable ("is 626W good or bad?" has no answer without knowing which
// print that was). What's actually useful is "how much did THIS print
// cost", so this shows a real per-print kWh instead.
//
// Tracked entirely server-side now (scripts/print_watch.py, on the same
// GitHub Actions cron that already watches for RUNNING->FINISH - see its
// own comments), NOT in the browser - an earlier version of this sampled
// the plug's cumulative Total-kWh counter from inside updatePower/
// updatePrinter, which only ever ran while a tab happened to be open,
// so any unattended print silently had no entry. print_watch.py has no
// such gap: it snapshots totalKwh at print start and again at FINISH
// regardless of whether a browser is open anywhere, and pushes the delta
// to /api/power-per-print. This just displays that log, refreshed
// alongside the day-level history in loadPowerHistoryCard().
let powerPerPrintLog = [];   // [{ key, name, start, kwh }], from the server

function savePowerHistory()
{
    try
    {
        localStorage.setItem(POWER_HISTORY_STORAGE_KEY, JSON.stringify({ history: powerHistory, stats: powerStats, printStart: lastPrintStart }));
    }
    catch (err)
    {
        // Storage full/disabled (private browsing, quota exceeded) - the
        // graph just won't survive a reload this time, not worth surfacing.
    }
}

function loadPowerHistory()
{
    let saved;

    try
    {
        saved = JSON.parse(localStorage.getItem(POWER_HISTORY_STORAGE_KEY));
    }
    catch (err)
    {
        return;
    }

    if (!saved || !Array.isArray(saved.history))
        return;

    // Mutate the existing array/object in place rather than reassigning -
    // both are declared const and already captured by reference in the
    // functions below.
    powerHistory.push(...saved.history.slice(-POWER_HISTORY_MAX));

    for (const key of ["w", "v", "a"])
    {
        if (saved.stats && saved.stats[key])
            Object.assign(powerStats[key], saved.stats[key]);
    }

    lastPrintStart = saved.printStart || null;

    renderPowerStats();
    schedulePowerChartDraw();
}

function resetPowerStatsForNewPrint()
{
    powerHistory.length = 0;

    for (const key of ["w", "v", "a"])
        Object.assign(powerStats[key], { min: Infinity, max: -Infinity, sum: 0, count: 0 });

    savePowerHistory();
    renderPowerStats();
    schedulePowerChartDraw();
}

function fmtPowerStat(value, digits)
{
    return Number.isFinite(value) ? value.toFixed(digits) : "--";
}

function renderPowerStats()
{
    setText("powerMinW", fmtPowerStat(powerStats.w.min, 0));
    setText("powerMaxW", fmtPowerStat(powerStats.w.max, 0));
    setText("powerAvgW", powerStats.w.count ? (powerStats.w.sum / powerStats.w.count).toFixed(0) : "--");

    setText("powerMinV", fmtPowerStat(powerStats.v.min, 0));
    setText("powerMaxV", fmtPowerStat(powerStats.v.max, 0));
    setText("powerAvgV", powerStats.v.count ? (powerStats.v.sum / powerStats.v.count).toFixed(0) : "--");

    setText("powerMinA", fmtPowerStat(powerStats.a.min, 2));
    setText("powerMaxA", fmtPowerStat(powerStats.a.max, 2));
    setText("powerAvgA", powerStats.a.count ? (powerStats.a.sum / powerStats.a.count).toFixed(2) : "--");
}

const powerChartCanvas = byId("powerChart");
const powerChartCtx = powerChartCanvas ? powerChartCanvas.getContext("2d") : null;
let powerChartDrawQueued = false;

function schedulePowerChartDraw()
{
    if (!powerChartCtx || powerChartDrawQueued)
        return;

    // Coalesce bursts of updates (a new sample plus a window resize
    // landing in the same tick) into a single redraw on the next frame,
    // rather than repainting the canvas multiple times back to back.
    powerChartDrawQueued = true;
    requestAnimationFrame(() =>
    {
        powerChartDrawQueued = false;
        drawPowerChart();
    });
}

function recordPowerSample(w, v, a)
{
    powerHistory.push({ w, v, a });

    if (powerHistory.length > POWER_HISTORY_MAX)
        powerHistory.shift();

    for (const [key, value] of [["w", w], ["v", v], ["a", a]])
    {
        const s = powerStats[key];

        // 0 means the plug is idle/off, not a real minimum worth
        // recording - a printer briefly reading 0W shouldn't permanently
        // pin "min" at 0 for the rest of the print once real draw resumes.
        if (value > 0 && value < s.min) s.min = value;
        if (value > s.max) s.max = value;

        s.sum += value;
        s.count += 1;
    }

    savePowerHistory();
    renderPowerStats();
    schedulePowerChartDraw();
}

function resizePowerCanvas()
{
    if (!powerChartCanvas)
        return;

    const rect = powerChartCanvas.getBoundingClientRect();

    if (rect.width === 0 || rect.height === 0)
        return; // hidden tab - nothing to size against yet

    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));

    if (powerChartCanvas.width !== w || powerChartCanvas.height !== h)
    {
        powerChartCanvas.width = w;
        powerChartCanvas.height = h;
    }
}

function smoothLinePath(ctx, points)
{
    // Quadratic curve through each pair's midpoint - a cheap way to get a
    // smooth line without jagged straight segments, without pulling in a
    // charting library for one graph.
    if (points.length < 2)
        return;

    ctx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length - 1; i++)
    {
        const mx = (points[i].x + points[i + 1].x) / 2;
        const my = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
    }

    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
}

function drawPowerSeries(ctx, values, width, height, padding, color)
{
    if (values.length < 2)
        return;

    let min = Math.min(...values);
    let max = Math.max(...values);

    if (min === max)
    {
        // Flat reading (plug idle at a constant draw) - give it headroom
        // so it still draws as a visible line instead of a hairline
        // pinned to one edge.
        min -= 1;
        max += 1;
    }

    const innerW = width - padding * 2;
    const innerH = height - padding * 2;

    const points = values.map((value, i) => ({
        x: padding + (innerW * i) / (values.length - 1),
        y: padding + innerH - ((value - min) / (max - min)) * innerH,
    }));

    ctx.beginPath();
    smoothLinePath(ctx, points);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * (window.devicePixelRatio || 1);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
}

function drawPowerChart()
{
    if (!powerChartCtx || !powerChartCanvas)
        return;

    resizePowerCanvas();

    const width = powerChartCanvas.width;
    const height = powerChartCanvas.height;

    if (powerHistory.length < 2 || width === 0 || height === 0)
    {
        if (width && height) powerChartCtx.clearRect(0, 0, width, height);
        return;
    }

    const padding = 10 * (window.devicePixelRatio || 1);

    powerChartCtx.clearRect(0, 0, width, height);

    const rootStyle = getComputedStyle(document.documentElement);

    // Watts only: volts and amps are in the collapsed "Details" block (the chart used to draw all three, each on its own scale).
    drawPowerSeries(powerChartCtx, powerHistory.map(p => p.w), width, height, padding, rootStyle.getPropertyValue("--green").trim());
}

window.addEventListener("resize", schedulePowerChartDraw);

// ===== Power History card (week/month, server-side via scripts/power_watch.py) =====

// Defaults to "today" to match the tab marked active in index.html - the
// two have to agree, or the card loads a different range than the
// highlighted button claims until you click something.
let powerHistoryPeriod = "today";

const POWER_HISTORY_DAYS = { today: 1, week: 7, month: 30 };

// Last full result per period, so the periodic refresh can re-read only
// TODAY's record - past days' records never change once their UTC day is
// over, but the old refresh re-fetched every one of them every 60s: one KV
// read per day in the period, i.e. 31 reads/minute (~46k/day, nearly half
// the free tier's 100k reads/day) for a tab left on the Month view.
// Confirmed 2026-09-29 while chasing a Cloudflare "50% of daily KV limit"
// alert.
const powerHistoryCache = {};

async function loadPowerHistoryCard({ todayOnly = false } = {})
{
    const period = powerHistoryPeriod;
    const days = POWER_HISTORY_DAYS[period] || 7;
    const cached = powerHistoryCache[period];
    const fetchDays = todayOnly && cached ? 1 : days;
    let data, perPrintData;

    try
    {
        const [histRes, perPrintRes] = await Promise.all([
            fetch(`/api/power-history?days=${fetchDays}`),
            fetch("/api/power-per-print"),
        ]);
        data = await histRes.json();
        perPrintData = await perPrintRes.json();
    }
    catch (err)
    {
        return;
    }

    let records = Array.isArray(data.days) ? data.days : [];

    if (fetchDays !== days)
    {
        // Splice the fresh day record(s) over the cached ones by date - the
        // UTC day may have rolled over since the full load, in which case
        // the fresh record is simply a new day at the front.
        const fresh = new Map(records.map(r => [r.date, r]));
        records = [...records, ...cached.filter(r => !fresh.has(r.date))]
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .slice(0, days);
    }

    powerHistoryCache[period] = records;
    powerPerPrintLog = Array.isArray(perPrintData?.prints) ? perPrintData.prints : [];
    renderPowerHistoryCard(records);
}

function renderPowerHistoryCard(dayRecords)
{
    let totalKwh = 0;

    for (const day of dayRecords)
        totalKwh += Number(day.kwh) || 0;

    // Same 3-decimal reasoning as the live kWh readouts above - this sums
    // per-day totals that are themselves sub-0.1 kWh, so 2 decimals lost
    // most of the signal.
    setText("powerHistTotalKwh", `${totalKwh.toFixed(3)} kWh`);

    // dayRecords.length ("how many DAYS have a record") reads exactly
    // like "how many prints" and is always 0 or 1 on the Today tab either
    // way - confirmed live: it showed "1" over a day with 4+ real prints.
    //
    // What belongs here instead: how many prints happened in this period -
    // not the hourly power sampler's own tick count (that runs whether the
    // printer is idle or not, which isn't "recorded" in the sense this
    // card means), and not de-duplicated by object name either - a print
    // that got paused and resumed (Bambu opens a fresh history entry each
    // time) genuinely drew power again each time it restarted, which is
    // exactly what a POWER card should count. lastHistoryItems is the
    // device's own print history (populated by renderPrintHistory,
    // already loaded for the History panel elsewhere on the page) -
    // reusing spendPeriodStart/End's exact day-boundary logic keeps this
    // consistent with how the Filament panel already counts "prints
    // today" for the same three period names, and with the per-print list
    // below (same filtered set, not just its count).
    const printsInPeriod = powerHistoryPrintsInPeriod(powerHistoryPeriod);

    setText("powerHistDayCount", String(printsInPeriod.length));

    const dayCountLabel = byId("powerHistDayCountLabel");

    if (dayCountLabel)
        dayCountLabel.textContent = powerHistoryPeriod === "today" ? "Prints today" : "Prints recorded";

    const hintEl = byId("powerHistHint");

    if (hintEl)
    {
        // The stock hint ("check back once a few days have passed") is
        // wrong for Today - power_watch.py only writes one rollup an hour,
        // so an empty Today view right after midnight is expected and
        // self-resolving, not a "wait days" situation.
        hintEl.textContent = powerHistoryPeriod === "today"
            ? "No reading recorded yet today - the hourly rollup fills this in."
            : "Collecting data - check back once a few days have passed.";

        hintEl.hidden = dayRecords.length > 0;
    }

    renderPowerPerPrintList(printsInPeriod);
}

// Shared by the "Prints today/recorded" count above and the per-print
// list below, so the two always agree on exactly which prints are "in
// this period" - same day-boundary helpers the Filament tab's own
// prints-today count uses.
function powerHistoryPrintsInPeriod(period)
{
    const periodStart = spendPeriodStart(period);
    const periodEnd = spendPeriodEnd(period);

    return lastHistoryItems.filter(item =>
    {
        const start = parseDeviceTime(item.start);
        return start && start >= periodStart && start < periodEnd;
    });
}

// Matches a history item to its logged energy entry - name first, THEN
// the closest start time within a tolerance, not exact string equality.
// Confirmed live 2026-09-17: a CYD reconnect (the same boot-placeholder
// stall fixed in firmware 1.2.34) left print_watch.py's own live-sampled
// currentStart ~11 minutes later than Bambu Task API's real startTime for
// the very print that reconnect interrupted - two independent sources for
// "when did this print start" that don't always agree to the second, the
// identical cross-source drift problem print_watch.py's own
// find_matching_task() already has to handle for the exact same reason.
// An exact match is tried first (the common case), falling back to
// nearest-in-time only when that fails - never matching a WRONG print
// with the same name from a different day, hours away.
//
// usedKeys prevents the SAME logged entry being handed to more than one
// history row. Confirmed live 2026-09-20: a real failed 1m43s print
// attempt ("Body1_v2.stl") was immediately re-run and finished properly a
// few minutes later - two genuinely distinct prints, same name, minutes
// apart. Without usedKeys, the failed attempt's fuzzy lookup found the
// SUCCESSFUL attempt's own logged energy (nearest in time, same name) and
// displayed it a second time, showing 0.397 kWh for a print that was
// actually never tracked at all (too short for even this Worker's 2-
// minute cadence to observe). Each logged entry can now only ever satisfy
// ONE row.
const POWER_PER_PRINT_MATCH_TOLERANCE_MS = 30 * 60 * 1000;

function findLoggedEnergyFor(item, usedKeys)
{
    const candidates = powerPerPrintLog.filter(p => p.name === item.name && !usedKeys.has(p.key));

    if (candidates.length === 0)
        return null;

    const exact = candidates.find(p => p.start === item.start);

    if (exact)
        return exact;

    const itemStart = parseDeviceTime(item.start);

    if (!itemStart)
        return null;

    let best = null;
    let bestDiffMs = Infinity;

    for (const p of candidates)
    {
        const pStart = parseDeviceTime(p.start);

        if (!pStart)
            continue;

        const diffMs = Math.abs(pStart.getTime() - itemStart.getTime());

        if (diffMs < bestDiffMs)
        {
            bestDiffMs = diffMs;
            best = p;
        }
    }

    return (best && bestDiffMs <= POWER_PER_PRINT_MATCH_TOLERANCE_MS) ? best : null;
}

// The actual "how much did THIS print cost" list - real per-print kWh
// from powerPerPrintLog (fetched server-side in loadPowerHistoryCard, see
// its own comment for how print_watch.py captures it). A print with no
// logged entry (the plug or printer was unreachable through its entire
// start/finish window) still shows, just without a number - honest about
// what wasn't tracked rather than silently dropping the print or making
// up a number for it.
function renderPowerPerPrintList(printsInPeriod)
{
    const list = byId("powerPerPrintList");

    if (!list)
        return;

    if (!printsInPeriod)
        printsInPeriod = powerHistoryPrintsInPeriod(powerHistoryPeriod);

    list.innerHTML = "";

    if (printsInPeriod.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No prints in this period.";
        list.appendChild(empty);
        return;
    }

    const sorted = printsInPeriod
        .slice()
        .sort((a, b) => (parseDeviceTime(b.start) || 0) - (parseDeviceTime(a.start) || 0));

    // Exact matches resolved FIRST, in their own pass, before any fuzzy
    // lookup runs - otherwise a print with no logged entry of its own
    // could fuzzy-match and steal another print's EXACT entry before that
    // other print gets a chance to claim it correctly. See
    // findLoggedEnergyFor's own comment for the live incident this fixes.
    // Resolutions are recorded per-item (not just per-key) so a pass-1
    // claim can't accidentally exclude the very item that made it once
    // pass 2 runs.
    const usedKeys = new Set();
    const resolved = new Map();

    for (const item of sorted)
    {
        const exact = powerPerPrintLog.find(p => p.name === item.name && p.start === item.start && !usedKeys.has(p.key));

        if (exact)
        {
            usedKeys.add(exact.key);
            resolved.set(item, exact);
        }
    }

    for (const item of sorted)
    {
        if (resolved.has(item))
            continue;

        const logged = findLoggedEnergyFor(item, usedKeys);

        if (logged)
            usedKeys.add(logged.key);

        resolved.set(item, logged || null);
    }

    sorted.forEach(item =>
        {
            const logged = resolved.get(item);

            const row = document.createElement("div");
            row.className = "historyItem";

            const meta = document.createElement("div");

            const title = document.createElement("strong");
            title.textContent = item.name;
            meta.appendChild(title);

            const when = document.createElement("small");
            when.textContent = formatDeviceDate(item.start);
            meta.appendChild(when);

            row.appendChild(meta);

            const kwh = document.createElement("span");

            if (logged)
            {
                kwh.textContent = `${logged.kwh.toFixed(3)} kWh`;
            }
            else
            {
                kwh.textContent = "not tracked";
                kwh.style.color = "var(--muted)";
            }

            row.appendChild(kwh);
            list.appendChild(row);
        });
}

document.querySelectorAll("[data-power-period]").forEach(btn =>
{
    btn.addEventListener("click", () =>
    {
        document.querySelectorAll("[data-power-period]").forEach(b => b.classList.toggle("active", b === btn));
        powerHistoryPeriod = btn.dataset.powerPeriod;
        loadPowerHistoryCard();
    });
});

// Restore any history saved by a previous page load - must happen after
// powerChartCanvas/powerChartCtx above are declared, since
// schedulePowerChartDraw()/drawPowerChart() read them.
loadPowerHistory();

// Read by the power-toggle confirm dialog, so turning the plug off while
// a print is actively running gets an extra, more specific warning.
let printerIsRunning = false;

// Why each pause happened (Bambu stg_cur, 6 = filament ran out), keyed like its history row.
// Only a runout pause lets a deduction move on to another roll.
let savingPause = false;

async function notePause(data)
{
    const key = `${data.subtaskName}__${data.currentStart}`;
    const known = (filamentLibrary.pauses || {})[key];
    // A1 + AMS lite reports stg_cur 0 on a runout (seen live), so an active tray that is already empty when the
    // pause is first seen counts too. A tray emptied later in a user pause (stage 16) does not.
    const active = (data.trays || []).find(tr => tr.id === Number(data.trayNow) && tr.id < 254);
    const trayEmpty = known === undefined && Number(data.stageCur) !== 16 && !!active && !active.type;
    const stage = trayEmpty ? 6 : Number(data.stageCur);

    if (data.gcodeState !== "PAUSE" || !data.subtaskName || !data.currentStart || !filamentLibraryLoaded
        || savingPause || known === 6 || (known !== undefined && stage !== 6))
        return;

    savingPause = true;

    try
    {
        await withFreshLibrary(lib =>
        {
            lib.pauses = lib.pauses || {};

            if (lib.pauses[key] === 6)
                return;

            lib.pauses[key] = stage;

            // How far the print was when the roll ran out: that is what the old roll really gave.
            if (stage === 6 && Number(data.mcPercent) > 0)
            {
                lib.runoutPct = lib.runoutPct || {};
                lib.runoutPct[key] = Number(data.mcPercent);
            }
        });
    }
    finally
    {
        savingPause = false;
    }
}

async function updatePrinter(data)
{
    const state = data.gcodeState || "UNKNOWN";
    const bambuOk = data.bambuConnected === true;

    printerIsRunning = bambuOk && state === "RUNNING";

    if (bambuOk)
        notePause(data);

    // currentStart is stable across pause/resume for the SAME print (see
    // print_history.cpp's historyOnPrintStart()) - only changes when a
    // genuinely new print begins, which is exactly the "start fresh"
    // signal the Power tab's Min/Max/Average card needs.
    if (data.currentStart && data.currentStart !== lastPrintStart)
    {
        lastPrintStart = data.currentStart;
        resetPowerStatsForNewPrint();
    }

    setDot("printerWifiDot", data.wifiConnected === true);
    setDot("printerMqttDot", bambuOk);

    setText("printerNameLabel", data.printerName || "Printer");

    // Bambu settles on FINISH/FAILED once a job ends and stays there until
    // the next print starts - clearing that to "IDLE" the instant it
    // happens (the old behavior) meant a completed or failed job was only
    // ever visible if you happened to be watching at the exact moment it
    // ended. Held as the "last active job" - full state label, project
    // name, progress, started/ended/elapsed - for a grace period after
    // currentEnd, then clears itself to idle.
    const HOLD_AFTER_END_MS = 2 * 60 * 1000;
    const isTerminalState = state === "FINISH" || state === "FAILED";
    const endTime = parseDeviceTime(data.currentEnd);
    const nowTime = parseDeviceTime(data.now);
    const msSinceEnd = (isTerminalState && endTime && nowTime) ? (nowTime - endTime) : Infinity;
    const holdingLastJob = isTerminalState && msSinceEnd < HOLD_AFTER_END_MS;
    const isIdle = isTerminalState && !holdingLastJob;

    const displayState = isIdle ? "IDLE" : state;
    setText("printerState", bambuOk ? displayState : "PRINTER UNREACHABLE");
    // The firmware doesn't clear subtask_name on its own (Bambu doesn't
    // send an explicit "cleared" message for it) - once idle there's no
    // "current project" to show, regardless of what the last one was.
    setText("printerProject", displayState === "IDLE" ? "No project" : (trimProjectName(data.subtaskName) || "No project"));

    const hero = byId("printerHero");

    if (hero)
    {
        const mood = !bambuOk ? "offline" : (state === "RUNNING" ? "running" : "idle");
        hero.className = `printerHero panel ${mood}`;
    }

    const stageEl = byId("printerStage");

    if (stageEl)
    {
        const showStage = bambuOk && (state === "RUNNING" || state === "PREPARE");
        stageEl.hidden = !showStage;

        // AMS-driven color changes don't move stg_cur - amsStatus is a
        // separate, undocumented-by-Bambu field confirmed live over two
        // full color-change cycles (see CYD's printer_state.h for the full
        // writeup): idle sits at 0x300, an active swap runs through values
        // with the high byte == 1. Checked first so a swap always overrides
        // whatever stg_cur happens to say, matching CYD's own screen.
        const changingFilament = (Number(data.amsStatus) & 0xFF00) === 0x0100;

        if (showStage)
            stageEl.textContent = changingFilament ? "Changing filament…" : stageText(data.stageCur);
    }

    const trays = data.trays || [];
    const running = bambuOk && state === "RUNNING";

    // Read by renderFilamentLibrary() to lock the slot-assign buttons -
    // changing which filament a slot points to mid-print would misattribute
    // deduction for whatever's printing right now (processFilamentDeductions
    // reads slotAssignments as of whenever it happens to run, not as of
    // when the print started). Setting the variable alone doesn't move
    // pixels - confirmed live: the buttons stayed clickable through an
    // entire print because nothing re-rendered the Filament Library
    // section on this tick, only on the next unrelated edit. Re-render
    // ONLY on the actual idle<->running transition, not every 5s tick
    // regardless (would work, just needlessly rebuild the whole list
    // constantly while nothing about it actually changed).
    if (running !== printCurrentlyRunning)
    {
        printCurrentlyRunning = running;
        renderFilamentLibrary();
    }
    const preparing = bambuOk && (state === "RUNNING" || state === "PREPARE" || holdingLastJob);

    // The device doesn't reset layerNum/totalLayerNum on its own once a
    // print finishes (same "doesn't clear on its own" behavior as
    // subtask_name above) - gating this on total > 0 alone meant the
    // Progress card kept showing the last completed print's numbers
    // indefinitely, even a full day later. Only show it while a print is
    // actually active.
    const layer = Number(data.layerNum) || 0;
    const total = Number(data.totalLayerNum) || 0;

    // Independent flags, not one shared gate - layerNum and totalLayerNum
    // arrive as separate fields and don't always show up together. Bambu
    // Cloud can report a real current layer well before it reports the
    // slicer's total (confirmed live: layerNum=1 with totalLayerNum still
    // 0, eleven minutes into a print) - blanking the layer number too just
    // because the total hadn't arrived yet threw away real, valid data.
    const showLayer = preparing && layer > 0;
    const showTotal = preparing && total > 0;

    setText("printerLayer", showLayer ? String(layer) : "--");
    setText("printerLayerTotal", showTotal ? ` / ${total}` : " / --");

    // mc_percent is Bambu's own progress % (what the printer's LCD shows),
    // not a layer-ratio we derive ourselves - the printer counts prep/
    // heating time toward its percentage, so a layerNum/totalLayerNum
    // ratio that only starts once real printing begins reads noticeably
    // lower than Bambu's own screen for the same moment (confirmed live:
    // 37% shown here vs 72% on the printer's LCD with 1h13m left).
    //
    // Gating this on total > 0 too (like the layer text above, which
    // genuinely needs it) was wrong - mc_percent doesn't depend on
    // totalLayerNum at all, but Bambu Cloud doesn't always report the
    // slicer's total layer count in the first several minutes of a print.
    // Confirmed live: a print 11 minutes in, layer 1, mcPercent=8 - a real,
    // valid percentage - showed "--%" purely because totalLayerNum hadn't
    // arrived yet. Percent only needs an active print, not a known total.
    const showPercent = preparing;
    const pct = showPercent ? Math.round(Number(data.mcPercent) || 0) : 0;
    setText("printerProgressPct", showPercent ? `${pct}%` : "--%");
    setBar("printerProgressBar", pct, 100, "var(--cyan)");

    setText("printerNozzle", `${Number(data.nozzleTemp || 0).toFixed(1)} °C`);
    setText("printerBed", `${Number(data.bedTemp || 0).toFixed(1)} °C`);
    setText("printerFan", bambuOk ? `${Number(data.fanSpeedPct) || 0}%` : "--%");
    setText("printerEsp32Temp", `${Number(data.esp32Temp || 0).toFixed(1)} °C`);

    setText("printerResetReason", data.resetReason || "--");
    setText("printerBootCountTotal", data.bootCountTotal ?? "--");
    renderBootHistory(data.bootHistory, "printerBootHistoryList");

    if (data.displayVersion)
    {
        cydCurrentVersion = String(data.displayVersion);
        updateCydUpdateCard(Boolean(data.displayOtaBusy));
    }

    // MQTT's tray_now is the printer's own live, direct report of which
    // slot is physically engaged right now - that's the only thing that
    // should ever decide "which slot is active." Previously this was
    // overridden by (Task API amsId*4+slotId) whenever any Task API match
    // existed, which broke in two ways: the arithmetic assumes amsId=0
    // and a specific slotId convention that isn't verified, and - more
    // fundamentally - a Studio-desktop-sliced job's Task record can get
    // matched (by title+time, see matchTaskForHistoryItem) even when the
    // job actually printed was submitted a completely different way (e.g.
    // Bambu Handy), pointing the "active" highlight at whatever slot that
    // unrelated Task record happened to reference. The Task API is now
    // only ever used to annotate weight onto whichever slot MQTT already
    // says is active - it can no longer redirect which slot that is.
    const trayNow = data.trayNow;

    // For display only (which color swatch to show next to "Filament
    // used") - sourced from MQTT's own live tray data, not the Task API's
    // color field, for the same reliability reasons as trayNow itself.
    const mqttActiveTray = trays.find(t => t.id === trayNow);

    // The Task API's slotId is confirmed unreliable even for jobs sliced
    // and sent normally from Studio (live-verified: a task's amsDetail
    // claimed slotId 0 while MQTT's tray_now correctly showed 3 was
    // engaged) - only its weight and color/material are trustworthy. For
    // a single-material print there's no ambiguity about which entry
    // applies regardless of what slot it claims, so withholding the
    // weight over a slot mismatch only hides a number that's actually
    // fine. Multi-tray prints still need the slot match to know which
    // entry corresponds to what's active right now.
    // Multi-tray matching tries slot first, then falls back to comparing
    // the detail's color against the LIVE tray's color (fuzzy, same
    // threshold as deductions) - confirmed live during a yellow+white
    // print: the yellow amsDetail entry's slotId was wrong, so "Filament
    // used" went blank whenever yellow was the active color even though
    // a perfectly identifiable yellow entry was sitting right there.
    const amsDetail = (latestPrinterTask && latestPrinterTask.amsDetail) || [];
    const liveHex = mqttActiveTray ? (mqttActiveTray.color || "").slice(0, 6).toUpperCase() : "";
    const matchingDetail = amsDetail.length === 1
        ? amsDetail[0]
        : amsDetail.find(d => (d.amsId * 4) + d.slotId === trayNow)
            || (liveHex ? amsDetail.find(d => colorDistance((d.color || "").slice(0, 6).toUpperCase(), liveHex) <= 80) : null)
            || null;

    // Previously shown whenever currentStart was set, on the theory of
    // "still running, or just finished, so you can see what happened after
    // it's done" - in practice that meant a finished print's Started/
    // Ended/Elapsed lingered here indefinitely (a full day later, in one
    // case), since currentStart only ever changes when a NEW print starts.
    // The finished print's own summary already lives in Print history -
    // this card is specifically about what's happening right now.
    setText("printerStarted", preparing ? formatDeviceDate(data.currentStart) : "--");
    setText("printerEnded", preparing && data.currentEnd ? formatDeviceDate(data.currentEnd) : "--");
    setText("printerElapsed", preparing
        ? printDuration(data.currentStart, data.currentEnd || data.now)
        : "--");

    const remainingMin = Number(data.remainingTime) || 0;
    setText("printerEta", running && remainingMin > 0 ? formatTime(remainingMin * 60) : "--");

    // Confirmed live against a print that was still ~2h from finishing -
    // the Task API's weight/amsDetail is populated from the slicer's own
    // estimate as soon as the job starts, not filled in only on completion.
    // Only trusted here when it matches the slot MQTT says is actually
    // active (see matchingDetail above) - this is the only place that
    // weight surfaces now that the hero's own duplicate "Active filament"
    // readout was removed. Color was missing here entirely before - shown
    // via swatch + name (guessed from hex, same as the filament library's
    // auto-created entries) since on a multi-color print this changes
    // mid-print and needs to be obvious which color the grams belong to.
    const filamentUsedSwatch = byId("filamentUsedSwatch");

    if (preparing && matchingDetail && mqttActiveTray)
    {
        // Same reasoning as renderAmsGrid()'s identical check - Bambu
        // Studio's own AMS color picker only offers generic swatches, so
        // guessColorName() below can land on a wildly wrong name for a
        // custom color (confirmed live: a Beige spool, #F5F5DC, set in both
        // Bambu Studio and this library, showed here as "Yellow" because
        // guessColorName() was matching against whatever generic-ish hex
        // Studio actually reported for the slot, not the real spool color).
        // An explicit slot assignment is the trustworthy source when one
        // exists; the guess is only a fallback for unassigned slots.
        const assignedId = filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[trayNow];
        const assigned = assignedId ? filamentLibrary.filaments.find(f => f.id === assignedId) : null;

        if (filamentUsedSwatch)
            filamentUsedSwatch.style.background = assigned ? trayColorCss(assigned.colorHex || "") : trayColorCss(mqttActiveTray.color);

        const colorName = assigned ? assigned.color : guessColorName((mqttActiveTray.color || "").slice(0, 6));
        setText("printerFilamentUsed", `${matchingDetail.weight.toFixed(2)} g (${colorName} ${matchingDetail.type || "?"})`);
    }
    else
    {
        if (filamentUsedSwatch)
            filamentUsedSwatch.style.background = "#2a3136";

        setText("printerFilamentUsed", "--");
    }

    // Bambu's own tray_now doesn't reset once idle either (same "doesn't
    // clear on its own" behavior as gcodeState/subtaskName) - confirmed
    // live: A2 kept showing as the actively-fed slot long after the
    // printer had gone idle. -1 is not a real slot id, so nothing
    // highlights once genuinely idle; preparing already covers the
    // 2-minute hold period, so the last job's active tray stays visible
    // for that same grace window, then clears with everything else.
    renderAmsGrid(trays, preparing ? trayNow : -1);
    const deviceHistory = data.history || [];
    const recoveredPhantoms = await recoverOrphanedTasks(deviceHistory, { gcodeState: state, subtaskName: data.subtaskName });
    const historyWithRecovered = recoveredPhantoms.length === 0
        ? deviceHistory
        : [...recoveredPhantoms, ...deviceHistory].sort(
            (a, b) => (parseDeviceTime(b.start) || 0) - (parseDeviceTime(a.start) || 0));

    renderPrintHistory(historyWithRecovered);
    renderTodayTotals();
    processFilamentDeductions(historyWithRecovered);
    reconcileDeductionLog();
    syncAmsToLibrary(trays);
}

function setPrinterOffline(message)
{
    setDot("printerWifiDot", false);
    setDot("printerMqttDot", false);

    setText("printerState", "DISCONNECTED");
    setText("printerProject", message || "Monitor not reporting");

    const hero = byId("printerHero");

    if (hero)
        hero.className = "printerHero panel offline";
}

// ===== Bambu Cloud Task API (weight/AMS detail - MQTT can't provide this) =====

let latestPrinterTask = null;
let latestPrinterTasks = [];

async function updatePrinterTask()
{
    try
    {
        const res = await fetch("/api/printer-task");

        if (!res.ok)
            return;

        const data = await res.json();
        latestPrinterTask = data.task || null;
        latestPrinterTasks = data.tasks || [];
    }
    catch (err)
    {
        console.log("printer-task fetch failed", err);
    }
}

// The device's own history (histName/histStart/...) and Bambu Cloud's task
// list are two unrelated records of the same prints, with no shared ID -
// match them by title plus how close their start times are. Task startTime
// is the slice/upload time, which lands within a couple minutes of the
// physical start (confirmed live), so a tight window plus a title match is
// enough to avoid false matches across unrelated prints with the same name.
function matchTaskForHistoryItem(item)
{
    // Exact match when the device reports its own taskId (subtask_id/
    // task_id/project_id from the live MQTT report - confirmed live to be
    // the SAME value as Task API's own "id" field for the same job). Real
    // fix for the recurring "multiple prints share the same generic
    // slicer title" collision the fuzzy title+time-window fallback below
    // has to guess around - not yet populated until the device firmware
    // sends it, so this silently falls through to that fallback for any
    // history entry older than that update.
    if (item.taskId)
    {
        const exact = latestPrinterTasks.find(t => t.id != null && String(t.id) === String(item.taskId));

        if (exact && exact.amsDetail && exact.amsDetail.length > 0)
            return exact;
    }

    const itemStart = parseDeviceTime(item.start);

    if (!itemStart || latestPrinterTasks.length === 0)
        return null;

    let best = null;
    let bestDiff = Infinity;

    for (const task of latestPrinterTasks)
    {
        if (!task.amsDetail || task.amsDetail.length === 0)
            continue;

        // task.startTime is a proper UTC ISO string ("...Z") straight from
        // Bambu Cloud - unlike the device's own local, timezone-less
        // timestamps (see parseDeviceTime), so parse it directly rather
        // than routing it through that local-time parser, which would
        // silently misinterpret it and throw the match off by the local
        // UTC offset (confirmed ~2h against live data).
        if (!task.startTime)
            continue;

        const taskStart = new Date(task.startTime);

        if (isNaN(taskStart.getTime()))
            continue;

        const diff = Math.abs(taskStart - itemStart);
        const titleMatches = task.title && item.name && task.title === item.name;
        const withinWindow = diff < (titleMatches ? 30 * 60 * 1000 : 10 * 60 * 1000);

        if (withinWindow && diff < bestDiff)
        {
            best = task;
            bestDiff = diff;
        }
    }

    return best;
}

// Reverses parseDeviceTime()'s own `new Date(s.replace(" ", "T"))` - that
// treats a device history string as LOCAL time (no zone suffix), so this
// has to format using the same LOCAL getters, not toISOString()/UTC, or a
// round-trip through parseDeviceTime() would land on the wrong moment
// (confirmed live: an earlier draft of this used UTC and drifted by
// exactly this browser's own UTC offset).
function formatAsDeviceLocalTime(isoString)
{
    const d = new Date(isoString);

    if (isNaN(d.getTime()))
        return null;

    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} `
        + `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// See functions/api/gcode-sync.js's own findExistingOverrideKey for the
// server-side mirror of this exact check, and its comment for the live
// incident (two real PETG prints double-deducted the same day) this
// prevents. This client-side copy is needed because recoverOrphanedTasks
// below and gcode-sync.js write historyOverrides through two completely
// separate paths (a browser-side whole-library save vs a server-side
// script POST) - neither can see the other's already-written correction
// without checking the shared data first, and they derive their own
// timestamp for the same print from two different sources (Task API's
// startTime here vs the live snapshot's currentStart there) that don't
// always agree to the second.
function findNearbyHistoryOverrideKey(historyOverrides, printName, startMs, toleranceMs)
{
    for (const key of Object.keys(historyOverrides))
    {
        const sep = key.lastIndexOf("__");

        if (sep === -1 || key.slice(0, sep) !== printName)
            continue;

        const existing = parseDeviceTime(key.slice(sep + 2));

        if (existing && Math.abs(existing.getTime() - startMs) <= toleranceMs)
            return key;
    }

    return null;
}

// Same idea as findNearbyHistoryOverrideKey above, but scanning
// processedPrints instead of historyOverrides - catches the case where the
// EARLIER of two same-print sightings had no override at all (a plain
// task-amsdetail live deduction), so there was never a historyOverrides
// entry for the later check to find. Confirmed live 2026-09-22:
// magio_mg640_compound_gear.stl was recovered+deducted via
// recoverOrphanedTasks() (source=task-api-recovered/override-single) at
// 10:51:51, then the SAME print reappeared in the device's own history 24
// seconds later at 10:52:15 - apparently a CYD reconnect re-uploading its
// rolling buffer - and got deducted AGAIN in full under that second key
// (source=task-amsdetail, no override involved), taking 32.94g off one
// 16.47g print. findNearbyHistoryOverrideKey alone couldn't have caught
// this: the second sighting never writes an override, so it never called
// that check in the first place.
function findNearbyProcessedKey(processedPrints, printName, startMs, toleranceMs)
{
    for (const key of processedPrints)
    {
        const sep = key.lastIndexOf("__");

        if (sep === -1 || key.slice(0, sep) !== printName)
            continue;

        const existing = parseDeviceTime(key.slice(sep + 2));

        if (existing && Math.abs(existing.getTime() - startMs) <= toleranceMs)
            return key;
    }

    return null;
}

// Safety net for a print that finishes, but scrolls off the device's own
// ~20-slot rolling history buffer before ever being processed - normally
// impossible to reach (processFilamentDeductions runs on every 5s tick,
// long before 20 more prints could happen), but confirmed live during the
// 2026-09-05 KV quota outage: FiatEmblem_PART1_base_CANDIDATE_v4.stl
// (20.27g PETG) finished mid-outage, its deduction never got a chance to
// persist, and by the time KV writes worked again it had already aged out
// of device history entirely - unlike washer_ring_v2's corrupted-but-
// still-present entry earlier that same day, there was nothing left
// anywhere to attach a correction to.
//
// Bambu's Task API keeps its own separate last-10 list, independent of
// the device's rolling buffer - this compares that list against the
// CURRENT device history and, for anything present in Task API but
// missing from device history entirely, synthesizes a phantom history
// entry plus a matching historyOverrides correction (reusing the exact
// override + outcome-gate-bypass machinery already proven for
// washer_ring_v2) so it flows through rendering and deduction exactly
// like a real print would have. Task API has no outcome/status field, so
// there's no way to tell a genuine finish from an early cancel here the
// way device history's own outcome does - deliberately restricted to
// tasks that ended over an hour ago (well past any normal processing
// window) to keep this rare, and every recovery is written to the audit
// log with a distinct source so it's always individually reviewable
// after the fact, never silently indistinguishable from a normal
// deduction.
//
// recoveredTaskIds (persisted, like processedPrints) is the durable
// per-taskId guard - without it, an old task that's STILL missing from
// device history (nothing wrong, it just isn't there - not every task
// needs recovering forever) would get re-synthesized and re-saved to KV
// on every single tick, the exact KV-write-storm class of bug just fixed
// above for processedPrints itself.
// No FDM printer extrudes faster than roughly 0.035 g/s (A1 max volumetric
// flow ~28 mm^3/s of PLA); 0.06 leaves a wide margin. A task whose weight
// would need MORE than that over its own start->end span cannot have
// finished in that time - its endTime is Bambu's placeholder for a job that
// is still running (observed 2026-10-06: Cestitka_1, 81.57 g, "ended" 14
// seconds after it started, 72 minutes into a print still in progress;
// Tirador cajon kia v7's second print the same, 13.61 g in 8 s). The
// old code took that placeholder at face value once it was an hour old.
const MAX_PLAUSIBLE_GRAMS_PER_SEC = 0.06;

function durationPlausibleForWeight(weightG, durationSec)
{
    return !(weightG > 0) || durationSec >= weightG / MAX_PLAUSIBLE_GRAMS_PER_SEC;
}

// True when a Task API entry is really a job still in progress, so it must
// not be treated as a finished-but-missing print (no recovery override, no
// deduction, no phantom history row). Two independent signals: the
// physical-impossibility check above (works with no live data at all, e.g.
// while the CYD's Bambu link is down), and - only for the NEWEST task, so a
// finished earlier reprint of the same file isn't skipped - the live
// printer reporting an active job with the same title.
function taskLooksStillRunning(task, live)
{
    const startMs = new Date(task.startTime).getTime();
    const endMs = new Date(task.endTime).getTime();

    if (!isNaN(startMs) && !isNaN(endMs) && !durationPlausibleForWeight(task.weight, (endMs - startMs) / 1000))
        return true;

    if (live && ["RUNNING", "PAUSE", "PREPARE"].includes(live.gcodeState) && live.subtaskName)
    {
        const newest = latestPrinterTasks.reduce((a, b) =>
            (new Date(b.startTime) > new Date(a.startTime) ? b : a), latestPrinterTasks[0]);

        if (newest && newest.id === task.id
            && String(live.subtaskName).trim().toLowerCase() === String(task.title || "").trim().toLowerCase())
            return true;
    }

    return false;
}

async function recoverOrphanedTasks(deviceHistory, live)
{
    if (!filamentLibraryLoaded || latestPrinterTasks.length === 0)
        return [];

    const deviceTaskIds = new Set(deviceHistory.map(it => it.taskId).filter(Boolean).map(String));
    const recovered = filamentLibrary.recoveredTaskIds || (filamentLibrary.recoveredTaskIds = []);
    const cutoffMs = Date.now() - 60 * 60 * 1000;
    const phantoms = [];
    let changed = false;

    for (const task of latestPrinterTasks)
    {
        if (task.id == null || !task.startTime || !task.endTime)
            continue;

        const taskIdStr = String(task.id);

        if (deviceTaskIds.has(taskIdStr))
            continue;   // back in device history (e.g. a later reconnect) - the normal path owns it

        if (taskLooksStillRunning(task, live))
            continue;   // still printing - see taskLooksStillRunning; no override, deduction or phantom row yet

        const startMs = new Date(task.startTime).getTime();
        const endMs = new Date(task.endTime).getTime();

        if (isNaN(startMs) || isNaN(endMs))
            continue;

        const alreadyRecovered = recovered.includes(taskIdStr);

        // The write (override + audit entry) happens at most ONCE per
        // taskId, guarded by recoveredTaskIds - but the phantom below is
        // rebuilt on EVERY call regardless, from Task API's own cache
        // (refreshed every 60s, no extra fetch), not from this branch.
        // Confirmed live this distinction matters: an earlier version only
        // ever produced the phantom on the one tick a task was newly
        // recovered, so the print correctly got deducted but then
        // vanished from the history panel on every later page load, even
        // though nothing was actually wrong with the underlying data.
        if (!alreadyRecovered)
        {
            if (endMs > cutoffMs)
                continue;   // too recent - could still be mid-normal-processing, don't race it

            recovered.push(taskIdStr);
            changed = true;

            const start = formatAsDeviceLocalTime(task.startTime);
            const end = formatAsDeviceLocalTime(task.endTime);
            const details = (task.amsDetail || [])
                .filter(d => d.type && d.color && typeof d.weight === "number")
                .map(d => ({ material: d.type, colorHex: d.color.slice(0, 6).toUpperCase(), weight: d.weight }));

            // Already corrected via the live gcode-sync path (server-side,
            // near-instant) under a very slightly different timestamp -
            // see findNearbyHistoryOverrideKey's own comment. Also check
            // processedPrints directly (not just historyOverrides): a
            // plain task-amsdetail live deduction never writes an
            // override at all, so a print already fully deducted that way
            // would otherwise be invisible to this check and get
            // recovered+deducted a second time here under this task's own
            // (different) timestamp - the same bug class, opposite order
            // from the one findNearbyProcessedKey's own comment documents.
            // Don't create a second override/deduction for the same
            // print; recovered above already guards against rechecking
            // this taskId forever.
            const nearbyKey = findNearbyHistoryOverrideKey(filamentLibrary.historyOverrides, task.title, startMs, 10 * 60 * 1000)
                || findNearbyProcessedKey(filamentLibrary.processedPrints, task.title, startMs, 10 * 60 * 1000);

            if (start && end && details.length > 0 && !nearbyKey)
            {
                const key = `${task.title}__${start}`;
                const durationSeconds = Math.round((endMs - startMs) / 1000);

                filamentLibrary.historyOverrides[key] = details.length === 1
                    ? { material: details[0].material, colorHex: details[0].colorHex, weight: details[0].weight, durationSeconds, source: "task-api-recovered" }
                    : { details, durationSeconds, source: "task-api-recovered" };

                auditSpoolChange({
                    printKey: key,
                    printName: task.title,
                    printStart: start,
                    event: "skip",
                    reason: "recovered from Bambu Task API - this print fell out of the device's own history before it could ever be processed (likely during a KV outage); weight/color sourced from Bambu's cloud and applied as a normal finished print",
                    source: "task-api-recovered",
                });
            }
            // No usable amsDetail: still marked recovered above so this
            // exact task isn't re-checked forever, but no override/audit
            // entry is created for it - nothing this pass could apply.
        }

        const start = formatAsDeviceLocalTime(task.startTime);
        const end = formatAsDeviceLocalTime(task.endTime);

        if (start && end)
        {
            phantoms.push({
                name: task.title,
                start,
                end,
                layers: 0,
                trays: "",
                outcome: "RECOVERED",
                taskId: taskIdStr,
            });
        }
    }

    if (changed)
    {
        await saveFilamentLibrary();
        await flushAuditLog();
    }

    return phantoms;
}

// Single source of truth for "what filament did this history item use" -
// override > device-reported trays > Task API fallback, the exact
// precedence renderPrintHistory's own detail panel already used. Sharing
// it here fixes renderTodayTotals, which used to read only the raw
// device-reported trays and so showed "no filament usage recorded" for
// any print that actually resolves through an override or the Task API
// fallback (confirmed live: "9 print(s) today, no filament usage
// recorded" while those same prints' own history rows displayed fine).
// Returns entries with amount already formatted as a display string
// ("12.34g"), matching what usageChip() and the today-totals join both
// expect.
function resolveItemUsage(item)
{
    const key = `${item.name}__${item.start}`;
    const override = filamentLibrary.historyOverrides[key];

    if (override)
    {
        // Multi-color gcode-verified override (see gcode-sync.js) - each
        // detail already carries its own weight, unlike the single-color
        // shape below where a missing weight falls back to Task API's
        // total (there's no single "total" that makes sense to split
        // across multiple details here, so a detail with no weight is
        // just skipped rather than guessed at).
        if (Array.isArray(override.details))
        {
            return override.details
                .filter(d => typeof d.weight === "number")
                .map(d => ({ color: d.colorHex, type: d.material, amount: `${d.weight.toFixed(2)}g` }));
        }

        if (typeof override.weight === "number")
            return [{ color: override.colorHex, type: override.material, amount: `${override.weight.toFixed(2)}g` }];

        const matched = matchTaskForHistoryItem(item);
        return matched ? [{ color: override.colorHex, type: override.material, amount: `${matched.weight.toFixed(2)}g` }] : [];
    }

    const usage = parseTrayUsage(item.trays);
    if (usage.length > 0)
        return usage;

    const matched = matchTaskForHistoryItem(item);
    if (matched)
    {
        return matched.amsDetail.map(d => ({
            color: resolveLibraryColor(d.color, d.type),
            type: d.type,
            amount: `${d.weight.toFixed(2)}g`,
        }));
    }

    return [];
}

updatePrinterTask();
setInterval(updatePrinterTask, 60000);

// Lifetime print time, same figure as the printer's own Settings > Device
// screen. Comes from /api/printer-hours, which falls back to the last good
// value when Bambu Cloud refuses the live request (stale = true). It only
// changes when a print ends, so every 5 minutes is plenty.
async function updatePrinterHours()
{
    try
    {
        const res = await fetch("/api/printer-hours");

        if (!res.ok)
            return;

        const data = await res.json();

        if (typeof data.minutes !== "number")
            return;

        const h = Math.floor(data.minutes / 60);
        const m = data.minutes % 60;
        setText("printerTotalHours",
            `${data.stale ? "~" : ""}${h.toLocaleString("hr-HR")} h ${String(m).padStart(2, "0")} min${data.stale ? " (last known)" : ""}`);
    }
    catch (err)
    {
        console.log("printer-hours fetch failed", err);
    }
}

updatePrinterHours();
setInterval(updatePrinterHours, 5 * 60 * 1000);

// ===== Filament library (manually curated inventory, KV-backed) =====
// A separate record from "what's loaded right now" (the AMS grid above) -
// this is the user's own stock: material+color entries, each with one or
// more physical spools and a running remaining-weight total. Stored
// server-side (Cloudflare KV via /api/filament-library) rather than on the
// device or in localStorage, so it stays in sync across every browser/
// device viewing the dashboard, and survives independently of any single
// ESP32's NVS.

// deductionLog: per-print record of what was actually subtracted from
// spools ({ printKey: { colorHex: grams } }). This is what makes
// re-processing a print idempotent - when a gcode correction un-marks a
// print as processed (so corrected data gets applied), the re-run
// deducts only the DIFFERENCE vs what this log says was already taken,
// instead of the full amount again. Confirmed live without it: Holder
// (21.07) deducted 6.37g twice - once from the Task API match, then
// again in full when the gcode override landed.
// slotAssignments: which library filament (by id) is physically loaded in
// each AMS slot right now - "0"/"1"/"2"/"3" keys, same slot-index
// convention as tray.id/trayNow elsewhere (single AMS unit, 4 slots).
// Explicit and user-set, not inferred - Bambu Studio's own AMS filament
// picker only offers generic colors/materials, so the printer's own
// reported color for a slot is often just a generic default rather than
// this exact spool's real color. Set here once when you physically load a
// spool, used by processFilamentDeductions() as the FIRST choice for which
// spool to deduct from (falling back to today's color-distance match only
// when a slot has no assignment) and by renderAmsGrid() to show the real
// color name instead of just Bambu's raw swatch.
// migrations: names of one-time data cleanups already applied to this
// library, so a repair that must not run twice (see
// purgeStaleDuplicateDeductions) can record that it's done.
let filamentLibrary = { filaments: [], processedPrints: [], historyOverrides: {}, deductionLog: {}, slotAssignments: {}, migrations: [], recoveredTaskIds: [] };

// Set by updatePrinter() on every printer MQTT tick - see its own comment
// for why slot assignments lock while this is true.
let printCurrentlyRunning = false;
let filamentLibraryLoaded = false;

function uid()
{
    return Math.random().toString(36).slice(2, 10);
}

async function loadFilamentLibrary()
{
    try
    {
        const res = await fetch("/api/filament-library");

        if (res.ok)
        {
            const data = await res.json();

            // De-dupe on every load - a since-fixed bug in
            // processFilamentDeductions() re-pushed the same key onto this
            // array on every 5s MQTT tick for as long as an override
            // existed for it, confirmed live at 70+ copies of one key in a
            // few hours. Cheap and safe to run unconditionally (a plain
            // array of strings), and self-heals every existing library the
            // next time anything triggers a save.
            const processedPrints = [...new Set(data.processedPrints || [])];

            filamentLibrary = {
                filaments: data.filaments || [],
                processedPrints,
                historyOverrides: data.historyOverrides || {},
                deductionLog: data.deductionLog || {},
                slotAssignments: data.slotAssignments || {},
                migrations: data.migrations || [],
                recoveredTaskIds: data.recoveredTaskIds || [],
                pauses: data.pauses || {},
                runoutPct: data.runoutPct || {},
            };
        }
    }
    catch (err)
    {
        console.log("filament-library fetch failed", err);
    }
    finally
    {
        filamentLibraryLoaded = true;
        renderFilamentLibrary();
        renderTodayTotals();
    }
}

// Returns whether the save actually reached the server - callers that
// represent an interactive edit (see withFreshLibrary) need to know this
// to avoid the exact bug confirmed live 2026-09-19: a slot-assignment
// change rendered instantly (the mutator + renderFilamentLibrary() below
// run before this ever awaits anything) and LOOKED like it saved, but a
// failed POST here was only ever logged to the console - invisible
// without devtools open - so the library silently reverted to its old
// (wrong) slot assignment the next time anything reloaded it, with
// nothing telling the user their fix hadn't actually taken. The
// background auto-deduction path (processFilamentDeductions) also calls
// this directly, every 5s tick - it deliberately does NOT alert on
// failure (that's this function's caller's job, not this function's),
// so a transient network hiccup there doesn't pop a dialog on its own.
async function saveFilamentLibrary()
{
    try
    {
        const res = await fetch("/api/filament-library", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(filamentLibrary),
        });

        if (!res.ok)
        {
            console.log("filament-library save failed", res.status);
            return false;
        }

        return true;
    }
    catch (err)
    {
        console.log("filament-library save failed", err);
        return false;
    }
}

// Forensic trail for every automatic spool change - see
// /api/deduction-audit for why this exists and why it's deliberately not
// surfaced anywhere in the UI. Entries are collected during a pass and
// flushed in ONE request at the end rather than posted individually, so a
// multi-color print costs a single write instead of one per color.
const pendingAuditEntries = [];

function auditSpoolChange(entry)
{
    pendingAuditEntries.push({ ts: new Date().toISOString(), ...entry });
}

async function flushAuditLog()
{
    if (pendingAuditEntries.length === 0)
        return;

    const entries = pendingAuditEntries.splice(0, pendingAuditEntries.length);

    try
    {
        await fetch("/api/deduction-audit", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ entries }),
        });
    }
    catch (err)
    {
        // An audit-write failure must never abort or roll back the real
        // deduction that just happened - the spool ledger is the record
        // that matters, this is only the explanation of it.
        console.log("deduction-audit write failed", err);
    }
}

// Which filament entries have their spool-history panel open - persisted
// outside renderFilamentLibrary so it survives the periodic re-render
// (same reasoning as expandedHistoryKeys/historyShowAll above).
const expandedSpoolHistory = new Set();

function toggleSpoolHistory(filamentId)
{
    if (expandedSpoolHistory.has(filamentId))
        expandedSpoolHistory.delete(filamentId);
    else
        expandedSpoolHistory.add(filamentId);

    renderFilamentLibrary();
}

// Every spool has always recorded createdAt (see onNewLibrarySpool); this
// is just the first place it's ever surfaced back to the user - to answer
// "how long did this spool actually last" and "which color/material am I
// burning through fastest". toLocaleDateString() uses the browser's own
// timezone, no manual offset needed.
function buildSpoolHistoryPanel(f)
{
    const panel = document.createElement("div");
    panel.className = "spoolHistoryPanel";

    const spools = (f.spools || []).slice().sort((a, b) =>
        new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    if (spools.length === 0)
    {
        const empty = document.createElement("p");
        empty.textContent = "No spools recorded yet.";
        panel.appendChild(empty);
        return panel;
    }

    spools.forEach(spool =>
    {
        const row = document.createElement("div");
        row.className = "spoolHistoryRow";

        const added = spool.createdAt ? new Date(spool.createdAt) : null;
        // A spool's life ends when it ran out (emptiedAt), not when the
        // empty reel was later removed from the list - removedAt is only
        // the fallback for spools emptied before emptiedAt was tracked.
        const emptied = spool.emptiedAt ? new Date(spool.emptiedAt) : null;
        const removed = emptied || (spool.removedAt ? new Date(spool.removedAt) : null);
        const endLabel = emptied ? "empty" : "removed";

        const addedText = added ? added.toLocaleDateString() : "unknown date";
        const line = document.createElement("span");

        if (removed && added)
        {
            const days = Math.max(0, Math.round((removed - added) / 86400000));
            line.textContent = `${spool.total}g - added ${addedText}, ${endLabel} ${removed.toLocaleDateString()} (lasted ${days} day${days === 1 ? "" : "s"})`;
        }
        else if (added)
        {
            const daysSoFar = Math.max(0, Math.round((Date.now() - added.getTime()) / 86400000));
            line.textContent = `${spool.total}g - added ${addedText} (in use ${daysSoFar} day${daysSoFar === 1 ? "" : "s"} so far)`;
        }
        else
        {
            line.textContent = `${spool.total}g - added date unknown (from before this was tracked)`;
        }

        row.appendChild(line);
        panel.appendChild(row);
    });

    return panel;
}

// ===== Filament tab: filters / stats / spool cards =====
//
// View state only - never persisted, never sent anywhere. Every filter and
// the search box operate purely on the already-in-memory
// filamentLibrary.filaments; there is no new data source and no backend
// change. The library itself, its CRUD handlers (onEditFilament,
// onNewLibrarySpool, toggleSpoolHistory, onRemoveFilament,
// onToggleSlotAssignment, onEditSpoolRemaining, onRemoveSpool) and the KV
// load/save path are all unchanged - this is presentation only.
const filamentFilterState = {
    search: "",
    materials: new Set(),
    brands: new Set(),
    colors: new Set(),
    diameters: new Set(),
    status: "all",   // all | loaded | low | unavailable
};

// Which collapsible filter groups are currently folded shut.
const filamentFilterCollapsed = new Set();

// Sort state - view only, applied AFTER the filters (filter -> sort ->
// display), never mutates filamentLibrary.filaments. `keys` is an ordered
// subset of ["brand","color","weight"] (multi-key: first is primary, the
// rest break ties); empty = the library's own natural order.
const filamentSortState = {
    keys: [],
    dir: "asc",   // asc | desc
};

// Persist the Filament tab's filters + sort to THIS browser's
// localStorage - same pattern as ACTIVE_TAB_STORAGE_KEY / power history
// below, deliberately not Cloudflare KV (this is pure view state, and
// every KV write is quota-limited - see the KV-storm incidents this
// dashboard has already had). Survives closing the tab, reopening the
// dashboard and a full page reload; it's per-browser, not shared.
const FILAMENT_VIEW_STORAGE_KEY = "filamentViewStateV1";
const FILAMENT_SORT_KEYS = ["brand", "color", "weight"];

function saveFilamentViewState()
{
    try
    {
        localStorage.setItem(FILAMENT_VIEW_STORAGE_KEY, JSON.stringify({
            filters: {
                search: filamentFilterState.search,
                materials: [...filamentFilterState.materials],
                brands: [...filamentFilterState.brands],
                colors: [...filamentFilterState.colors],
                diameters: [...filamentFilterState.diameters],
                status: filamentFilterState.status,
            },
            sort: {
                keys: filamentSortState.keys,
                dir: filamentSortState.dir,
            },
        }));
    }
    catch (err)
    {
        // Storage disabled (private browsing) / quota exceeded - the
        // filters just won't survive a reload this time, not worth
        // surfacing for a view-only preference.
    }
}

// Mutates the two state objects in place (both are `const`, captured by
// reference everywhere else in this file) rather than reassigning them -
// called once, before anything reads filamentFilterState/filamentSortState
// for the first render or builds the static sort-menu controls from them.
function loadFilamentViewState()
{
    let saved;

    try
    {
        saved = JSON.parse(localStorage.getItem(FILAMENT_VIEW_STORAGE_KEY));
    }
    catch (err)
    {
        return;
    }

    if (!saved)
        return;

    const f = saved.filters;

    if (f)
    {
        filamentFilterState.search = typeof f.search === "string" ? f.search : "";
        filamentFilterState.materials = new Set(Array.isArray(f.materials) ? f.materials : []);
        filamentFilterState.brands = new Set(Array.isArray(f.brands) ? f.brands : []);
        filamentFilterState.colors = new Set(Array.isArray(f.colors) ? f.colors : []);
        filamentFilterState.diameters = new Set(Array.isArray(f.diameters) ? f.diameters : []);
        filamentFilterState.status = ["all", "loaded", "low", "stock", "unavailable"].includes(f.status) ? f.status : "all";
    }

    const s = saved.sort;

    if (s)
    {
        filamentSortState.keys = Array.isArray(s.keys) ? s.keys.filter(k => FILAMENT_SORT_KEYS.includes(k)) : [];
        filamentSortState.dir = s.dir === "desc" ? "desc" : "asc";
    }
}

loadFilamentViewState();

function filamentSortComparator(a, b)
{
    const mul = filamentSortState.dir === "desc" ? -1 : 1;

    for (const key of filamentSortState.keys)
    {
        let d = 0;

        if (key === "brand")
            d = String(a.brand || "").localeCompare(String(b.brand || ""), undefined, { sensitivity: "base" });
        else if (key === "color")
            d = String(a.color || "").localeCompare(String(b.color || ""), undefined, { sensitivity: "base" });
        else if (key === "weight")
            d = filamentRemainingGrams(a) - filamentRemainingGrams(b);

        if (d !== 0)
            return d * mul;
    }

    return 0;
}

// One shared 3-dot menu element, re-targeted per card.
let filamentCardMenuEl = null;
let filamentCardMenuFor = null;

function filamentActiveSpools(f)
{
    return (f.spools || []).filter(s => !s.removedAt);
}

// No diameter has ever been stored (the Add-filament form doesn't collect
// one) - every spool this room runs is 1.75 mm. A helper so a real value
// can be introduced later without touching call sites.
function filamentDiameterOf(f)
{
    return (f && f.diameter) ? String(f.diameter) : "1.75";
}

// #rrggbb -> {h:0-360, s:0-100, l:0-100}. Only used to derive the general
// colour-family filter below from the ONE colour value already stored
// (f.colorHex) - no second colour field, no manual per-filament tagging.
function hexToHsl(hex)
{
    let h = String(hex || "").replace("#", "").slice(0, 6);

    if (h.length !== 6 || /[^0-9a-fA-F]/.test(h))
        h = "888888";

    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;

    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;

    let hue = 0, sat = 0;

    if (d !== 0)
    {
        sat = d / (1 - Math.abs(2 * l - 1));

        if (max === r) hue = ((g - b) / d) % 6;
        else if (max === g) hue = (b - r) / d + 2;
        else hue = (r - g) / d + 4;

        hue *= 60;
        if (hue < 0) hue += 360;
    }

    return { h: hue, s: sat * 100, l: l * 100 };
}

// General colour family for the Filters panel - "check blue and see every
// blue" rather than matching the exact marketing name (Sapphire Blue,
// Basic Light Blue, ...). Achromatic hexes (low saturation) bucket by
// lightness into Black/Gray/Silver/White; everything else buckets by hue
// around the colour wheel. Confirmed against this library's real colours
// (2026-09-12): Sapphire Blue/Basic Light Blue -> Blue, Basic Silver
// (C0C0C0) -> Silver, Fossil Gray (BBBBBB, 73% lightness) -> Silver too
// (a light neutral grey reads as "silver" without a metallic flag to go
// on), Fuchsia Pink -> Pink, Basic Purple -> Purple, Charcoal/Basic Black
// -> Black, Original Red / Red -> Red, Basic Green -> Green, Basic Yellow
// -> Yellow, Basic Beige -> Beige (was Yellow before Beige/Brown/Gold/Cyan
// existed - see the carve-outs below). "Transparent" is name-detected first (same
// regex used for the spool's translucent rendering), since clear stock
// has no real hue to bucket by.
function filamentColorFamily(f)
{
    if (/transparent|clear|natural|translu/i.test(f.color || ""))
        return "Transparent";

    const { h, s, l } = hexToHsl(f.colorHex || "");

    if (s < 12)
    {
        if (l < 15) return "Black";
        if (l < 60) return "Gray";
        if (l < 88) return "Silver";
        return "White";
    }

    // The warm families below can't be told apart by hue alone - a dark
    // orange IS brown, a pale yellow IS beige, a muted yellow-orange IS
    // gold - so each is carved out by saturation/lightness BEFORE the
    // plain hue wheel runs. Order matters (Gold, then Beige, then Brown).
    // Reported 2026-10-06: a Champagne Gold #9C6C14 (hue 38.8) was filed
    // under Orange and looked like it hadn't been added at all; the same
    // hue-only rules also put Basic Beige under Yellow, any brown under
    // Orange, and a classic gold #D4AF37 under Yellow.
    //   Gold   hue 35-55, muted-to-moderate saturation, mid lightness
    //          (vivid pure ambers/oranges, sat > 90, stay Orange)
    //   Beige  pale/cream/tan: warm hue, light - either very light, or
    //          light and not strongly saturated (a vivid yellow stays Yellow)
    //   Brown  dark-to-mid orange/red-orange, not vivid (FF6A13 stays Orange)
    if (h >= 35 && h < 55 && s >= 40 && s <= 90 && l >= 28 && l <= 70) return "Gold";
    if (h >= 20 && h < 65 && (l >= 80 || (l >= 55 && s <= 60))) return "Beige";
    if (h >= 5 && h < 45 && s <= 85 && l < 46) return "Brown";

    if (h < 15 || h >= 345) return "Red";
    if (h < 45) return "Orange";
    if (h < 70) return "Yellow";
    if (h < 170) return "Green";
    if (h < 200) return "Cyan";
    if (h < 255) return "Blue";
    if (h < 290) return "Purple";
    return "Pink";
}

// Reference swatch per family for the filter row's colour dot - NOT the
// filament's own hex (that's a bucket of many different exact shades).
const COLOR_FAMILY_SWATCH = {
    Black: "#1a1a1a", White: "#f4f4f0", Gray: "#8a8d90", Silver: "#c9cdd0",
    Red: "#d9463f", Orange: "#e0873c", Brown: "#7a4a2a", Gold: "#c9a227", Beige: "#e6d8b8",
    Yellow: "#e6cf46", Green: "#4caf6b", Cyan: "#2fb5b8",
    Blue: "#3d78d8", Purple: "#8a5cc9", Pink: "#d968a8", Transparent: "#dfe4e7",
};

// Status mirrors the long-standing low-filament warning EXACTLY: fixed
// grams against the LOWEST active spool (not a percentage, not a sum) -
// same thresholds as CYD's own Filament Library screen and the old card's
// inline check. Only the presentation changed.
function filamentStatus(f)
{
    const active = filamentActiveSpools(f);

    if (active.length === 0)
        return "unavailable";

    const lowest = Math.min(...active.map(s => s.remaining));

    if (lowest <= 150)
        return "critical";

    if (lowest <= 200)
        return "low";

    return "ok";
}

function filamentIsLoaded(f)
{
    const a = filamentLibrary.slotAssignments || {};
    return Object.keys(a).some(slot => a[slot] === f.id);
}

// Sealed, unopened spare (In stock). The flag is set in the Add/Edit modal
// and cleared the moment the filament is assigned to an AMS slot (see
// onToggleSlotAssignment); the loaded check here is belt and braces so a
// loaded filament can never count as stock even if the flag lingers.
function filamentIsStock(f)
{
    return !!f.stock && !filamentIsLoaded(f) && filamentActiveSpools(f).length > 0;
}

function filamentRemainingGrams(f)
{
    return filamentActiveSpools(f).reduce((sum, s) => sum + Math.max(0, s.remaining), 0);
}

function filamentTotalGrams(f)
{
    return filamentActiveSpools(f).reduce((sum, s) => sum + Math.max(0, s.total || 0), 0);
}

function filamentPercent(f)
{
    const total = filamentTotalGrams(f);

    if (total <= 0)
        return 0;

    return Math.max(0, Math.min(100, Math.round((filamentRemainingGrams(f) / total) * 100)));
}

// THE single source of truth for every percentage-driven status colour:
// the % ring + its number (library cards), the % bar + its number (AMS
// Lite), the card warning border, and (via filamentIsLow) the LOW
// classification. Driven only by the displayed percentage.
//   < 15  red    15-24  orange    25-34  yellow    >= 35  green
function filamentPercentBand(pct)
{
    if (pct < 15) return "red";
    if (pct < 25) return "orange";
    if (pct < 35) return "yellow";
    return "green";
}

function filamentBandVar(band)
{
    return band === "red" ? "var(--red)"
        : band === "orange" ? "var(--orange)"
            : band === "yellow" ? "var(--yellow)"
                : "var(--green)";
}

// LOW = anything below the green threshold, i.e. remaining percentage
// < 35 (every yellow / orange / red band). Single source of truth for the
// Low count, the Low chip, the Low filter and the card's "!" marker. A
// filament with no active spool is "unavailable", not "low". This is a
// pure calculation - no stored low flag.
function filamentIsLow(f)
{
    return filamentActiveSpools(f).length > 0 && filamentPercent(f) < 35;
}

// Card title: base material plus the marketing variant, without repeating the
// material when the variant already contains it (variant "PETG HS" on a PETG
// entry used to read "PETG PETG HS", "Silk PLA+" on PLA "PLA Silk PLA+").
function filamentDisplayName(f)
{
    const material = String(f.material || "").trim();
    const variant = String(f.variant || "").trim();

    if (!variant)
        return material || "Filament";

    if (!material || variant.toUpperCase().includes(material.toUpperCase()))
        return variant;

    return material + " " + variant;
}

// Material filter key: PLA+ is its own entry (stored as material "PLA" with
// variant "PLA+"), everything else filters by its base material.
function filamentMaterialFilterKey(f)
{
    if (String(f.variant || "").trim().toUpperCase().startsWith("PLA+"))
        return "PLA+";

    return f.material || "Other";
}

function filamentMatchesFilters(f)
{
    const s = filamentFilterState;

    if (s.search)
    {
        const hay = `${f.brand || ""} ${f.material || ""} ${f.variant || ""} ${f.color || ""} ${f.note || ""}`.toLowerCase();

        if (!hay.includes(s.search))
            return false;
    }

    if (s.materials.size && !s.materials.has(filamentMaterialFilterKey(f)))
        return false;

    if (s.brands.size && !s.brands.has(f.brand || "Other"))
        return false;

    if (s.colors.size && !s.colors.has(filamentColorFamily(f)))
        return false;

    if (s.diameters.size && !s.diameters.has(filamentDiameterOf(f)))
        return false;

    if (s.status !== "all")
    {
        if (s.status === "loaded" && !filamentIsLoaded(f))
            return false;

        if (s.status === "low" && !filamentIsLow(f))
            return false;

        if (s.status === "stock" && !filamentIsStock(f))
            return false;

        if (s.status === "unavailable" && filamentStatus(f) !== "unavailable")
            return false;
    }

    return true;
}

// Left column - collapsible Material / Brand / Diameter / Status sections,
// every option and count derived live from filamentLibrary.filaments.
function renderFilamentFilters()
{
    const wrap = byId("filamentFilterGroups");

    if (!wrap)
        return;

    const fils = filamentLibrary.filaments || [];

    const countBy = (keyFn) =>
    {
        const m = new Map();
        fils.forEach(f => { const k = keyFn(f); m.set(k, (m.get(k) || 0) + 1); });
        return m;
    };

    const materialCounts = countBy(filamentMaterialFilterKey);
    const brandCounts = countBy(f => f.brand || "Other");

    // A few entries are always listed (count 0 until a spool of them
    // exists) so e.g. ELEGOO or TPU can be spotted/ticked in the filter
    // before the first spool is added; anything else only shows up once the
    // library actually has it.
    ["ELEGOO"].forEach(b => { if (!brandCounts.has(b)) brandCounts.set(b, 0); });
    ["PETG", "PLA", "PLA+", "TPU"].forEach(m => { if (!materialCounts.has(m)) materialCounts.set(m, 0); });
    const colorCounts = countBy(filamentColorFamily);

    // Transparent is always offered in the Color filter, even before the
    // first transparent spool exists (it is detected by name, not by hex).
    if (!colorCounts.has("Transparent"))
        colorCounts.set("Transparent", 0);
    const diameterCounts = countBy(filamentDiameterOf);

    const statusCounts = { loaded: 0, low: 0, stock: 0, unavailable: 0 };

    fils.forEach(f =>
    {
        if (filamentIsLoaded(f)) statusCounts.loaded++;
        if (filamentIsLow(f)) statusCounts.low++;
        if (filamentIsStock(f)) statusCounts.stock++;
        if (filamentStatus(f) === "unavailable") statusCounts.unavailable++;
    });

    wrap.innerHTML = "";

    const makeOpt = (checked, onToggle, label, count, dotClass, dotColorHex) =>
    {
        const row = document.createElement("label");
        row.className = "filterOpt";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = checked;
        cb.addEventListener("change", () => onToggle(cb.checked));
        row.appendChild(cb);

        if (dotClass)
        {
            const dot = document.createElement("span");
            dot.className = "filterStatusDot " + dotClass;
            row.appendChild(dot);
        }
        else if (dotColorHex)
        {
            // Colour family swatch - the bucket's reference shade, not any
            // one filament's exact hex (a bucket holds many shades).
            const dot = document.createElement("span");
            dot.className = "filterColorDot";
            dot.style.background = dotColorHex;
            row.appendChild(dot);
        }

        const name = document.createElement("span");
        name.className = "filterOptName";
        name.textContent = label;
        row.appendChild(name);

        const c = document.createElement("span");
        c.className = "filterOptCount";
        c.textContent = count;
        row.appendChild(c);

        return row;
    };

    const makeGroup = (id, title, rows) =>
    {
        const group = document.createElement("div");
        group.className = "filterGroup" + (filamentFilterCollapsed.has(id) ? " collapsed" : "");

        const head = document.createElement("button");
        head.type = "button";
        head.className = "filterGroupHead";
        head.innerHTML = `<span>${title}</span><span class="filterCaret">&#9660;</span>`;
        head.addEventListener("click", () =>
        {
            if (filamentFilterCollapsed.has(id)) filamentFilterCollapsed.delete(id);
            else filamentFilterCollapsed.add(id);
            renderFilamentFilters();
        });

        const body = document.createElement("div");
        body.className = "filterGroupBody";
        rows.forEach(r => body.appendChild(r));

        group.appendChild(head);
        group.appendChild(body);
        wrap.appendChild(group);
    };

    const setToggle = (set) => (val) => (on) =>
    {
        if (on) set.add(val); else set.delete(val);
        saveFilamentViewState();
        renderFilamentLibrary();
    };

    const toggleMaterial = setToggle(filamentFilterState.materials);
    const toggleBrand = setToggle(filamentFilterState.brands);
    const toggleColor = setToggle(filamentFilterState.colors);
    const toggleDiameter = setToggle(filamentFilterState.diameters);

    const sortedKeys = (map) => [...map.keys()].sort((a, b) => String(a).localeCompare(String(b)));

    makeGroup("material", "Material", sortedKeys(materialCounts).map(k =>
        makeOpt(filamentFilterState.materials.has(k), toggleMaterial(k), k, materialCounts.get(k))));

    makeGroup("brand", "Brand", sortedKeys(brandCounts).map(k =>
        makeOpt(filamentFilterState.brands.has(k), toggleBrand(k), k, brandCounts.get(k))));

    // General colour family (Black/Blue/Gray/...) so checking "Blue" here
    // matches every shade of blue in the library, not one exact marketing
    // name - see filamentColorFamily's own comment for how the bucket is
    // derived straight from each filament's existing colorHex.
    makeGroup("color", "Color", sortedKeys(colorCounts).map(k =>
        makeOpt(filamentFilterState.colors.has(k), toggleColor(k), k, colorCounts.get(k),
            null, COLOR_FAMILY_SWATCH[k] || "#8a8d90")));

    makeGroup("diameter", "Diameter", sortedKeys(diameterCounts).map(k =>
        makeOpt(filamentFilterState.diameters.has(k), toggleDiameter(k), `${k} mm`, diameterCounts.get(k))));

    // Status is single-select (matches the chip row above the grid) -
    // ticking one option clears the rest and returns "all" if unticked.
    // "Unavailable" is intentionally omitted as a visible category.
    const statusRows = [
        ["loaded", "Loaded", statusCounts.loaded],
        ["low", "Low", statusCounts.low],
        ["stock", "Stock", statusCounts.stock],
    ].map(([val, label, count]) =>
        makeOpt(filamentFilterState.status === val, (on) =>
        {
            filamentFilterState.status = on ? val : "all";
            saveFilamentViewState();
            renderFilamentLibrary();
        }, label, count, val));

    makeGroup("status", "Status", statusRows);
}

// Center column header - Total / Available / Loaded / Low / Unavailable
// tiles plus the All / Loaded / Low / Unavailable quick-filter chips.
function renderFilamentStats()
{
    const statsWrap = byId("filamentStats");
    const chipsWrap = byId("filamentStatusChips");
    const fils = filamentLibrary.filaments || [];

    const totalCount = fils.length;
    const availableG = fils.reduce((sum, f) => sum + filamentRemainingGrams(f), 0);

    let loaded = 0, low = 0, unavailable = 0, stock = 0, inUse = 0;

    fils.forEach(f =>
    {
        if (filamentIsLoaded(f)) loaded++;
        if (filamentIsLow(f)) low++;
        if (filamentStatus(f) === "unavailable") unavailable++;
        else if (filamentIsStock(f)) stock++;
        else inUse++;   // opened and still has filament on a spool
    });

    if (statsWrap)
    {
        const stat = (dot, label, value) =>
            `<div class="filamentStat"><span class="filamentStatLabel"><span class="filamentStatDot ${dot}"></span>${label}</span><span class="filamentStatValue">${value}</span></div>`;

        // "Unavailable" is deliberately not surfaced here (or in the chips /
        // status filter) - it's still computed above and honoured if the
        // filter state ever holds it, just not offered as a visible category.
        statsWrap.innerHTML =
            stat("total", "Total", totalCount) +
            stat("inuse", "In use", inUse) +
            stat("stock", "In stock", stock) +
            stat("available", "Available", (availableG / 1000).toFixed(2) + " kg") +
            stat("loaded", "Loaded", loaded) +
            stat("low", "Low", low);
    }

    if (chipsWrap)
    {
        chipsWrap.innerHTML = "";

        [
            ["all", "All", totalCount, null],
            ["loaded", "Loaded", loaded, "loaded"],
            ["low", "Low", low, "low"],
            ["stock", "Stock", stock, "stock"],
        ].forEach(([val, label, count, dot]) =>
        {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "filamentChip" + (filamentFilterState.status === val ? " active" : "");
            b.innerHTML = (dot ? `<span class="filamentChipDot ${dot}"></span>` : "") + `${label} ${count}`;
            b.addEventListener("click", () =>
            {
                filamentFilterState.status = val;
                saveFilamentViewState();
                renderFilamentLibrary();
            });
            chipsWrap.appendChild(b);
        });
    }
}

function closeFilamentCardMenu()
{
    if (filamentCardMenuEl)
        filamentCardMenuEl.hidden = true;

    filamentCardMenuFor = null;
}

// The card's 3-dot menu: Edit / New spool / History / Remove, each calling
// the SAME existing handler the old inline buttons did. One element reused
// for every card; dismissed on outside click / Escape / scroll / resize.
function openFilamentCardMenu(filamentId, anchorEl)
{
    if (!filamentCardMenuEl)
    {
        filamentCardMenuEl = document.createElement("div");
        filamentCardMenuEl.className = "filamentMenu";
        filamentCardMenuEl.hidden = true;
        document.body.appendChild(filamentCardMenuEl);

        document.addEventListener("click", (e) =>
        {
            if (filamentCardMenuEl.hidden) return;
            if (filamentCardMenuEl.contains(e.target)) return;
            if (e.target.closest && e.target.closest(".filamentMenuBtn")) return;
            closeFilamentCardMenu();
        });
        document.addEventListener("keydown", (e) =>
        {
            if (e.key === "Escape") closeFilamentCardMenu();
        });
        window.addEventListener("scroll", closeFilamentCardMenu, true);
        window.addEventListener("resize", closeFilamentCardMenu);
    }

    if (!filamentCardMenuEl.hidden && filamentCardMenuFor === filamentId)
    {
        closeFilamentCardMenu();
        return;
    }

    filamentCardMenuFor = filamentId;
    filamentCardMenuEl.innerHTML = "";

    [
        { icon: "&#9998;", label: "Edit", fn: () => onEditFilament(filamentId) },
        { icon: "&#43;", label: "New spool", fn: () => onNewLibrarySpool(filamentId) },
        { icon: "&#9203;", label: "History", fn: () => toggleSpoolHistory(filamentId) },
        { sep: true },
        { icon: "&#128465;", label: "Remove", danger: true, fn: () => onRemoveFilament(filamentId) },
    ].forEach(it =>
    {
        if (it.sep)
        {
            const s = document.createElement("div");
            s.className = "filamentMenuSep";
            filamentCardMenuEl.appendChild(s);
            return;
        }

        const b = document.createElement("button");
        b.type = "button";
        b.className = "filamentMenuItem" + (it.danger ? " danger" : "");
        b.innerHTML = `<span class="filamentMenuIcon">${it.icon}</span><span>${it.label}</span>`;
        b.addEventListener("click", () =>
        {
            closeFilamentCardMenu();
            it.fn();
        });
        filamentCardMenuEl.appendChild(b);
    });

    filamentCardMenuEl.hidden = false;

    const r = anchorEl.getBoundingClientRect();
    const menuW = filamentCardMenuEl.offsetWidth || 168;
    const menuH = filamentCardMenuEl.offsetHeight || 190;

    let left = r.right - menuW;
    if (left < 8) left = 8;

    let top = r.bottom + 4;
    if (top + menuH > window.innerHeight - 8)
        top = Math.max(8, r.top - menuH - 4);

    filamentCardMenuEl.style.left = left + "px";
    filamentCardMenuEl.style.top = top + "px";
}

const FILAMENT_SLOTS = [
    { id: 0, label: "A1" },
    { id: 1, label: "A2" },
    { id: 2, label: "A3" },
    { id: 3, label: "A4" },
    { id: 254, label: "EXT" },
];

function renderFilamentLibrary()
{
    renderFilamentFilters();
    renderFilamentStats();

    const list = byId("filamentList");

    if (!list)
        return;

    list.innerHTML = "";

    const all = filamentLibrary.filaments || [];

    if (all.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No filaments added yet.";
        list.appendChild(empty);
        return;
    }

    // filter -> sort -> display. `.filter` already made a fresh array, so
    // sorting it in place never touches filamentLibrary.filaments' own
    // order (Reset sort just clears the keys and the natural order is back).
    const shown = all.filter(filamentMatchesFilters);

    if (filamentSortState.keys.length > 0)
        shown.sort(filamentSortComparator);

    if (shown.length === 0)
    {
        const empty = document.createElement("div");
        empty.className = "historyItem";
        empty.textContent = "No filaments match the current filters.";
        list.appendChild(empty);
        return;
    }

    shown.forEach(f =>
    {
        const status = filamentStatus(f);          // ok | low | critical | unavailable
        const pct = filamentPercent(f);
        const remainingG = filamentRemainingGrams(f);

        // One source of truth: the percentage band drives the ring colour,
        // the % number colour, the "!" marker and the card's warning
        // border. "unavailable" (no active spool) has no meaningful % and
        // gets no warning border.
        const band = status === "unavailable" ? null : filamentPercentBand(pct);

        const card = document.createElement("div");
        card.className = "filamentCard"
            + (band && band !== "green" ? " band-" + band : "")
            + (status === "unavailable" ? " isUnavailable" : "");

        // --- top: spool render + brand/name/color + 3-dot ---
        const top = document.createElement("div");
        top.className = "filamentCardTop";

        const spool = document.createElement("span");
        spool.className = "filamentSpool";
        spool.innerHTML = filamentSpoolSvg(f.colorHex || "", f.color || "");

        const meta = document.createElement("div");
        meta.className = "filamentCardMeta";

        const brand = document.createElement("span");
        brand.className = "filamentCardBrand";
        brand.textContent = f.brand || "Filament";

        const name = document.createElement("strong");
        name.className = "filamentCardName";
        name.textContent = filamentDisplayName(f);

        // "!" low-stock marker - shown for anything below the green
        // threshold (filamentIsLow), coloured red in the critical band.
        if (filamentIsLow(f))
        {
            const mark = document.createElement("span");
            mark.className = band === "red" ? "lowFilamentMark critical" : "lowFilamentMark";
            mark.textContent = "!";
            name.appendChild(mark);
        }

        const colorName = document.createElement("span");
        colorName.className = "filamentCardColor";
        colorName.textContent = f.color || "—";

        meta.appendChild(brand);
        meta.appendChild(name);
        meta.appendChild(colorName);

        const menuBtn = document.createElement("button");
        menuBtn.type = "button";
        menuBtn.className = "filamentMenuBtn";
        menuBtn.setAttribute("aria-label", "Filament actions");
        menuBtn.textContent = "⋮";
        menuBtn.addEventListener("click", (e) =>
        {
            e.stopPropagation();
            openFilamentCardMenu(f.id, menuBtn);
        });

        top.appendChild(spool);
        top.appendChild(meta);
        top.appendChild(menuBtn);
        card.appendChild(top);

        // --- specs (stacked rows, each with a small spec icon) ---
        const specIcon = `<svg class="specIcon" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M2.5 6.5h11"/></svg>`;
        const specs = document.createElement("div");
        specs.className = "filamentCardSpecs";
        specs.innerHTML =
            `<span>${specIcon}${filamentDiameterOf(f)} mm</span>` +
            `<span>${specIcon}${f.material || "—"}</span>`;

        // Sealed spare - small tag on the right of the spec rows (the empty
        // space beside 1.75 mm / PLA) so it reads as unopened at a glance.
        if (filamentIsStock(f))
        {
            const tag = document.createElement("span");
            tag.className = "filamentStockTag";
            tag.textContent = "STOCK";
            specs.appendChild(tag);
        }

        card.appendChild(specs);

        // --- weight + % ring + color square ---
        const bottom = document.createElement("div");
        bottom.className = "filamentCardBottom";

        const gramsLabel = remainingG.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        const weight = document.createElement("div");
        weight.className = "filamentCardWeight";
        weight.innerHTML = `<strong>${gramsLabel} g</strong><span>${status === "unavailable" ? "no spool" : "remaining"}</span>`;

        const ringWrap = document.createElement("div");
        ringWrap.className = "filamentRingWrap";

        const square = document.createElement("span");
        square.className = "filamentColorSquare";
        square.style.background = trayColorCss(f.colorHex || "");

        // Ring + number colour follow the percentage bands (see
        // filamentPercentBand); "unavailable" (no active spool at all) has
        // no meaningful percentage, so it stays a neutral grey dash.
        const ringBand = status === "unavailable" ? null : filamentPercentBand(pct);

        const ring = document.createElement("div");
        ring.className = "filamentRing";
        ring.style.setProperty("--pct", status === "unavailable" ? 0 : pct);
        ring.style.setProperty("--ring-color", ringBand ? filamentBandVar(ringBand) : "var(--muted)");

        const ringPct = document.createElement("span");
        ringPct.textContent = status === "unavailable" ? "—" : pct + "%";
        if (ringBand)
            ringPct.style.color = filamentBandVar(ringBand);
        ring.appendChild(ringPct);

        ringWrap.appendChild(square);
        ringWrap.appendChild(ring);

        bottom.appendChild(weight);
        bottom.appendChild(ringWrap);
        card.appendChild(bottom);

        // --- slot-assignment pills (unchanged behaviour, incl. the
        // mid-print lock) ---
        const slotRow = document.createElement("div");
        slotRow.className = "filamentCardSlots";

        FILAMENT_SLOTS.forEach(({ id: slot, label: slotLabel }) =>
        {
            const isAssigned = filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[slot] === f.id;
            const slotHasAnyAssignment = filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[slot] !== undefined;
            const locked = printCurrentlyRunning && slotHasAnyAssignment;

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "slotAssignBtn" + (isAssigned ? " active" : "");
            btn.textContent = slotLabel;
            btn.disabled = locked;
            btn.title = locked
                ? "Locked while a print is running - changing this now could misattribute a pending deduction"
                : isAssigned
                    ? `Loaded in ${slotLabel} - click to unassign`
                    : `Mark this as what's physically loaded in ${slotLabel}`;
            btn.addEventListener("click", () => onToggleSlotAssignment(f.id, slot));
            slotRow.appendChild(btn);
        });

        card.appendChild(slotRow);

        // --- expandable: spool history + per-spool remaining editors
        // (toggled by the menu's "History") - keeps every bit of the old
        // card's editing power, just tucked away by default ---
        if (expandedSpoolHistory.has(f.id))
        {
            const expand = document.createElement("div");
            expand.className = "filamentCardExpand";
            expand.appendChild(buildSpoolHistoryPanel(f));

            filamentActiveSpools(f).forEach(sp =>
            {
                const row = document.createElement("div");
                row.className = "spoolRow";

                const input = document.createElement("input");
                input.type = "number";
                input.min = "0";
                input.step = "0.01";
                input.value = Math.max(0, sp.remaining).toFixed(2);
                input.title = "Edit remaining weight - e.g. correct a partial spool";
                input.addEventListener("change", () => onEditSpoolRemaining(f.id, sp.id, input.value));

                const totalLabel = document.createElement("span");
                totalLabel.textContent = `/ ${sp.total}g`;

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "infoBtn";
                delBtn.textContent = "Remove spool";
                delBtn.addEventListener("click", () => onRemoveSpool(f.id, sp.id));

                row.appendChild(input);
                row.appendChild(totalLabel);
                row.appendChild(delBtn);
                expand.appendChild(row);
            });

            card.appendChild(expand);
        }

        list.appendChild(card);
    });
}

// Refetches from KV immediately before applying a change, rather than
// mutating whatever this tab happened to load at page-open time. This
// dashboard gets left open in multiple tabs at once - without this, an
// old tab (or an automatic background deduction, see
// processFilamentDeductions) blindly saving its own stale in-memory copy
// would silently overwrite filaments/spools added from another tab since
// this one was last loaded. Doesn't fully eliminate the race (two saves
// within the same round-trip can still collide), but closes the common
// case of "left a tab open for a while, then it clobbers a recent edit."
async function withFreshLibrary(mutatorFn)
{
    await loadFilamentLibrary();
    mutatorFn(filamentLibrary);
    renderFilamentLibrary();

    const saved = await saveFilamentLibrary();

    if (!saved)
    {
        // The render above already made this edit LOOK applied - reload
        // and re-render from whatever's actually on the server so the
        // screen doesn't keep showing a change that silently didn't
        // persist (see saveFilamentLibrary's own comment for the exact
        // incident this fixes).
        window.alert("That change didn't save - check your connection and try again.");
        await loadFilamentLibrary();
        renderFilamentLibrary();
    }
}

// A slot can only hold one filamentId at a time (it's a single object key),
// so assigning it here to a new filament automatically bumps out whatever
// was previously assigned - matches physically swapping a spool. Clicking
// the button already showing "active" for this exact filament unassigns it.
function onToggleSlotAssignment(filamentId, slot)
{
    // The button is already disabled for this exact case (see the matching
    // check in renderFilamentLibrary()) - this is defense in depth, not the
    // primary guard, in case this ever gets called some other way. Only
    // blocks changing/unassigning a slot that already has SOME assignment -
    // setting a currently-empty slot is always safe, even mid-print.
    if (printCurrentlyRunning && filamentLibrary.slotAssignments && filamentLibrary.slotAssignments[slot] !== undefined)
        return;

    withFreshLibrary(lib =>
    {
        if (!lib.slotAssignments)
            lib.slotAssignments = {};

        if (lib.slotAssignments[slot] === filamentId)
            delete lib.slotAssignments[slot];
        else
        {
            lib.slotAssignments[slot] = filamentId;

            // Loading a spare into the printer opens it: it is no longer
            // sealed stock, and stays that way even if it comes out of the
            // slot again.
            const loadedFilament = lib.filaments.find(x => x.id === filamentId);

            if (loadedFilament && loadedFilament.stock)
                delete loadedFilament.stock;
        }

        renderAmsGrid(lastAmsTrays, lastAmsTrayNow);
    });
}

// Was wired to the Edit button (filamentEntryActions) but never actually
// implemented - clicking it silently did nothing (a ReferenceError in the
// console, invisible without devtools open). Confirmed live: this is
// exactly how a filament ends up with a wrong stored color forever - the
// Add-filament form's hex field defaults to FFFFFF (white) if left
// untouched, and there was no way to go back and fix it afterward short
// of removing and re-adding the whole entry (losing its spools/history).
// Opens the same dialog used for adding, prefilled - replaced a chain of
// window.prompt() calls that couldn't offer the brand/material dropdowns.
function onEditFilament(filamentId)
{
    openFilamentModal(filamentId);
}

function onRemoveFilament(filamentId)
{
    if (!window.confirm("Remove this filament and all its spools?"))
        return;

    withFreshLibrary(lib => { lib.filaments = lib.filaments.filter(f => f.id !== filamentId); });
}

function onRemoveSpool(filamentId, spoolId)
{
    withFreshLibrary(lib =>
    {
        const f = lib.filaments.find(x => x.id === filamentId);
        const spool = f && f.spools.find(s => s.id === spoolId);

        // Soft-delete (removedAt, not filtered out) - a hard delete here
        // would erase the createdAt this spool has always recorded,
        // losing the "how long did it actually last" answer the moment
        // someone removes a spent spool - exactly the case this was
        // asked for. Still disappears from the active/editable list (see
        // renderFilamentLibrary's spool-list filter) - just not gone.
        if (spool)
            spool.removedAt = new Date().toISOString();
    });
}

function onEditSpoolRemaining(filamentId, spoolId, value)
{
    const n = Number(value);

    if (!Number.isFinite(n) || n < 0)
        return;

    withFreshLibrary(lib =>
    {
        const f = lib.filaments.find(x => x.id === filamentId);
        const spool = f && f.spools.find(s => s.id === spoolId);

        if (spool)
        {
            spool.remaining = n;

            if (n <= 0 && !spool.emptiedAt)
                spool.emptiedAt = new Date().toISOString();
            else if (n > 0)
                delete spool.emptiedAt;
        }
    });
}

function onNewLibrarySpool(filamentId)
{
    const input = window.prompt("New spool weight in grams:", "1000");

    if (input === null)
        return;

    const total = Number(input);

    if (!Number.isFinite(total) || total <= 0)
        return;

    withFreshLibrary(lib =>
    {
        const f = lib.filaments.find(x => x.id === filamentId);

        if (f)
            f.spools.push({ id: uid(), total, remaining: total, createdAt: new Date().toISOString() });
    });
}

// Manually corrects a history entry's recorded material/color when Bambu's
// own Task API got it wrong - confirmed happening for jobs whose AMS slot
// wasn't explicitly set during slicing (Bambu Handy jobs, or auto-assigned
// on the printer's own screen): the API falls back to a placeholder rather
// than the tray actually used, with no way to recover the true value
// after the fact. Grams are left alone (matchedTask.weight is accurate),
// only material/color get overridden.
async function onFixHistoryFilament(item, matchedTask)
{
    const key = `${item.name}__${item.start}`;
    const existing = filamentLibrary.historyOverrides[key];
    const guess = matchedTask && matchedTask.amsDetail && matchedTask.amsDetail[0];

    const material = window.prompt(
        "Actual material used:",
        existing ? existing.material : (guess ? guess.type : "PLA"));

    if (material === null || !material.trim())
        return;

    const colorHexInput = window.prompt(
        "Actual color hex (RRGGBB):",
        existing ? existing.colorHex : (guess ? guess.color.slice(0, 6) : ""));

    if (colorHexInput === null)
        return;

    // A print started on the printer itself has no Bambu record, so there is no weight to deduct unless typed here.
    let weight = existing && existing.weight;

    if (!matchedTask)
    {
        const gramsInput = window.prompt("Grams used (empty = nothing is deducted):", weight || "");

        if (gramsInput === null)
            return;

        const grams = parseFloat(gramsInput.replace(",", "."));

        if (grams > 0)
            weight = grams;
    }

    await withFreshLibrary(lib =>
    {
        lib.historyOverrides[key] = {
            material: material.trim(),
            colorHex: colorHexInput.replace("#", "").toUpperCase(),
            ...(weight > 0 ? { weight } : {}),
        };

        // A correction made after the fact is pointless if deduction
        // already ran (and found no matching filament, since the wrong
        // color never matched anything) and marked this print processed -
        // it would just sit there "fixed" on screen while the spool never
        // actually got charged. Un-mark it so the next poll picks it back
        // up and deducts using the corrected material/color.
        const idx = lib.processedPrints.indexOf(key);

        if (idx !== -1)
            lib.processedPrints.splice(idx, 1);
    });

    renderPrintHistory(lastHistoryItems);
}

// Bambu is the controller, this dashboard just listens - the library
// shouldn't require manually re-typing what's already loaded. Whenever the
// AMS reports a material/color combo with no matching library entry yet,
// create one automatically (default single 1000g spool - editable via the
// spool weight field, or Edit if it's actually a partial spool). Only ever
// adds; never touches or removes anything you've entered by hand.
let lastAmsSyncKey = "";

async function syncAmsToLibrary(trays)
{
    if (!filamentLibraryLoaded || !trays || trays.length === 0)
        return;

    const detected = trays.filter(t => t.type && t.color && t.color.length >= 6);

    if (detected.length === 0)
        return;

    // Cheap fingerprint of what's currently loaded, so this doesn't do a
    // KV read every 5s once everything currently in the AMS already has a
    // library entry - only re-checks when the AMS contents actually change.
    const syncKey = detected.map(t => `${t.id}:${t.type}:${t.color.slice(0, 6)}`).sort().join("|");

    if (syncKey === lastAmsSyncKey)
        return;

    // Fuzzy color comparison, same threshold as deduction matching - an
    // exact-hex check here created a duplicate whenever a manually-added
    // entry's hex differed slightly from what the AMS reports for the
    // same physical spool (confirmed live: user added PETG Black by hand,
    // the AMS sync then added a second PETG Black next to it).
    const hasCloseEntry = (material, hex) => filamentLibrary.filaments.some(f =>
        f.material.toUpperCase() === material && colorDistance((f.colorHex || "").toUpperCase(), hex) <= 80);

    const missing = detected.filter(t =>
        !hasCloseEntry(t.type.toUpperCase(), t.color.slice(0, 6).toUpperCase()));

    lastAmsSyncKey = syncKey;

    if (missing.length === 0)
        return;

    await loadFilamentLibrary();

    let changed = false;

    missing.forEach(t =>
    {
        const hex = t.color.slice(0, 6).toUpperCase();
        const material = t.type.toUpperCase();

        // Same fuzzy check as the pre-filter above (hasCloseEntry closes
        // over the pre-refresh library, so re-check against the fresh one).
        const alreadyThere = filamentLibrary.filaments.some(f =>
            f.material.toUpperCase() === material && colorDistance((f.colorHex || "").toUpperCase(), hex) <= 80);

        if (alreadyThere)
            return;   // added by another tab between the pre-check above and this refresh

        filamentLibrary.filaments.push({
            id: uid(),
            material: t.type,
            color: guessColorName(hex),
            colorHex: hex,
            brand: "",
            spools: [{ id: uid(), total: 1000, remaining: 1000, createdAt: new Date().toISOString() }],
        });
        changed = true;
    });

    if (!changed)
        return;

    renderFilamentLibrary();
    await saveFilamentLibrary();
}

// Self-heals a confirmed bug: a gcode-verified override correcting a
// print's color to the one actually used could land AFTER an earlier
// (wrong) client-side deduction had already run against Task API's color
// field before it preferred targetColor over sourceColor (see
// printer-task.js) - the correction added its own deductionLog entry but
// never reversed the earlier wrong one, charging TWO different spools for
// what was genuinely one print. Confirmed live:
// "dop_51_5mm_editž__2026-07-28 10:31:43" had deductionLog entries for
// BOTH 0078BF (blue, wrong) and BCBCBC (gray, correct) at 17.96g each,
// for a print that only ever used gray - blue's spool was 17.96g short of
// what it should show. Only touches single-color overrides (a multi-color
// print's several hex entries are legitimate by design, not stale
// duplicates) and only refunds a hex that doesn't fuzzy-match what the
// override says is actually correct.
// Cheap, non-mutating scan for "does any deductionLog row look stale
// against its own print's override" - same detection logic
// reconcileDeductionLog's own mutating pass uses below, factored out so
// it can run cheaply against a possibly-stale in-memory snapshot first
// (see reconcileDeductionLog's own comment for why that matters).
function hasStaleDeductionRows(library)
{
    for (const [key, log] of Object.entries(library.deductionLog || {}))
    {
        const override = library.historyOverrides[key];

        if (!override)
            continue;

        const correctHexes = new Set(
            Array.isArray(override.details)
                ? override.details.filter(d => typeof d.colorHex === "string").map(d => d.colorHex.toUpperCase())
                : (typeof override.colorHex === "string" ? [override.colorHex.toUpperCase()] : []));

        if (correctHexes.size === 0)
            continue;

        for (const hex of Object.keys(log))
        {
            if (!correctHexes.has(hex) && gramsOf(log[hex]))
                return true;
        }
    }

    return false;
}

async function reconcileDeductionLog()
{
    if (!filamentLibraryLoaded)
        return;

    // Cheap pre-check on whatever this tab's in-memory copy currently
    // holds, BEFORE paying for a network reload - this runs on EVERY live
    // printer MQTT tick (see updatePrinter's own call, every ~5s), so an
    // unconditional reload here would mean a filament-library GET (plus a
    // full re-render) every ~5 seconds for as long as the tab stays open,
    // even when there's never anything to fix.
    if (!hasStaleDeductionRows(filamentLibrary))
        return;

    // Something LOOKS stale - but only in this tab's own possibly-outdated
    // snapshot. Refresh before actually mutating/saving, exactly like
    // processFilamentDeductions (its sibling a few lines above this
    // function's own call site) already does before ITS mutation pass, for
    // the identical reason: without this, a tab whose own in-memory
    // filamentLibrary ever fell behind the true KV state (another tab or
    // script already corrected the same print) would keep "discovering"
    // the same already-fixed stale row in its own frozen copy forever, and
    // keep re-writing the identical refund every ~5 seconds indefinitely.
    // Confirmed live 2026-09-28: exactly this loop, the same delta
    // (143.46g -> 160.52g) written over and over for at least several
    // minutes straight - a meaningful contributor to that day's KV daily
    // write quota usage, and the same bug class (an open tab silently
    // hammering KV from a stale in-memory snapshot) already documented
    // from the 2026-09-10 incident, apparently never actually fixed at the
    // root back then. The mutating pass below re-derives everything from
    // this fresh copy, so if the reload shows it's already fixed, `changed`
    // simply stays false and nothing gets written.
    await loadFilamentLibrary();

    let changed = false;

    for (const [key, log] of Object.entries(filamentLibrary.deductionLog || {}))
    {
        const override = filamentLibrary.historyOverrides[key];

        if (!override)
            continue;

        // The SET of hexes (and each one's material) this print's override
        // now considers correct - a single-color override has exactly one,
        // a multi-color (details[]) override can have several. Anything in
        // deductionLog NOT in this set is a stale row left over from
        // before the correction landed. Confirmed live: this used to skip
        // every multi-color override entirely (the `Array.isArray` bail-
        // out below, now removed) - a print corrected from single-color
        // Black to its true 5-color breakdown kept its old raw-hex Blue
        // row sitting in the log alongside the new corrected one, charging
        // the Blue spool twice for one print's worth of Blue.
        const correctEntries = Array.isArray(override.details)
            ? override.details
                .filter(d => typeof d.colorHex === "string")
                .map(d => ({ hex: d.colorHex.toUpperCase(), material: (d.material || "").toUpperCase() }))
            : (typeof override.colorHex === "string"
                ? [{ hex: override.colorHex.toUpperCase(), material: (override.material || "").toUpperCase() }]
                : []);

        if (correctEntries.length === 0)
            continue;

        const correctHexes = new Set(correctEntries.map(e => e.hex));
        const correctHex = correctEntries.map(e => e.hex).join(", ");

        for (const hex of Object.keys(log))
        {
            // Exact match, NOT a color-distance match. Using distance here
            // was a confirmed bug with real cost: Basic Silver (C0C0C0)
            // and Fossil Gray (BBBBBB) are only 8.66 apart, far under
            // COLOR_MATCH_THRESHOLD (80), so six prints corrected from
            // Silver to Fossil Gray had their stale Silver rows read as
            // "close enough to be the correct one" and left in place -
            // while the re-deduction charged Fossil Gray the full amount.
            // Two spools billed for one print, silently, for every print
            // in that slot. Both values here are already canonical
            // uppercase 6-char (gcode-sync normalises the override, and
            // the deduction writes its log key from the same value), so
            // equality is exactly the right test - and it can't be fooled
            // by two genuinely different filaments that happen to look
            // alike, which is the whole failure mode above.
            if (correctHexes.has(hex))
                continue;

            const entry = log[hex];
            const grams = gramsOf(entry);

            if (!grams)
                continue;

            // The filament this row actually charged, when recorded (see
            // deductionLog's own comment on why this is needed at all) -
            // exact, no guessing. Confirmed live: two same-color, different-
            // material filaments (PLA Cotton White and PETG Basic White,
            // both FFFFFF) made the OLD color+material guess below pick
            // whichever sorted first regardless of which was really
            // charged - only reached now as a fallback for a legacy entry
            // that predates filamentId being recorded.
            const recordedId = filamentIdOf(entry);
            const filament = recordedId
                ? filamentLibrary.filaments.find(f => f.id === recordedId)
                : (() =>
                  {
                      // Every detail's own material for a genuine multi-
                      // material print would be more precise, but this
                      // printer's real-world usage is single-material per
                      // detail in every case seen so far - the first
                      // entry's material is a reasonable, simple
                      // assumption, same as the single-color case already
                      // made.
                      const material = correctEntries[0].material;
                      return filamentLibrary.filaments
                          .filter(f => f.material.toUpperCase() === material)
                          .map(f => ({ f, dist: colorDistance(hex, (f.colorHex || "").toUpperCase()) }))
                          .sort((a, b) => a.dist - b.dist)
                          .find(c => c.dist <= COLOR_MATCH_THRESHOLD)?.f;
                  })();

            if (filament && filament.spools && filament.spools.length > 0)
            {
                // Refund to whichever active spool currently has the
                // least left - the same one a fresh deduction would draw
                // from, and the most likely one the original wrong
                // deduction actually hit.
                const target = filament.spools
                    .filter(s => !s.removedAt)
                    .sort((a, b) => a.remaining - b.remaining)[0];

                if (target)
                {
                    const before = target.remaining;
                    target.remaining += grams;
                    if (target.remaining > 0)
                        delete target.emptiedAt;

                    auditSpoolChange({
                        printKey: key,
                        event: "refund",
                        reason: "stale row for a color this print was corrected away from",
                        source: "reconcile",
                        sourceHex: hex,
                        correctHex,
                        filamentId: filament.id,
                        filamentColor: filament.color,
                        filamentColorHex: filament.colorHex,
                        filamentMaterial: filament.material,
                        spoolId: target.id,
                        delta: grams,
                        remainingBefore: before,
                        remainingAfter: target.remaining,
                    });
                }
            }
            else
            {
                auditSpoolChange({
                    printKey: key,
                    event: "skip",
                    reason: "stale row dropped, but no library filament matched it to refund",
                    source: "reconcile",
                    sourceHex: hex,
                    correctHex,
                    delta: grams,
                });
            }

            delete log[hex];
            changed = true;
        }
    }

    // Flushed BEFORE the early return, not after: a pass that changes
    // nothing is exactly the pass whose audit rows matter most - every
    // "skip" above happens without changing the ledger, and those are the
    // rows that explain a spool that stubbornly won't move.
    await flushAuditLog();

    if (!changed)
        return;

    renderFilamentLibrary();
    renderTodayTotals();
    await saveFilamentLibrary();
}

// One-time cleanup for prints already settled BY HAND before the
// exact-match fix in reconcileDeductionLog above existed. Six prints
// (2026-08-23..25) were corrected from Basic Silver to Fossil Gray;
// because those two greys are 8.66 apart the stale Silver rows survived
// every reconcile pass while the corrected Fossil Gray deduction went
// through in full, so both spools were corrected manually to their true
// weights. With the fix in place those same stale rows would now finally
// be "refunded", handing Basic Silver back 339.95g it has already been
// credited. Drop them WITHOUT refunding instead.
//
// Deliberately narrow: only touches a row whose print ALSO carries a row
// for the override's own color - i.e. provably re-deducted correctly
// already, making the stale row a pure duplicate that nothing is owed for.
// A stale row with no corrected counterpart is left alone for
// reconcileDeductionLog to refund properly.
const PURGE_MIGRATION = "purge-stale-duplicate-deductions-2026-08";

async function purgeStaleDuplicateDeductions()
{
    if (!filamentLibraryLoaded)
        return;

    filamentLibrary.migrations = filamentLibrary.migrations || [];

    if (filamentLibrary.migrations.includes(PURGE_MIGRATION))
        return;

    for (const [key, log] of Object.entries(filamentLibrary.deductionLog || {}))
    {
        const override = filamentLibrary.historyOverrides[key];

        if (!override || Array.isArray(override.details) || typeof override.colorHex !== "string")
            continue;

        const correctHex = override.colorHex.toUpperCase();

        if (log[correctHex] === undefined)
            continue;   // not re-deducted yet - leave it for reconcile to refund

        for (const hex of Object.keys(log))
        {
            if (hex === correctHex)
                continue;

            auditSpoolChange({
                printKey: key,
                event: "purge",
                reason: "stale duplicate row - already re-deducted under the corrected color, spools settled manually",
                source: PURGE_MIGRATION,
                sourceHex: hex,
                correctHex,
                delta: gramsOf(log[hex]),
            });

            delete log[hex];
        }
    }

    filamentLibrary.migrations.push(PURGE_MIGRATION);

    // Saved unconditionally: the flag itself has to persist even when
    // nothing needed purging, or this would run again later against data
    // it was never meant to touch.
    renderFilamentLibrary();
    renderTodayTotals();
    await saveFilamentLibrary();
}

// One-time backfill for two prints deducted BEFORE deductionLog started
// recording filamentId (see that field's own comment) - both used PETG
// Basic White/Black, but the color-only guess renderTodayTotals used to
// make landed on PLA Cotton White/Charcoal Black instead (same FFFFFF/
// 161616-adjacent colors, whichever filament happened to sort first).
// Confirmed live against Task API for these exact two jobs: both
// amsDetail entries report "PETG" for every tray. Deliberately narrow -
// only these two specific keys, evidenced directly, not a general guess
// applied to any other FFFFFF/161616 entry in the log (plenty of those
// are genuinely PLA going back weeks, and nothing here justifies
// touching them).
const BACKFILL_PETG_MIGRATION = "backfill-petg-white-black-filamentid-2026-08-29";

const BACKFILL_PETG_ENTRIES = [
    { key: "0.2mm layer, 3 walls, 15% infill__2026-08-29 10:59:35", hex: "FFFFFF", filamentId: "t52as2oy" },
    { key: "0.2mm layer, 3 walls, 15% infill__2026-08-29 10:59:35", hex: "000000", filamentId: "3b8gl3xg" },
    { key: "0.2mm layer, 3 walls, 15% infill__2026-08-29 13:11:20", hex: "FFFFFF", filamentId: "t52as2oy" },
    { key: "0.2mm layer, 3 walls, 15% infill__2026-08-29 13:11:20", hex: "000000", filamentId: "3b8gl3xg" },
];

async function backfillPetgFilamentIds()
{
    if (!filamentLibraryLoaded)
        return;

    filamentLibrary.migrations = filamentLibrary.migrations || [];

    if (filamentLibrary.migrations.includes(BACKFILL_PETG_MIGRATION))
        return;

    let changed = false;

    for (const { key, hex, filamentId } of BACKFILL_PETG_ENTRIES)
    {
        const log = filamentLibrary.deductionLog[key];
        const entry = log ? log[hex] : undefined;

        if (entry === undefined || filamentIdOf(entry))
            continue;   // already gone, or already has an id (shouldn't happen, but don't clobber)

        const filament = filamentLibrary.filaments.find(f => f.id === filamentId);

        if (!filament)
            continue;

        const grams = gramsOf(entry);
        log[hex] = { grams, filamentId };
        changed = true;

        auditSpoolChange({
            printKey: key,
            event: "skip",
            reason: "backfilled filamentId on an existing entry - no spool weight changed, only which filament it's attributed to",
            source: BACKFILL_PETG_MIGRATION,
            sourceHex: hex,
            filamentId,
            filamentColor: filament.color,
            filamentColorHex: filament.colorHex,
            filamentMaterial: filament.material,
            delta: grams,
        });
    }

    filamentLibrary.migrations.push(BACKFILL_PETG_MIGRATION);

    if (!changed)
    {
        await saveFilamentLibrary();
        return;
    }

    renderFilamentLibrary();
    renderTodayTotals();
    await saveFilamentLibrary();
    await flushAuditLog();
}

// Auto-deducts each finished print's acquired weight from the matching
// library spool, using the same Task API match used to enrich print
// history (see matchTaskForHistoryItem). processedPrints - persisted in KV
// alongside the library itself - stops the same print being deducted twice
// across repeated polls or page reloads.
//
// A print whose deduction can never succeed (no matching library filament,
// or the matching one's every spool is empty) has NO way to ever reach
// allMatched=true, so it can never join processedPrints either - it stays
// a "candidate" forever, and this whole function re-runs its full skip
// logic on EVERY 5s MQTT tick indefinitely. Confirmed live as the actual
// dominant cause of hitting the Cloudflare Workers KV daily quota, not
// just the already-fixed processedPrints/override bug: two such prints
// (an empty spool, an unmatched color) were each writing a fresh
// deduction-audit entry every 5 seconds, continuously, for as long as
// their tab stayed open - thousands of writes/day from just those two.
// In-memory only (not KV-persisted) - resets on reload, which is fine,
// the goal is only to stop the every-5-SECOND repeat within one session,
// not to silence a genuinely still-broken print forever.
const loggedSkipReasons = new Set();

function logSkipOnce(auditEntry, key, hex, reasonId)
{
    const skipId = `${key}|${hex}|${reasonId}`;

    if (loggedSkipReasons.has(skipId))
        return;

    loggedSkipReasons.add(skipId);
    auditSpoolChange(auditEntry);
}

// True once deductionLog already holds everything this print's override
// asks for - i.e. re-running processFilamentDeductions for it would compute
// a delta of 0 for every color and change nothing. Lets the outer
// hasUnprocessed short-circuit tell a SETTLED override (nothing to do) from
// one that's still waiting to be applied. Without it, every print that ever
// received an override kept hasUnprocessed true forever, forcing a full
// filament-library KV read on every ~5s MQTT tick for as long as any tab
// stayed open (~17k reads/day per tab) - confirmed 2026-09-29 while
// chasing a Cloudflare "50% of daily KV limit" alert. Keys match the
// deduction loop's own: override colorHex, first 6 chars, uppercase.
function overrideAlreadyApplied(key, override)
{
    const log = filamentLibrary.deductionLog[key];

    if (!log)
        return false;

    const entries = Array.isArray(override.details)
        ? override.details
        : [{ colorHex: override.colorHex, weight: override.weight }];

    return entries.every(d =>
    {
        const grams = gramsOf(log[(d.colorHex || "").slice(0, 6).toUpperCase()]);

        // A manual "Fix filament" override carries no weight of its own
        // (the Task API total supplies it at deduction time) - any logged
        // amount for its color means it was applied.
        return typeof d.weight === "number" ? grams >= d.weight - 0.005 : grams > 0;
    });
}

// Rolls that can take over when one runs out mid-print: other spools of the same
// card first, then cards of the same material and colour, opened before sealed stock.
// The colour NAME must match too ("Basic White" / "White"): clear PETG has a near-white hex.
function carryOverSpools(filaments, filament, first)
{
    const hex = (filament.colorHex || "").toUpperCase();
    const colourName = f => (f.color || "").trim().split(/\s+/).pop().toLowerCase();
    const others = filaments
        .filter(f => f !== filament && f.material.toUpperCase() === filament.material.toUpperCase()
            && colourName(f) === colourName(filament)
            && colorDistance(hex, (f.colorHex || "").toUpperCase()) <= COLOR_MATCH_THRESHOLD)
        .sort((a, b) => filamentIsStock(a) - filamentIsStock(b));

    return [filament, ...others].flatMap(f => (f.spools || [])
        .filter(s => s !== first && s.remaining > 0 && !s.removedAt)
        .sort((a, b) => a.remaining - b.remaining)
        .map(spool => ({ filament: f, spool })));
}

async function processFilamentDeductions(items)
{
    if (!filamentLibraryLoaded || !items || items.length === 0)
        return;

    const candidates = items.filter(item => item.start && item.end);

    // A print already marked processed still counts as "unprocessed" here
    // if an override has since shown up for it - otherwise this outer
    // short-circuit (a cheap pre-check so this doesn't reload the whole
    // library from KV on every 5s poll when there's nothing to do) returns
    // before the loop below ever gets a chance to apply that override,
    // even though that loop's own gates already know how to handle it.
    // Confirmed live: a pushed correction for a print wrongly marked
    // "processed" by an earlier outcome-gate skip sat there doing nothing
    // for over half an hour because of exactly this - every other history
    // entry was also already processed, so hasUnprocessed was false for
    // the entire batch and this returned immediately every single time,
    // never even reaching the override-aware checks inside the loop.
    const hasUnprocessed = candidates.some(item =>
    {
        const key = `${item.name}__${item.start}`;
        const override = filamentLibrary.historyOverrides[key];

        // A `skip` override is a permanent write-off (see gcode-sync.js) -
        // once it's actually landed in processedPrints below, it must NOT
        // keep tripping this short-circuit forever the way a normal
        // override deliberately does (to let a correction get picked back
        // up). A live/still-unprocessed skip override is why the `some()`
        // still needs to see it once - only an already-settled one is
        // excluded.
        if (filamentLibrary.processedPrints.includes(key))
            return !!override && !override.skip && !overrideAlreadyApplied(key, override);

        return true;
    });

    if (!hasUnprocessed)
        return;

    // This runs automatically on every poll, with no user action involved -
    // refresh right before mutating so it can't silently clobber a filament
    // or spool added from another tab since this one last loaded (see
    // withFreshLibrary above). Gated on hasUnprocessed so it's not doing a
    // KV read every 5s, only when there's actually a finished print to settle.
    await loadFilamentLibrary();

    let changed = false;

    candidates.forEach(item =>
    {
        if (!item.start || !item.end)
            return;   // still running, or timestamps missing - nothing to settle yet

        const key = `${item.name}__${item.start}`;
        const override = filamentLibrary.historyOverrides[key];

        // Permanent write-off (see gcode-sync.js's `skip` path) - takes
        // priority over everything else below, including the outcome-gate,
        // since the whole point is to stop ANY further evaluation of this
        // print, ever. One audit entry, once, then processedPrints closes
        // it out for good (the outer hasUnprocessed check above is what
        // keeps it closed).
        if (override && override.skip)
        {
            if (!filamentLibrary.processedPrints.includes(key))
            {
                auditSpoolChange({
                    printKey: key,
                    printName: item.name,
                    printStart: item.start,
                    event: "skip",
                    reason: override.reason || "manually written off - no deduction possible",
                    source: "manual-writeoff",
                });

                filamentLibrary.processedPrints.push(key);
                changed = true;
            }

            return;
        }

        // The Task API's weight is a full-print slice estimate, fixed at
        // whatever the whole job was planned to use - it doesn't shrink to
        // match how far a cancelled/failed print actually got. Deducting
        // it anyway would over-charge the spool for material that was
        // never actually extruded. item.outcome is the device's own
        // gcode_state at the moment it stopped running ("FINISH" for a
        // normal completion); anything else is treated as not fully
        // trustworthy for weight purposes and skipped, marked processed so
        // it doesn't get silently retried forever with equally-wrong data
        // once (or if) the Task API happens to answer. History display
        // and manual "Fix filament" corrections aren't affected by this -
        // only the automatic deduction is.
        //
        // An override present means someone (or print_watch.py) already
        // deliberately attested this print's real weight/color - trust
        // that over the device's own outcome field. Confirmed live: Bambu's
        // cloud recorded a print's own outcome as "IDLE" (not "FINISH")
        // because of a connectivity outage on the display's own Bambu-
        // cloud connection at the moment the print ended, even though the
        // print itself finished completely normally - the outcome field
        // itself is just as capable of being wrong as anything else caught
        // in that outage, and there's no way to correct it at the source
        // (it's Bambu's own permanent record for that task). Gating a
        // human-confirmed override on a field that can be wrong for
        // reasons that have nothing to do with the actual print result
        // defeats the entire point of being able to override it.
        if (item.outcome && item.outcome !== "FINISH" && !override)
        {
            if (!filamentLibrary.processedPrints.includes(key))
            {
                // Recorded, not silent: "the print ended and nothing came
                // off the spool" is a real outcome worth being able to look
                // up later, and a cancelled print that SHOULD have been
                // charged is otherwise indistinguishable from one the
                // deduction never noticed at all.
                auditSpoolChange({
                    printKey: key,
                    printName: item.name,
                    printStart: item.start,
                    event: "skip",
                    reason: `print ended as ${item.outcome}, not FINISH - slicer weight covers the whole job, so nothing deducted`,
                    source: "outcome-gate",
                });

                filamentLibrary.processedPrints.push(key);
                changed = true;
            }

            return;
        }

        // An override can arrive AFTER this print was already marked
        // processed by the outcome-gate skip above (exactly the case a
        // pushed correction for a wrongly-"IDLE" print hits) - safe to
        // reprocess it: the actual deduction below is idempotent per
        // print+color via deductionLog (only ever deducts the difference
        // from what's already been logged), so re-running this for an
        // override that was already fully applied just computes a delta
        // of 0 and touches nothing.
        if (filamentLibrary.processedPrints.includes(key) && !override)
            return;

        // This exact key is unprocessed, but the SAME print may already
        // have been fully processed under a nearby-but-different key from
        // another source (see findNearbyProcessedKey's own comment for the
        // live incident this closes). Only relevant when there's no
        // override for THIS key - an override is a deliberate correction
        // and must always be allowed through, even if an older
        // uncorrected entry for the same print sits nearby.
        if (!override)
        {
            const startMs = parseDeviceTime(item.start)?.getTime();
            // A paused or failed segment deducted nothing, so it is not "this print, already counted".
            const unfinished = new Set(items.filter(i => i.outcome && i.outcome !== "FINISH").map(i => `${i.name}__${i.start}`));
            const nearbyKey = startMs != null
                ? findNearbyProcessedKey(filamentLibrary.processedPrints.filter(k => !unfinished.has(k)), item.name, startMs, 10 * 60 * 1000)
                : null;

            if (nearbyKey)
            {
                if (!filamentLibrary.processedPrints.includes(key))
                {
                    auditSpoolChange({
                        printKey: key,
                        printName: item.name,
                        printStart: item.start,
                        event: "skip",
                        reason: `already processed under a nearby timestamp (${nearbyKey}) - same print reported twice by two different sources`,
                        source: "duplicate-key-guard",
                    });

                    filamentLibrary.processedPrints.push(key);
                    changed = true;
                }

                return;
            }
        }

        const usage = parseTrayUsage(item.trays);
        const matchedTask = usage.length === 0 ? matchTaskForHistoryItem(item) : null;

        // A manual correction (see onFixHistoryFilament) means Bambu's own
        // per-tray breakdown is known wrong for this print - deduct the
        // task's total weight against the corrected material/color as a
        // single entry instead of trusting amsDetail's (possibly multiple,
        // possibly wrong) trays. A gcode-sourced override (see
        // /api/gcode-sync) already carries its own authoritative weight -
        // no need to wait on a Task API match at all in that case. A
        // manual "Fix filament" override has no weight of its own, so
        // that still needs the Task API's total to deduct against.
        //
        // Multi-color gcode-verified override: each detail already has
        // its own weight (cross-verified against the live AMS before
        // print_watch.py ever pushed it - see that script's own
        // comments), so this deducts each one directly, same as trusting
        // matchedTask.amsDetail below but from a source that's actually
        // been checked rather than blindly trusted.
        const details = override
            ? (Array.isArray(override.details)
                ? override.details.filter(d => typeof d.weight === "number")
                    .map(d => ({ color: d.colorHex, type: d.material, weight: d.weight }))
                : (typeof override.weight === "number"
                    ? [{ color: override.colorHex, type: override.material, weight: override.weight }]
                    : (matchedTask ? [{ color: override.colorHex, type: override.material, weight: matchedTask.weight }] : [])))
            : (matchedTask ? matchedTask.amsDetail : []);

        if (details.length === 0)
            return;   // Task API hasn't surfaced this print yet - retry on a later poll

        // Only mark this print fully processed if EVERY detail found a
        // spool to deduct from - a partial failure (confirmed live: a
        // multi-color print where one color matched and another silently
        // didn't) used to get marked processed anyway, permanently losing
        // that portion of the deduction with no retry. Now it's retried on
        // the next poll instead, until every color succeeds.
        let allMatched = true;

        details.forEach(d =>
        {
            const hex = (d.color || "").slice(0, 6).toUpperCase();
            const material = (d.type || "").toUpperCase();

            // An explicit slot assignment (see slotAssignments' own
            // declaration comment) is authoritative when one exists for
            // this detail's slot - only raw Task API amsDetail entries
            // carry amsId/slotId (an override's details, built above, do
            // not), so this only ever applies on the non-override path.
            const slotIndex = (typeof d.amsId === "number" && typeof d.slotId === "number")
                ? (d.amsId * 4) + d.slotId
                : null;
            const assignedId = slotIndex !== null && filamentLibrary.slotAssignments
                ? filamentLibrary.slotAssignments[slotIndex]
                : null;

            const assignedFilament = assignedId
                ? filamentLibrary.filaments.find(f => f.id === assignedId)
                : null;

            // Closest color within the same material, not an exact hex
            // match - see colorDistance()'s comment for why an exact match
            // silently drops deductions for colors Task API reports
            // approximately (confirmed live: black as "000000" vs the
            // library's real "161616"). Only reached when there's no
            // slot assignment covering this detail.
            const filament = assignedFilament
                || filamentLibrary.filaments
                    .filter(f => f.material.toUpperCase() === material)
                    // A sealed spare (Stock) is never a fuzzy-match target: only a slot
                    // assignment (which clears the Stock flag) may start drawing it down.
                    .filter(f => !filamentIsStock(f))
                    .filter(f => (f.spools || []).some(s => !s.removedAt && s.remaining > 0))   // an empty or cleared card takes nothing
                    .map(f => ({ f, dist: colorDistance(hex, (f.colorHex || "").toUpperCase()) }))
                    .sort((a, b) => a.dist - b.dist)
                    .find(c => c.dist <= COLOR_MATCH_THRESHOLD)?.f;

            // Shared context for whichever audit row this detail produces.
            // Built up front so a SKIP records just as much detail as a
            // successful deduction - a silently skipped color is exactly
            // the case that has been hardest to diagnose after the fact
            // ("why is this spool still showing the same number").
            const audit = {
                printKey: key,
                printName: item.name,
                printStart: item.start,
                event: "deduct",
                source: override
                    ? (Array.isArray(override.details) ? "override-multi" : "override-single")
                    : "task-amsdetail",
                sourceHex: hex,
                sourceMaterial: material,
                slotIndex,
                viaSlotAssignment: !!assignedFilament,
                weightClaimed: d.weight,
            };

            if (!filament || !filament.spools || filament.spools.length === 0)
            {
                logSkipOnce({ ...audit, event: "skip", reason: "no library filament matched this color/material" }, key, hex, "no-filament");
                allMatched = false;
                return;
            }

            // Draw down whichever spool has the least left first - mirrors
            // finishing an already-opened spool before starting a fresh one.
            // Must exclude removed (soft-deleted) spools - confirmed live:
            // a removed spool with leftover "remaining" still had the
            // lowest value of the bunch, so it kept getting silently
            // picked as the deduction target over the actual active spool
            // the user had just loaded, invisibly draining a spool that
            // was supposed to be retired instead of the one really in use.
            const target = filament.spools
                .filter(s => s.remaining > 0 && !s.removedAt)
                .sort((a, b) => a.remaining - b.remaining)[0];

            // Every audit row from here on can name the filament that was
            // actually picked - including its OWN colorHex, which is the
            // value to compare against sourceHex when checking whether a
            // slot assignment or a fuzzy match chose the right spool.
            const resolved = {
                ...audit,
                filamentId: filament.id,
                filamentColor: filament.color,
                filamentColorHex: filament.colorHex,
                filamentMaterial: filament.material,
            };

            if (!target)
            {
                logSkipOnce({ ...resolved, event: "skip", reason: "no active spool with weight remaining" }, key, hex, "no-spool");
                allMatched = false;
                return;
            }

            // Deduct only what hasn't already been taken for this print+
            // color - see deductionLog's declaration comment for the
            // double-deduction this prevents when a print gets
            // re-processed after a gcode correction.
            const log = filamentLibrary.deductionLog[key] || (filamentLibrary.deductionLog[key] = {});
            const already = gramsOf(log[hex]);
            const delta = d.weight - already;

            if (delta > 0)
            {
                // Paused for "filament ran out" and short on filament means the roll was swapped mid-print.
                const pauses = items.filter(i => i.outcome === "PAUSE" && i.name === item.name && i.taskId === item.taskId);
                const swapped = pauses.some(i => (filamentLibrary.pauses || {})[`${i.name}__${i.start}`] === 6);
                const queue = [{ filament, spool: target },
                    ...(swapped ? carryOverSpools(filamentLibrary.filaments, filament, target) : [])];
                let left = delta;
                // Single filament, roll nearly empty on record: split at the runout's progress, not at the
                // record's guess. A record above 150 g is not the roll that ran out, so it is never emptied.
                const at = Math.min(...pauses.map(i => (filamentLibrary.runoutPct || {})[`${i.name}__${i.start}`] || 100));
                const measured = already === 0 && details.length === 1 && at < 100 && target.remaining <= 150;

                queue.forEach(({ filament: from, spool }) =>
                {
                    if (left <= 0)
                        return;

                    const before = spool.remaining;
                    const ranOut = measured && spool === target;
                    const take = ranOut ? d.weight * at / 100 : Math.min(before, left);
                    spool.remaining = ranOut ? 0 : before - take;
                    left -= take;
                    if (spool.remaining <= 0 && !spool.emptiedAt)
                        spool.emptiedAt = new Date().toISOString();
                    delete from.stock;   // a roll that was drawn from is no longer sealed
                    log[hex] = { grams: already + delta, filamentId: from.id };
                    changed = true;

                    auditSpoolChange({
                        ...resolved,
                        filamentId: from.id,
                        filamentColor: from.color,
                        filamentColorHex: from.colorHex,
                        spoolId: spool.id,
                        alreadyDeducted: already,
                        delta: take,
                        remainingBefore: before,
                        remainingAfter: spool.remaining,
                    });
                });

                if (left > 0 && pauses.length > 0)
                    auditSpoolChange({
                        ...resolved,
                        event: "skip",
                        reason: `${left.toFixed(2)} g more than the roll held was not moved to another roll (no "filament ran out" pause seen, or no other roll)`,
                    });
            }
        });

        // Only push/save the FIRST time this key is fully settled - without
        // this guard, once any override exists for a key, the outer
        // hasUnprocessed check (added to let an override reach an
        // already-processed print) keeps treating it as work to do on
        // EVERY MQTT tick forever, and this unconditionally pushed a
        // duplicate onto processedPrints and forced a KV save each time -
        // confirmed live: one key accumulated 70+ duplicate entries in a
        // few hours, continuously re-saving to KV for a deduction that had
        // already fully landed (delta 0 every time). A very likely
        // meaningful contributor to the 2026-09-05 KV daily-quota
        // exhaustion, on top of manual re-pushes that day.
        if (allMatched && !filamentLibrary.processedPrints.includes(key))
        {
            filamentLibrary.processedPrints.push(key);
            changed = true;
        }
    });

    // Flushed BEFORE the early return - see reconcileDeductionLog's own
    // note: a pass that deducts nothing still produces the "skip" rows
    // that explain why, and those must not be held back waiting for some
    // later pass that happens to change something.
    await flushAuditLog();

    if (!changed)
        return;

    if (filamentLibrary.processedPrints.length > 200)
        filamentLibrary.processedPrints = filamentLibrary.processedPrints.slice(-200);

    // Prune deductionLog alongside - but ONLY entries that are neither
    // marked processed nor still present in the device's live history
    // (a partially-deducted print awaiting retry is in the log without
    // being in processedPrints - deleting its row would forget what was
    // already taken and re-deduct it in full on the next poll).
    const liveKeys = new Set(items.map(it => `${it.name}__${it.start}`));

    for (const logKey of Object.keys(filamentLibrary.deductionLog))
    {
        if (!filamentLibrary.processedPrints.includes(logKey) && !liveKeys.has(logKey))
            delete filamentLibrary.deductionLog[logKey];
    }

    renderFilamentLibrary();
    renderTodayTotals();
    await saveFilamentLibrary();
    await flushAuditLog();
}

// Purge first: it clears rows that were already settled by hand, so
// reconcile can't "refund" them a second time. Anything it deliberately
// leaves behind is a genuine stale row and reconcile handles it properly.
// Backfill only ADDS a filamentId to existing rows (no spool weight
// change either way), so its order relative to the other two doesn't
// matter - placed here simply to keep every one-time migration together.
loadFilamentLibrary()
    .then(purgeStaleDuplicateDeductions)
    .then(backfillPetgFilamentIds)
    .then(reconcileDeductionLog);

// ===== Add Filament modal =====
//
// Mirrors Bambu Studio's own "+ Add Filament" dialog (brand/material
// dropdowns, colour picker, current-vs-total weight, note, roll count) so
// adding a spool here feels the same as adding it there.

// Alphabetical so a brand is easy to find as this list grows - these are
// only a convenience shortcut, anything missing still goes in through the
// "Other..." option with a free-text name.
const FILAMENT_BRANDS = ["Azure Film", "Bambu Lab", "ELEGOO", "eSUN", "Generic", "Overture", "Polymaker", "SUNLU"];

// Per-brand material lists, matching what Bambu Studio offers for each.
const FILAMENT_MATERIALS = {
    "Bambu Lab": [
        "ABS", "ABS-GF", "ASA", "ASA-Aero", "ASA-CF", "PA-CF", "PA6-CF", "PA6-GF",
        "PAHT-CF", "PC", "PC FR", "PET-CF", "PETG Basic", "PETG HF", "PETG Translucent",
        "PETG-CF", "PLA Aero", "PLA Basic", "PLA Dynamic", "PLA Galaxy", "PLA Glow",
        "PLA Lite", "PLA Marble", "PLA Matte", "PLA Metal", "PLA Pure", "PLA Silk",
        "PLA Silk+", "PLA Sparkle", "PLA Tough", "PLA Tough+", "PLA Translucent",
        "PLA Wood", "PLA-CF", "PPA-CF", "PPS-CF", "PVA", "Support For PA/PET",
        "Support For PLA", "TPU", "TPU 95A HF", "TPU for AMS",
    ],
    "ELEGOO": [
        "ABS", "ASA", "PA12-CF", "PAHT-CF", "PC", "PETG", "PETG-CF", "PETG Translucent",
        "PLA", "PLA+", "PLA Galaxy", "PLA Marble", "PLA Matte", "PLA Silk", "PLA Wood",
        "PLA-CF", "Rapid PETG", "Rapid PLA+", "Rapid TPU 95A", "TPU",
    ],
    "Generic": [
        "ABS", "ASA", "BVOH", "EVA", "HIPS", "PA", "PA-CF", "PC", "PCTG", "PE",
        "PE-CF", "PETG", "PETG-CF", "PHA", "PLA", "PLA-CF", "PP", "PPA-CF", "PPS",
        "PVA", "SBS", "TPU",
    ],
    "Overture": [
        "ABS", "Marble PLA", "Matte PLA", "Nylon", "PETG", "PLA", "PLA+", "Silk PLA",
        "TPU", "Wood PLA",
    ],
    "Polymaker": [
        "ABS", "ASA", "PA12-CF", "PA6-CF", "PA6-GF", "PA612-CF", "PET-CF", "PETG",
        "PETG-ESD", "PETG-rCF", "PLA", "PLA Matte", "Silk PLA", "TPU",
    ],
    "SUNLU": [
        "ABS", "PETG", "PLA", "PLA Marble", "PLA Matte", "PLA+", "PLA+ 2.0",
        "Silk PLA+", "TPU", "Wood PLA",
    ],
    "eSUN": [
        "ABS", "ASA", "PETG", "PLA", "PLA Matte", "PLA+", "Silk PLA", "TPU", "Wood PLA",
    ],
    "Azure Film": ["PETG", "PETG HS", "PLA", "TPU"],
};

const OTHER_OPTION = "Other...";

// Automatic deduction matches a library entry's `material` by EXACT string
// against what the printer reports for the loaded tray ("PLA", "PETG"), so
// storing a marketing variant like "PLA Matte" there would silently stop
// that entry ever deducting. The variant is kept separately for display and
// the base type is what actually gets stored as `material`.
const BASE_MATERIALS = [
    "PETG-CF", "PETG-ESD", "PETG-rCF", "PETG", "PLA-CF", "PLA", "ABS-GF", "ABS",
    "ASA-CF", "ASA", "PA12-CF", "PA612-CF", "PA6-CF", "PA6-GF", "PAHT-CF", "PA-CF",
    "PA", "PC FR", "PC", "PET-CF", "PCTG", "PPA-CF", "PPS-CF", "PPS", "PVA", "TPU",
    "HIPS", "PE-CF", "PE", "PHA", "PP", "SBS", "EVA", "BVOH", "PET",
].sort((a, b) => b.length - a.length);

// Trade names that don't contain their own base type as a substring - the
// printer reports nylon as "PA", so an entry stored as "NYLON" could never
// match one and would silently never deduct.
const MATERIAL_ALIASES = {
    "NYLON": "PA",
    "NYLON-CF": "PA-CF",
};

function baseMaterialOf(variant)
{
    const v = String(variant || "").trim().toUpperCase();

    if (!v)
        return "";

    if (MATERIAL_ALIASES[v])
        return MATERIAL_ALIASES[v];

    for (const base of BASE_MATERIALS)
    {
        if (v === base || v.startsWith(base + " ") || v.startsWith(base + "-"))
            return base;
    }

    // "Silk PLA+", "Matte PLA", "Support For PLA" - base isn't the leading
    // token, so fall back to whichever known base appears anywhere.
    for (const base of BASE_MATERIALS)
    {
        if (v.includes(base))
            return base;
    }

    return v;
}

const filamentAddToggle = byId("filamentAddToggle");
const filamentModal = byId("filamentModal");
const filamentAddForm = byId("filamentAddForm");
const filamentBrandSelect = byId("filamentBrandSelect");
const filamentMaterialSelect = byId("filamentMaterialSelect");
const filamentBrandCustomWrap = byId("filamentBrandCustomWrap");
const filamentMaterialCustomWrap = byId("filamentMaterialCustomWrap");
const filamentColorChip = byId("filamentColorChip");
const filamentColorPicker = byId("filamentColorPicker");
const filamentColorHexInput = byId("filamentColorHex");
const filamentColorNative = byId("filamentColorNative");
const filamentColorHexLabel = byId("filamentColorHexLabel");
const filamentNoteInput = byId("filamentNote");

function normalizeHex(value)
{
    const raw = String(value || "").replace("#", "").trim().toUpperCase();
    return /^[0-9A-F]{6}$/.test(raw) ? raw : null;
}

function applyFilamentColor(hex, skip)
{
    const clean = normalizeHex(hex);

    if (!clean)
        return;

    if (filamentColorChip) filamentColorChip.style.background = `#${clean}`;
    if (filamentColorHexLabel) filamentColorHexLabel.textContent = `#${clean}`;
    if (skip !== "hex" && filamentColorHexInput) filamentColorHexInput.value = clean;
    if (skip !== "native" && filamentColorNative) filamentColorNative.value = `#${clean}`;

    if (skip !== "rgb")
    {
        const r = byId("filamentColorR");
        const g = byId("filamentColorG");
        const b = byId("filamentColorB");

        if (r) r.value = parseInt(clean.slice(0, 2), 16);
        if (g) g.value = parseInt(clean.slice(2, 4), 16);
        if (b) b.value = parseInt(clean.slice(4, 6), 16);
    }
}

function readRgbInputs()
{
    const clamp255 = v => Math.max(0, Math.min(255, Number(v) || 0));
    const r = clamp255(byId("filamentColorR")?.value);
    const g = clamp255(byId("filamentColorG")?.value);
    const b = clamp255(byId("filamentColorB")?.value);

    return [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function populateBrandSelect()
{
    if (!filamentBrandSelect)
        return;

    filamentBrandSelect.innerHTML = "";

    for (const label of ["Select Brand", ...FILAMENT_BRANDS, OTHER_OPTION])
    {
        const opt = document.createElement("option");
        opt.value = label === "Select Brand" ? "" : label;
        opt.textContent = label;
        filamentBrandSelect.appendChild(opt);
    }
}

function populateMaterialSelect(brand)
{
    if (!filamentMaterialSelect)
        return;

    filamentMaterialSelect.innerHTML = "";

    if (!brand)
    {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Select Brand First";
        filamentMaterialSelect.appendChild(opt);
        filamentMaterialSelect.disabled = true;
        return;
    }

    filamentMaterialSelect.disabled = false;

    const list = FILAMENT_MATERIALS[brand] || FILAMENT_MATERIALS["Generic"];

    for (const label of ["Select Type", ...list, OTHER_OPTION])
    {
        const opt = document.createElement("option");
        opt.value = label === "Select Type" ? "" : label;
        opt.textContent = label;
        filamentMaterialSelect.appendChild(opt);
    }
}

// Non-null while the modal is editing an existing library entry rather
// than adding a new one.
let editingFilamentId = null;

// Selects the option matching `value` if the list has it, otherwise falls
// back to the "Other..." escape hatch with the value typed into its
// companion text input - so an entry added before these dropdowns existed
// (or one whose brand simply isn't in Bambu's list, e.g. Azure Film) still
// round-trips through the edit form unchanged.
function selectOrOther(select, value, customWrap, customInput)
{
    const has = [...select.options].some(o => o.value === value);

    select.value = has ? value : (value ? OTHER_OPTION : "");

    const useOther = !has && !!value;

    if (customWrap) customWrap.hidden = !useOther;
    if (customInput) customInput.value = useOther ? value : "";
}

function openFilamentModal(filamentId)
{
    if (!filamentModal)
        return;

    const entry = filamentId
        ? filamentLibrary.filaments.find(f => f.id === filamentId)
        : null;

    editingFilamentId = entry ? entry.id : null;

    filamentAddForm.reset();
    populateBrandSelect();
    populateMaterialSelect("");
    applyFilamentColor("FFFFFF");

    if (filamentColorPicker) filamentColorPicker.hidden = true;
    if (filamentBrandCustomWrap) filamentBrandCustomWrap.hidden = true;
    if (filamentMaterialCustomWrap) filamentMaterialCustomWrap.hidden = true;

    // Spool weights are managed per-spool on the entry's own rows (each
    // spool has its own editable remaining/total there), so the weight
    // inputs only make sense when creating a brand new entry - editing
    // them here would silently do nothing.
    const weightBlock = byId("filamentWeightBlock");

    if (weightBlock) weightBlock.hidden = !!entry;

    setText("filamentModalTitle", entry ? "Edit Filament" : "+ Add Filament");
    setText("filamentNoteCount", "0/50");

    const submitBtn = filamentAddForm.querySelector("button[type=submit]");
    if (submitBtn) submitBtn.textContent = entry ? "Save" : "Add";

    if (entry)
    {
        selectOrOther(filamentBrandSelect, entry.brand || "", filamentBrandCustomWrap, byId("filamentBrandCustom"));

        const brandForList = filamentBrandSelect.value === OTHER_OPTION ? "Generic" : filamentBrandSelect.value;
        populateMaterialSelect(brandForList || "Generic");

        selectOrOther(filamentMaterialSelect, entry.variant || entry.material || "",
                      filamentMaterialCustomWrap, byId("filamentMaterialCustom"));

        byId("filamentColorName").value = entry.color || "";
        applyFilamentColor(entry.colorHex || "FFFFFF");

        const stockCheckEl = byId("filamentStockCheck");
        if (stockCheckEl) stockCheckEl.checked = !!entry.stock;

        if (filamentNoteInput)
        {
            filamentNoteInput.value = entry.note || "";
            setText("filamentNoteCount", `${filamentNoteInput.value.length}/50`);
        }
    }

    filamentModal.hidden = false;
}

function closeFilamentModal()
{
    if (filamentModal)
        filamentModal.hidden = true;
}

// Filament tab: search box + reset link. Pure view state, persisted via
// saveFilamentViewState() (see its own comment) so it survives closing
// the tab or reloading the page - both otherwise just re-run
// renderFilamentLibrary() against the data already in memory.
const filamentFilterSearchInput = byId("filamentFilterSearch");

if (filamentFilterSearchInput)
{
    // Restore whatever was typed last session - loadFilamentViewState()
    // already ran (it only touches the state object), this is the first
    // point the actual <input> element exists to reflect it in.
    filamentFilterSearchInput.value = filamentFilterState.search;

    filamentFilterSearchInput.addEventListener("input", () =>
    {
        filamentFilterState.search = filamentFilterSearchInput.value.trim().toLowerCase();
        saveFilamentViewState();
        renderFilamentLibrary();
    });
}

byId("filamentFilterReset")?.addEventListener("click", () =>
{
    filamentFilterState.search = "";
    filamentFilterState.materials.clear();
    filamentFilterState.brands.clear();
    filamentFilterState.colors.clear();
    filamentFilterState.diameters.clear();
    filamentFilterState.status = "all";

    if (filamentFilterSearchInput)
        filamentFilterSearchInput.value = "";

    saveFilamentViewState();
    renderFilamentLibrary();
});

// Filament tab: Sort control. Multi-key (Brand / Color / Weight),
// direction radio, reset. Applied in renderFilamentLibrary AFTER the
// filters, so it always sorts only the currently-visible set.
const filamentSortBtn = byId("filamentSortBtn");
const filamentSortMenu = byId("filamentSortMenu");

function refreshFilamentSortBtn()
{
    if (filamentSortBtn)
        filamentSortBtn.classList.toggle("hasSort", filamentSortState.keys.length > 0);
}

function closeFilamentSortMenu()
{
    if (filamentSortMenu && !filamentSortMenu.hidden)
    {
        filamentSortMenu.hidden = true;
        filamentSortBtn?.setAttribute("aria-expanded", "false");
    }
}

if (filamentSortBtn && filamentSortMenu)
{
    // Restore last session's sort selection into the (static HTML)
    // checkboxes/radios - loadFilamentViewState() already populated
    // filamentSortState itself, this is the first point the actual
    // <input> elements exist to reflect it in.
    filamentSortMenu.querySelectorAll("input[data-sort-key]").forEach(cb =>
    {
        cb.checked = filamentSortState.keys.includes(cb.getAttribute("data-sort-key"));
    });
    const savedDirInput = filamentSortMenu.querySelector(`input[name=filamentSortDir][value="${filamentSortState.dir}"]`);
    if (savedDirInput) savedDirInput.checked = true;
    refreshFilamentSortBtn();

    filamentSortBtn.addEventListener("click", (e) =>
    {
        e.stopPropagation();
        const willOpen = filamentSortMenu.hidden;
        filamentSortMenu.hidden = !willOpen;
        filamentSortBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    filamentSortMenu.addEventListener("click", (e) => e.stopPropagation());

    filamentSortMenu.querySelectorAll("input[data-sort-key]").forEach(cb =>
    {
        cb.addEventListener("change", () =>
        {
            const key = cb.getAttribute("data-sort-key");

            if (cb.checked)
            {
                if (!filamentSortState.keys.includes(key))
                    filamentSortState.keys.push(key);
            }
            else
            {
                filamentSortState.keys = filamentSortState.keys.filter(k => k !== key);
            }

            refreshFilamentSortBtn();
            saveFilamentViewState();
            renderFilamentLibrary();
        });
    });

    filamentSortMenu.querySelectorAll("input[name=filamentSortDir]").forEach(rb =>
    {
        rb.addEventListener("change", () =>
        {
            if (!rb.checked)
                return;

            filamentSortState.dir = rb.value === "desc" ? "desc" : "asc";
            saveFilamentViewState();
            renderFilamentLibrary();
        });
    });

    byId("filamentSortReset")?.addEventListener("click", () =>
    {
        filamentSortState.keys = [];
        filamentSortState.dir = "asc";

        filamentSortMenu.querySelectorAll("input[data-sort-key]").forEach(cb => { cb.checked = false; });
        const asc = filamentSortMenu.querySelector("input[name=filamentSortDir][value=asc]");
        if (asc) asc.checked = true;

        refreshFilamentSortBtn();
        saveFilamentViewState();
        renderFilamentLibrary();
    });

    document.addEventListener("click", (e) =>
    {
        if (filamentSortMenu.hidden) return;
        if (filamentSortMenu.contains(e.target)) return;
        if (e.target.closest && e.target.closest("#filamentSortBtn")) return;
        closeFilamentSortMenu();
    });

    document.addEventListener("keydown", (e) =>
    {
        if (e.key === "Escape") closeFilamentSortMenu();
    });
}

// Filament tab: the Filters panel is a plain always-open column on
// desktop, but on the stacked (<=1200px) layout it starts collapsed and
// the header toggles it - so the spool list isn't pushed a screenful
// down. Desktop stays untouched: the header is inert and always expanded.
const filamentFiltersPanel = byId("filamentFiltersPanel");
const filamentFiltersToggle = byId("filamentFiltersToggle");
const filamentFiltersMQ = window.matchMedia ? window.matchMedia("(max-width: 1200px)") : null;

function syncFilamentFiltersDefault()
{
    if (!filamentFiltersPanel)
        return;

    const stacked = filamentFiltersMQ ? filamentFiltersMQ.matches : false;
    filamentFiltersPanel.classList.toggle("is-collapsed", stacked);
    filamentFiltersToggle?.setAttribute("aria-expanded", stacked ? "false" : "true");
}

if (filamentFiltersToggle && filamentFiltersPanel)
{
    syncFilamentFiltersDefault();

    if (filamentFiltersMQ)
    {
        const onMQ = () => syncFilamentFiltersDefault();
        if (filamentFiltersMQ.addEventListener) filamentFiltersMQ.addEventListener("change", onMQ);
        else if (filamentFiltersMQ.addListener) filamentFiltersMQ.addListener(onMQ);
    }

    const toggleFilters = (e) =>
    {
        // Desktop: header does nothing. Also ignore clicks on the Reset
        // button living inside the header.
        if (filamentFiltersMQ && !filamentFiltersMQ.matches) return;
        if (e.target.closest && e.target.closest("#filamentFilterReset")) return;

        const collapsed = filamentFiltersPanel.classList.toggle("is-collapsed");
        filamentFiltersToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    };

    filamentFiltersToggle.addEventListener("click", toggleFilters);
    filamentFiltersToggle.addEventListener("keydown", (e) =>
    {
        if (e.target.closest && e.target.closest("#filamentFilterReset")) return;
        if (e.key === "Enter" || e.key === " ")
        {
            e.preventDefault();
            toggleFilters(e);
        }
    });
}

if (filamentAddToggle && filamentModal)
{
    filamentAddToggle.addEventListener("click", openFilamentModal);
    byId("filamentModalClose")?.addEventListener("click", closeFilamentModal);
    byId("filamentCancel")?.addEventListener("click", closeFilamentModal);

    // Click the dark backdrop (but not the card itself) to dismiss.
    filamentModal.addEventListener("click", (e) =>
    {
        if (e.target === filamentModal)
            closeFilamentModal();
    });

    document.addEventListener("keydown", (e) =>
    {
        if (e.key === "Escape" && !filamentModal.hidden)
            closeFilamentModal();
    });

    filamentBrandSelect?.addEventListener("change", () =>
    {
        const brand = filamentBrandSelect.value;
        const isOther = brand === OTHER_OPTION;

        if (filamentBrandCustomWrap) filamentBrandCustomWrap.hidden = !isOther;

        populateMaterialSelect(isOther ? "Generic" : brand);

        if (filamentMaterialCustomWrap) filamentMaterialCustomWrap.hidden = true;
    });

    filamentMaterialSelect?.addEventListener("change", () =>
    {
        if (filamentMaterialCustomWrap)
            filamentMaterialCustomWrap.hidden = filamentMaterialSelect.value !== OTHER_OPTION;
    });

    // Quick pick for clear filament: transparent spools have no real colour,
    // so the family is recognised by the NAME (see filamentColorFamily) -
    // this just fills in that name plus a pale clear-looking hex.
    byId("filamentPresetTransparent")?.addEventListener("click", () =>
    {
        byId("filamentColorName").value = "Transparent";
        applyFilamentColor("D6E4EA");
    });

    filamentColorChip?.addEventListener("click", () =>
    {
        if (filamentColorPicker)
            filamentColorPicker.hidden = !filamentColorPicker.hidden;
    });

    filamentColorNative?.addEventListener("input", () => applyFilamentColor(filamentColorNative.value, "native"));
    filamentColorHexInput?.addEventListener("input", () => applyFilamentColor(filamentColorHexInput.value, "hex"));

    ["filamentColorR", "filamentColorG", "filamentColorB"].forEach(id =>
    {
        byId(id)?.addEventListener("input", () => applyFilamentColor(readRgbInputs(), "rgb"));
    });

    filamentNoteInput?.addEventListener("input", () =>
    {
        setText("filamentNoteCount", `${filamentNoteInput.value.length}/50`);
    });

    filamentAddForm.addEventListener("submit", (event) =>
    {
        event.preventDefault();

        const brandRaw = filamentBrandSelect.value;
        const brand = brandRaw === OTHER_OPTION
            ? byId("filamentBrandCustom").value.trim()
            : brandRaw;

        const variantRaw = filamentMaterialSelect.value;
        const variant = variantRaw === OTHER_OPTION
            ? byId("filamentMaterialCustom").value.trim()
            : variantRaw;

        const material = baseMaterialOf(variant);
        const color = byId("filamentColorName").value.trim();
        const colorHex = normalizeHex(filamentColorHexInput.value);
        const note = filamentNoteInput.value.trim();
        const isStock = !!byId("filamentStockCheck")?.checked;

        const isEdit = !!editingFilamentId;

        const totalWeight = Number(byId("filamentTotalWeight").value);
        const currentWeight = Number(byId("filamentCurrentWeight").value);

        if (!brand)
        {
            window.alert("Pick a brand first.");
            return;
        }

        if (!variant || !material)
        {
            window.alert("Pick a material type first.");
            return;
        }

        if (!color)
        {
            window.alert("Give the colour a name so you can tell it apart from your other spools.");
            return;
        }

        if (!colorHex)
        {
            window.alert("Colour hex must be 6 hex digits, e.g. 46A8F9.");
            return;
        }

        if (!isEdit && (!Number.isFinite(totalWeight) || totalWeight <= 0))
        {
            window.alert("Total net weight must be greater than 0.");
            return;
        }

        if (!isEdit && (!Number.isFinite(currentWeight) || currentWeight < 0 || currentWeight > totalWeight))
        {
            window.alert("Current net weight must be between 0 and the total net weight.");
            return;
        }

        // Confirmed live: the hex field's own FFFFFF default got left
        // untouched when adding a filament that wasn't actually white,
        // silently storing the wrong color - which then never fuzzy-
        // matches Bambu's real reported color, so it never deducts, ever,
        // for that filament. A real "White" is a legitimate choice too,
        // so this confirms rather than blocks outright.
        if (colorHex === "FFFFFF" && !/white/i.test(color))
        {
            const proceed = window.confirm(
                `Color hex is FFFFFF (white), but the color name is "${color}" - ` +
                "did you forget to set the actual hex? Click Cancel to go back and fix it, " +
                "or OK to save it as white anyway.");

            if (!proceed)
                return;
        }

        // Same fuzzy duplicate check already used for AMS auto-sync (see
        // syncAmsToLibrary's own hasCloseEntry) - that path was protected,
        // this manual form wasn't, so a same-material/near-identical-color
        // entry could be added twice with no warning at all. Two entries
        // this close would also make automatic deduction's "closest match"
        // logic pick between them inconsistently.
        const existingClose = filamentLibrary.filaments.find(f =>
            f.id !== editingFilamentId &&
            f.material.toUpperCase() === material.toUpperCase() &&
            colorDistance((f.colorHex || "").toUpperCase(), colorHex) <= 80);

        if (existingClose)
        {
            const proceed = window.confirm(
                `A similar ${existingClose.material} filament already exists: "${existingClose.color}" ` +
                `(#${existingClose.colorHex}). Add this as a separate entry anyway, or did you mean ` +
                "to use \"New spool\" on the existing one instead? Click Cancel to go back.");

            if (!proceed)
                return;
        }

        const idBeingEdited = editingFilamentId;

        closeFilamentModal();

        // Marketing sub-type ("PLA Matte", "Silk PLA+") - a display detail
        // only, deliberately NOT folded into `material`, which has to stay
        // the base type for deduction matching.
        const storedVariant = variant !== material ? variant : "";

        if (idBeingEdited)
        {
            withFreshLibrary(lib =>
            {
                const f = lib.filaments.find(x => x.id === idBeingEdited);

                if (!f)
                    return;

                f.material = material;
                f.variant = storedVariant;
                f.color = color;
                f.colorHex = colorHex;
                f.brand = brand;
                f.note = note;

                if (isStock)
                    f.stock = true;
                else
                    delete f.stock;
            });

            return;
        }

        withFreshLibrary(lib =>
        {
            lib.filaments.push({
                id: uid(),
                material,
                variant: storedVariant,
                color,
                colorHex,
                brand,
                note,
                ...(isStock ? { stock: true } : {}),
                spools: [{
                    id: uid(),
                    total: totalWeight,
                    remaining: currentWeight,
                    createdAt: new Date().toISOString(),
                }],
            });
        });
    });
}

// ===== MQTT (browser, over Secure WebSockets) =====

let lastMessageAt = 0;
let lastPrinterMessageAt = 0;
let lastPowerMessageAt = 0;
let lastStaleReconnectAt = 0;
const STALE_AFTER_MS = 30000; // SEND_INTERVAL is 5s; 30s silence => treat as offline

// The plug is polled every 10s (POWER_POLL_INTERVAL_MS), so allow a few
// missed rounds before calling it offline.
const POWER_STALE_AFTER_MS = 60000;

// Timers are polled every 60s (timer_client.cpp's own POLL_INTERVAL_MS,
// slower than the power reading above since timers change by human edit,
// not continuously) - a flat 2.5x margin over that interval before calling
// it stale, same reasoning as POWER_STALE_AFTER_MS's margin over its own
// 10s poll.
const TIMER_STALE_AFTER_MS = 150000;

const STALE_RECONNECT_COOLDOWN_MS = 20000;

// The printer monitor (3dprinterinfo, separate device) publishes to a
// subtopic of the room monitor's topic.
const PRINTER_TOPIC = `${BROKER_CONFIG.topic}/printer`;

// Tasmota smart-plug telemetry, relayed onto this subtopic by the master
// project (which polls the plug's own local HTTP status - see master's
// config.h for why the plug can't publish here directly itself).
const POWER_TOPIC = `${BROKER_CONFIG.topic}/power`;

// Retained Tasmota Timer config for the same plug (all 16 slots + the
// global "Enable Timers" switch, one payload) - master polls this
// separately from the power reading above (see master's timer_client.cpp,
// 60s cadence since timers change by human edit, not continuously) and
// republishes it here unmodified, so this shape is exactly Tasmota's own
// `Timers` command response.
const TIMER_STATE_TOPIC = `${BROKER_CONFIG.topic}/power/timers`;

// Retained announcement of the latest available CYD display firmware -
// same topic the display's own on-device update popup already watches
// (Config::MQTT_OTA_VERSION_TOPIC). Subscribing to it here too lets the
// dashboard show its own "Update available" card without needing the
// display to relay anything extra.
const CYD_OTA_VERSION_TOPIC = "ifix/printerroom/jole2026/display_ota_version";

let cydAnnouncedVersion = "";
let cydCurrentVersion = "";
const CYD_UPDATE_DISMISSED_KEY = "cydUpdateDismissedVersionV1";

// Same collision master's own OTA card was confirmed to hit live: this extra
// publish (cloud_publish.cpp, right before CYD disconnects its own MQTT link
// to free a TLS slot for the download) can land in the same second as a
// regular PRINTER_PUBLISH_INTERVAL tick, so data.now alone isn't a reliable
// freshness signal for it. Tracking displayOtaBusy's own transitions
// separately guarantees the start is never swallowed by that collision.
let lastSeenDisplayOtaBusy = false;

const client = mqtt.connect(`wss://${BROKER_CONFIG.host}:${BROKER_CONFIG.port}/mqtt`, {
    username: BROKER_CONFIG.username,
    password: BROKER_CONFIG.password,
    clientId: `dashboard-${Math.random().toString(16).slice(2, 10)}`,
    clean: true,
    reconnectPeriod: 3000,
});

client.on("connect", () =>
{
    setDot("brokerDot", true);
    connectionLog("Connected to broker");

    client.subscribe(BROKER_CONFIG.topic, (err) =>
    {
        if (err)
        {
            setDot("brokerDot", false);
            connectionLog(`Room topic subscribe failed: ${err.message}`);
        }
    });

    // Subscribed separately rather than with a "#" wildcard, so the viewer
    // credential's topic permissions stay explicit and a failure here is
    // clearly attributable to the printer topic alone.
    client.subscribe(PRINTER_TOPIC, (err) =>
    {
        if (err)
            setPrinterOffline(`Subscribe failed: ${err.message}`);
    });

    client.subscribe(POWER_TOPIC, (err) =>
    {
        if (err)
            connectionLog(`Power topic subscribe failed: ${err.message}`);
    });

    client.subscribe(CYD_OTA_VERSION_TOPIC, (err) =>
    {
        if (err)
            connectionLog(`CYD OTA version topic subscribe failed: ${err.message}`);
    });

    client.subscribe(TIMER_STATE_TOPIC, (err) =>
    {
        if (err)
            connectionLog(`Timer topic subscribe failed: ${err.message}`);
    });
});

client.on("reconnect", () =>
{
    setDot("brokerDot", false);
    connectionLog("Reconnecting to broker...");
});

client.on("close", () =>
{
    setDot("brokerDot", false);
    connectionLog("Broker connection closed");
    setOffline();
});

client.on("error", (err) =>
{
    setDot("brokerDot", false);
    connectionLog(`Broker error: ${(err && err.message) || String(err)}`);
});

// Both devices publish with retain=true on every message, not just the
// first - so the MQTT retain flag can't tell a genuinely fresh publish
// apart from the same old snapshot getting redelivered, which happens on
// every (re)subscribe. That includes mqtt.js's own automatic reconnect
// after any transient WebSocket drop, which happens far more often than
// an actual device outage on a tab left open a while. Blindly stamping
// lastMessageAt/lastPrinterMessageAt on every "message" event meant each
// of those reconnects "refreshed" the staleness clock with stale data,
// masking a genuinely offline device indefinitely - the status dots could
// stay green forever even with zero real data since the device went dark.
// Only count it as fresh if the device's own reported clock actually
// moved since the last message seen.
let lastSeenUptime = null;
let lastSeenPrinterNow = null;

// The OTA-start publish (ota_manager.cpp's otaLoop()) fires within the same
// loop() iteration as a regular SEND_INTERVAL tick can land in - both then
// carry the same integer-second uptime (millis()/1000 granularity), so the
// uptime-only freshness check above silently drops the one message that
// matters most: confirmed live, the busy=true/"Starting" publish arrived
// with an identical uptime to the periodic publish just before it and was
// discarded, never opening the card. Tracking otaBusy's own transitions
// separately guarantees a start/stop is never swallowed by that collision.
let lastSeenOtaBusy = false;

client.on("message", (topic, payload) =>
{
    if (topic === CYD_OTA_VERSION_TOPIC)
    {
        try
        {
            const data = JSON.parse(payload.toString());
            cydAnnouncedVersion = String(data.version || "");
            updateCydUpdateCard();
        }
        catch (err)
        {
            connectionLog(`Bad payload on CYD OTA version topic: ${err.message}`);
        }

        return;
    }

    if (topic === POWER_TOPIC)
    {
        try
        {
            updatePower(JSON.parse(payload.toString()));
        }
        catch (err)
        {
            connectionLog(`Bad payload on power topic: ${err.message}`);
        }

        return;
    }

    if (topic === TIMER_STATE_TOPIC)
    {
        try
        {
            updateTimers(JSON.parse(payload.toString()));
        }
        catch (err)
        {
            connectionLog(`Bad payload on timer topic: ${err.message}`);
        }

        return;
    }

    if (topic === PRINTER_TOPIC)
    {
        try
        {
            const data = JSON.parse(payload.toString());
            const displayOtaBusyChanged = Boolean(data.displayOtaBusy) !== lastSeenDisplayOtaBusy;
            const isFresh = data.now !== lastSeenPrinterNow || displayOtaBusyChanged;

            if (isFresh)
            {
                lastSeenPrinterNow = data.now;
                lastSeenDisplayOtaBusy = Boolean(data.displayOtaBusy);
                lastPrinterMessageAt = Date.now();
                updatePrinter(data);
                updateCydOtaProgressCard(data);
            }

            // A stale redelivery has nothing new to show - previously this
            // still called updatePrinter(data), repainting the display
            // from that old payload's own content (e.g. "IDLE" from
            // whatever gcode_state it last legitimately reported) even
            // though the staleness watchdog's dots had already gone red.
            // Leaving the "gone stale" display entirely to that watchdog
            // (setPrinterOffline, below) keeps the two from fighting.
        }
        catch (err)
        {
            setPrinterOffline(`Bad payload: ${err.message}`);
        }

        return;
    }

    try
    {
        const data = JSON.parse(payload.toString());
        const otaBusyChanged = Boolean(data.otaBusy) !== lastSeenOtaBusy;
        const isFresh = data.uptime !== lastSeenUptime || otaBusyChanged;

        if (isFresh)
        {
            lastSeenUptime = data.uptime;
            lastSeenOtaBusy = Boolean(data.otaBusy);
            lastMessageAt = Date.now();
            updateStatus(data);
        }
    }
    catch (err)
    {
        connectionLog(`Bad payload on room topic: ${err.message}`);
        setOffline();
    }
});

setOffline();
setPrinterOffline("Waiting for the printer monitor...");
setTimersOffline("Waiting for timer data...");

setInterval(() =>
{
    if (lastMessageAt && Date.now() - lastMessageAt > STALE_AFTER_MS)
    {
        const silentFor = Math.round((Date.now() - lastMessageAt) / 1000);
        connectionLog(`Room data stale - ${silentFor}s since last message (client.connected=${client.connected})`);
        setOffline();

        // A rebooted device and a still-red dashboard together means the
        // device's connection to the broker was never the problem - this
        // tab's own WebSocket died silently (no close/error event fired,
        // mqtt.js's `connected` flag still reads true) without ever being
        // backgrounded, so the visibilitychange handler below - the only
        // place that previously forced a reconnect - never ran. This
        // covers the same zombie-connection recovery for a tab that's
        // been sitting in the foreground the whole time. Cooldown-gated
        // so a still-recovering connection doesn't get torn down again
        // every 5s while it's mid-reconnect.
        if (Date.now() - lastStaleReconnectAt > STALE_RECONNECT_COOLDOWN_MS)
        {
            lastStaleReconnectAt = Date.now();
            connectionLog(`Forcing reconnect after ${silentFor}s of silence`);
            setDot("brokerDot", false);
            client.end(true, {}, () => client.reconnect());
        }
    }

    if (lastPrinterMessageAt && Date.now() - lastPrinterMessageAt > STALE_AFTER_MS)
        setPrinterOffline("Printer monitor has not published in over 30s");

    // Backstop for the case master's own offline marker can't reach us -
    // if master itself is down, nobody is left to publish anything, so the
    // last good reading would otherwise sit there looking live.
    if (lastPowerMessageAt && Date.now() - lastPowerMessageAt > POWER_STALE_AFTER_MS)
        setPowerOffline("No power reading in over a minute.");

    if (lastTimerMessageAt && Date.now() - lastTimerMessageAt > TIMER_STALE_AFTER_MS)
        setTimersOffline("No timer data in over 2.5 minutes.");
}, 5000);

// ===== Tabs =====

const TABS = ["room", "printer", "filament", "power"];
const ACTIVE_TAB_STORAGE_KEY = "activeTabV1";

function selectTab(name)
{
    // Remembered so a refresh (or the browser restoring the page) comes
    // back to the tab that was open instead of always snapping to Room.
    try
    {
        localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, name);
    }
    catch (err)
    {
        // Storage disabled (private browsing) - tab just won't persist.
    }

    TABS.forEach(t =>
    {
        const btn = byId(`tabBtn-${t}`);
        const panel = byId(`tab-${t}`);
        const isActive = (t === name);

        if (btn)
        {
            btn.classList.toggle("active", isActive);
            btn.setAttribute("aria-selected", isActive ? "true" : "false");
        }

        if (panel)
        {
            if (isActive)
                panel.removeAttribute("hidden");
            else
                panel.setAttribute("hidden", "");
        }
    });

    // The chart canvas reads getBoundingClientRect() to size itself, which
    // returns 0x0 while its tab is hidden - redraw once the Power tab
    // actually becomes visible so it picks up its real size. Also refresh
    // the History card here so switching TO the tab is always current -
    // see the periodic refresh below for staying current while already ON it.
    if (name === "power")
    {
        schedulePowerChartDraw();
        loadPowerHistoryCard();
    }

    // Rebuild the library and the AMS Lite / External views from the data
    // already in memory when the tab is opened - both are otherwise only
    // refreshed on their own triggers (a library edit, a printer MQTT tick)
    // which may not have fired since this tab was last hidden.
    if (name === "filament")
    {
        renderFilamentLibrary();
        renderFilamentAmsPanels(lastAmsTrays, lastAmsTrayNow);
    }
}

// Per-print energy can appear at any moment - right after print_watch.py
// detects a FINISH, not on a fixed hourly cadence like the old day-rollup
// this replaced (see energy-per-print's own comment). Staying on the
// Power tab across a print finishing would otherwise show a stale "not
// tracked" until switching away and back - confirmed live 2026-09-17/18,
// a print's real 0.237 kWh sat unseen because nothing re-fetched
// /api/power-per-print while the tab was already open. Gated to only run
// while the tab is actually visible, and re-reads only TODAY's day record
// (see powerHistoryCache) - 2 KV reads per minute regardless of period.
setInterval(() =>
{
    const panel = byId("tab-power");

    if (panel && !panel.hasAttribute("hidden"))
        loadPowerHistoryCard({ todayOnly: true });
}, 60000);

TABS.forEach(t =>
{
    const btn = byId(`tabBtn-${t}`);

    if (btn)
        btn.addEventListener("click", () => selectTab(t));
});

// Restore the last-open tab. Validated against TABS rather than trusted
// outright, so a stale value from an older build (or a hand-edited one)
// can't leave every panel hidden.
try
{
    const savedTab = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);

    if (savedTab && TABS.includes(savedTab) && savedTab !== "room")
        selectTab(savedTab);
}
catch (err)
{
    // Storage unavailable - stay on the default tab.
}

const logoutBtn = byId("logoutBtn");

if (logoutBtn)
{
    logoutBtn.addEventListener("click", async () =>
    {
        try
        {
            await fetch("/api/logout", { method: "POST" });
        }
        finally
        {
            window.location.href = "/login.html";
        }
    });
}

// Mobile browsers (and backgrounded desktop tabs) suspend long-lived
// WebSocket connections without necessarily firing a "close" event - the
// page just goes quiet. mqtt.js's own reconnectPeriod doesn't help if the
// tab itself was frozen. Force a fresh connection whenever the tab becomes
// visible again, rather than trusting whatever state it was left in.
document.addEventListener("visibilitychange", () =>
{
    if (document.visibilityState !== "visible")
        return;

    const silentFor = lastMessageAt ? Math.round((Date.now() - lastMessageAt) / 1000) : null;
    connectionLog(`Tab visible again (client.connected=${client.connected}, ${silentFor === null ? "no messages yet" : silentFor + "s since last message"})`);

    // mqtt.js's own `connected` flag can still read true even when a
    // backgrounded tab's connection has effectively died (the browser
    // throttled it enough that neither side noticed the drop) - trusting
    // that flag here is what let this go stale until a full page reload.
    // client.reconnect() alone turned out not to be enough to recover that
    // case reliably (still seen going stale after it) - forcing a hard
    // end() first guarantees a clean break regardless of what the
    // `connected` flag currently claims, rather than relying on
    // reconnect()'s own judgment of whether one is needed.
    //
    // But this was previously unconditional - firing the same disruptive
    // teardown+reconnect on every single visibility change, even ones
    // where a message had arrived a second or two earlier (confirmed live:
    // "0s since last message" logged right before a forced reconnect).
    // That's not a backgrounded-tab recovery, it's just churn - and on
    // mobile, where the OS suspends/resumes background tabs frequently,
    // it produced exactly the rapid-fire reconnect clusters seen in the
    // Connection Log. Only force it when there's actual evidence of
    // staleness (same threshold as the periodic watchdog); a connection
    // that was fine a few seconds ago doesn't need tearing down.
    if (silentFor === null || silentFor > STALE_AFTER_MS / 1000)
    {
        setDot("brokerDot", false);
        client.end(true, {}, () => client.reconnect());
    }
});

const bootInfoToggle = byId("bootInfoToggle");
const bootInfoPanel = byId("bootInfoPanel");

if (bootInfoToggle && bootInfoPanel)
{
    bootInfoToggle.addEventListener("click", () =>
    {
        const hidden = bootInfoPanel.hasAttribute("hidden");

        if (hidden)
            bootInfoPanel.removeAttribute("hidden");
        else
            bootInfoPanel.setAttribute("hidden", "");

        bootInfoToggle.textContent = hidden ? "Hide" : "History";
    });
}

// Mirrors CYD's own on-device popup logic (ui.cpp's _lastCheckedVersion
// comparison): shows whenever the announced version differs from what the
// display is actually running, dismissible per-version via "Later" so it
// doesn't re-nag every reload for the same already-seen announcement, but
// comes back the moment a NEWER version is announced.
// busyOverride lets updatePrinter(data) pass the live displayOtaBusy flag
// straight through without a second lookup; callers with no fresher value
// on hand (e.g. the CYD_OTA_VERSION_TOPIC handler, which only carries a
// version string) can omit it and fall back to the last value seen via
// updateCydOtaProgressCard().
let cydOtaBusyKnown = false;

function updateCydUpdateCard(busyOverride)
{
    const card = byId("cydUpdateCard");

    if (!card || !cydAnnouncedVersion || !cydCurrentVersion)
        return;

    const busy = busyOverride !== undefined ? busyOverride : cydOtaBusyKnown;

    // Update Now/Later would be misleading (or actively confusing) to show
    // while an update this card itself kicked off is already running -
    // the progress card below is the one telling the truth at that point.
    if (busy)
    {
        card.hidden = true;
        return;
    }

    const upToDate = cydAnnouncedVersion === cydCurrentVersion;

    let dismissedVersion = null;
    try { dismissedVersion = localStorage.getItem(CYD_UPDATE_DISMISSED_KEY); } catch (err) { /* private browsing */ }

    if (upToDate || dismissedVersion === cydAnnouncedVersion)
    {
        card.hidden = true;
        return;
    }

    card.hidden = false;
    setText("cydUpdateVersion", cydAnnouncedVersion);
}

// Unlike master's own OTA card, there's no live percentage to show here:
// otaDownloadAndFlash() (network/ota_downloader.cpp) disconnects THIS
// board's MQTT link before it starts downloading, to free a TLS slot -
// this board can't hold Bambu Cloud + HiveMQ + the GitHub download open
// simultaneously (mbedTLS out-of-memory, see config.h). displayOtaBusy is
// a single before/after signal, not a progress stream, so the bar is
// deliberately indeterminate (see the .bar.indeterminate CSS) rather than
// pretending to track real bytes transferred.
function updateCydOtaProgressCard(data)
{
    const card = byId("cydOtaProgressCard");

    if (!card)
        return;

    cydOtaBusyKnown = Boolean(data.displayOtaBusy);

    if (!cydOtaBusyKnown)
    {
        card.hidden = true;
        return;
    }

    card.hidden = false;
}

const cydUpdateNowBtn = byId("cydUpdateNowBtn");
const cydUpdateLaterBtn = byId("cydUpdateLaterBtn");

if (cydUpdateNowBtn)
{
    cydUpdateNowBtn.addEventListener("click", async () =>
    {
        if (!window.confirm(`Update the printer reader to version ${cydAnnouncedVersion}? It restarts when the flash is done and is offline for a minute or two.`))
            return;

        const resultEl = byId("cydUpdateResult");

        cydUpdateNowBtn.disabled = true;
        resultEl.textContent = "Publishing command...";

        try
        {
            const res = await fetch("/api/trigger-cyd-ota", { method: "POST" });
            const data = await res.json();

            resultEl.textContent = res.ok
                ? data.message
                : `Error: ${data.error || res.statusText}`;
        }
        catch (err)
        {
            resultEl.textContent = `Request failed: ${err.message}`;
        }
        finally
        {
            cydUpdateNowBtn.disabled = false;
        }
    });
}

if (cydUpdateLaterBtn)
{
    cydUpdateLaterBtn.addEventListener("click", () =>
    {
        try { localStorage.setItem(CYD_UPDATE_DISMISSED_KEY, cydAnnouncedVersion); } catch (err) { /* private browsing */ }
        updateCydUpdateCard();
    });
}

const printerBootInfoToggle = byId("printerBootInfoToggle");
const printerBootInfoPanel = byId("printerBootInfoPanel");

if (printerBootInfoToggle && printerBootInfoPanel)
{
    printerBootInfoToggle.addEventListener("click", () =>
    {
        const hidden = printerBootInfoPanel.hasAttribute("hidden");

        if (hidden)
            printerBootInfoPanel.removeAttribute("hidden");
        else
            printerBootInfoPanel.setAttribute("hidden", "");

        printerBootInfoToggle.textContent = hidden ? "Hide" : "History";
    });
}

const otaTriggerToggle = byId("otaTriggerToggle");
const otaTriggerPanel = byId("otaTriggerPanel");

if (otaTriggerToggle && otaTriggerPanel)
{
    otaTriggerToggle.addEventListener("click", () =>
    {
        const hidden = otaTriggerPanel.hasAttribute("hidden");

        if (hidden)
            otaTriggerPanel.removeAttribute("hidden");
        else
            otaTriggerPanel.setAttribute("hidden", "");

        otaTriggerToggle.textContent = hidden ? "Hide" : "Update";
    });
}

const systemEventsToggle = byId("systemEventsToggle");
const systemEventsPanel = byId("systemEventsPanel");

if (systemEventsToggle && systemEventsPanel)
{
    systemEventsToggle.addEventListener("click", () =>
    {
        const hidden = systemEventsPanel.hasAttribute("hidden");

        if (hidden)
            systemEventsPanel.removeAttribute("hidden");
        else
            systemEventsPanel.setAttribute("hidden", "");

        systemEventsToggle.textContent = hidden ? "Hide" : "Events";
    });
}

const connectionLogToggle = byId("connectionLogToggle");
const connectionLogPanel = byId("connectionLogPanel");

if (connectionLogToggle && connectionLogPanel)
{
    connectionLogToggle.addEventListener("click", () =>
    {
        const hidden = connectionLogPanel.hasAttribute("hidden");

        if (hidden)
            connectionLogPanel.removeAttribute("hidden");
        else
            connectionLogPanel.setAttribute("hidden", "");

        connectionLogToggle.textContent = hidden ? "Hide" : "Connection Log";
    });
}

const otaTriggerForm = byId("otaTriggerForm");

if (otaTriggerForm)
{
    otaTriggerForm.addEventListener("submit", async (event) =>
    {
        event.preventDefault();

        const resultEl = byId("otaTriggerResult");
        const submitBtn = otaTriggerForm.querySelector("button[type=submit]");

        submitBtn.disabled = true;
        resultEl.textContent = "Publishing command...";

        try
        {
            const res = await fetch("/api/trigger-ota", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    firmwareUrl: byId("otaUrl").value,
                    authHeader: byId("otaAuthHeader").value,
                    acceptHeader: byId("otaAcceptHeader").value,
                }),
            });

            const data = await res.json();

            resultEl.textContent = res.ok
                ? data.message
                : `Error: ${data.error || res.statusText}`;
        }
        catch (err)
        {
            resultEl.textContent = `Request failed: ${err.message}`;
        }
        finally
        {
            submitBtn.disabled = false;
        }
    });
}

const rebootBtn = byId("rebootBtn");

if (rebootBtn)
{
    rebootBtn.addEventListener("click", async () =>
    {
        if (!window.confirm("Reboot the master now? It'll drop offline for a few seconds."))
            return;

        const resultEl = byId("rebootResult");

        rebootBtn.disabled = true;
        resultEl.textContent = "Publishing command...";

        try
        {
            const res = await fetch("/api/trigger-reboot", { method: "POST" });
            const data = await res.json();

            resultEl.textContent = res.ok
                ? data.message
                : `Error: ${data.error || res.statusText}`;
        }
        catch (err)
        {
            resultEl.textContent = `Request failed: ${err.message}`;
        }
        finally
        {
            rebootBtn.disabled = false;
        }
    });
}

// ON / OFF switches of the Plug Control card (one button per state, the active one shows the reported relay state).
function setRelayButtons(state)
{
    const onBtn = byId("powerOnBtn");
    const offBtn = byId("powerOffBtn");

    if (!onBtn || !offBtn)
        return;

    const known = state === "ON" || state === "OFF";

    onBtn.disabled = !known;
    offBtn.disabled = !known;
    onBtn.classList.toggle("active", state === "ON");
    offBtn.classList.toggle("active", state === "OFF");
}

async function sendRelayState(nextState)
{
    // Already in that state: nothing to send (the button of the current state just stays lit).
    if ((nextState === "On" ? "ON" : "OFF") === lastRelayState)
        return;

    let confirmMsg = `Turn the plug ${nextState.toUpperCase()}?`;

    if (nextState === "Off" && printerIsRunning)
        confirmMsg = "A print is currently RUNNING - turning the plug off will cut power to the printer immediately and ruin the print. Are you sure?";

    if (!window.confirm(confirmMsg))
        return;

    const resultEl = byId("powerToggleResult");
    const onBtn = byId("powerOnBtn");
    const offBtn = byId("powerOffBtn");

    if (onBtn) onBtn.disabled = true;
    if (offBtn) offBtn.disabled = true;
    resultEl.textContent = "Publishing command...";

    try
    {
        const res = await fetch("/api/trigger-power", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state: nextState }),
        });
        const data = await res.json();

        resultEl.textContent = res.ok
            ? data.message
            : `Error: ${data.error || res.statusText}`;
    }
    catch (err)
    {
        resultEl.textContent = `Request failed: ${err.message}`;
    }
    finally
    {
        // The lit button only flips once the device's next poll reports the new relayState back through
        // updatePower() - powerClientSetState forces that poll right away, so it is a ~1s wait in practice.
        setRelayButtons(lastRelayState);
        setTimeout(loadAutoOffCountdown, 4000);
    }
}

const powerOnBtn = byId("powerOnBtn");
const powerOffBtn = byId("powerOffBtn");

if (powerOnBtn) powerOnBtn.addEventListener("click", () => sendRelayState("On"));
if (powerOffBtn) powerOffBtn.addEventListener("click", () => sendRelayState("Off"));

const timerGlobalToggleBtn = byId("timerGlobalToggleBtn");

if (timerGlobalToggleBtn)
{
    timerGlobalToggleBtn.addEventListener("click", async () =>
    {
        // Same "send the opposite of the last REPORTED state" reasoning as
        // the plug relay toggle above.
        const nextEnabled = !(timerState && timerState.Timers === "ON");
        const resultEl = byId("timerGlobalResult");

        timerGlobalToggleBtn.disabled = true;
        resultEl.textContent = "Publishing command...";

        try
        {
            const res = await fetch("/api/trigger-timer-set", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ enabled: nextEnabled }),
            });
            const data = await res.json();

            resultEl.textContent = res.ok
                ? data.message
                : `Error: ${data.error || res.statusText}`;
        }
        catch (err)
        {
            resultEl.textContent = `Request failed: ${err.message}`;
        }
        finally
        {
            timerGlobalToggleBtn.disabled = false;
        }
    });
}

// ===== Auto power-off when idle =====
// Config lives server-side (see functions/api/auto-off-config.js); the
// actual idle-timeout check and power-off happen in cron-worker every 2
// minutes, not here - this is just the settings UI. Counts FINISH,
// FAILED, or IDLE as idle-eligible (never PAUSE/PREPARE) - see
// printer-watch-state.js's idleSince comment for why literal IDLE alone
// isn't enough (confirmed live: the raw gcode_state never actually
// reaches "IDLE" after a normal finish on this printer).

async function loadAutoOffConfig()
{
    const stateEl = byId("autoOffState");
    const enableEl = byId("autoOffEnable");
    const valueEl = byId("autoOffValue");
    const unitEl = byId("autoOffUnit");

    if (!enableEl || !valueEl || !unitEl)
        return;

    try
    {
        const res = await fetch("/api/auto-off-config");

        if (!res.ok)
            return;

        const config = await res.json();

        enableEl.checked = !!config.enabled;

        // Stored in minutes - show as whole hours when it divides evenly
        // and is at least 60, otherwise minutes, matching how someone
        // would naturally have entered it.
        if (config.idleMinutes >= 60 && config.idleMinutes % 60 === 0)
        {
            valueEl.value = config.idleMinutes / 60;
            unitEl.value = "hours";
        }
        else
        {
            valueEl.value = config.idleMinutes;
            unitEl.value = "minutes";
        }

        if (stateEl)
        {
            stateEl.textContent = config.enabled
                ? `ON (after ${config.idleMinutes >= 60 && config.idleMinutes % 60 === 0 ? config.idleMinutes / 60 + "h" : config.idleMinutes + "m"} idle)`
                : "OFF";
        }
    }
    catch (err)
    {
        console.log("auto-off-config fetch failed", err);
    }
}

loadAutoOffConfig();

// Countdown to the auto power-off on the Plug Control card. The server works the moment out (see
// functions/api/auto-off-countdown.js); here it is only ticked down every second and re-fetched every 30 s.
let autoOffCountdown = null;

async function loadAutoOffCountdown()
{
    try
    {
        const res = await fetch("/api/auto-off-countdown");

        if (!res.ok)
            return;

        const data = await res.json();
        data.skewMs = Date.parse(data.serverNow) - Date.now();   // server clock vs this browser's clock
        autoOffCountdown = data;
        renderAutoOffCountdown();
    }
    catch (err)
    {
        console.log("auto-off-countdown fetch failed", err);
    }
}

function renderAutoOffCountdown()
{
    const valueEl = byId("powerCountdown");
    const noteEl = byId("powerCountdownNote");

    if (!valueEl || !noteEl)
        return;

    const c = autoOffCountdown;
    let value = "--";
    let note = "";

    if (c && c.status === "disabled")
        note = "Auto power-off is switched off (set it under Timers)";
    else if (c && c.status === "relay_off")
        note = "Plug is off";
    else if (c && c.status === "printer_busy")
        note = "Waits until the printer is idle";
    else if (c && c.status === "counting")
    {
        const left = Math.round((Date.parse(c.offAt) - (Date.now() + c.skewMs)) / 1000);

        if (left <= 0)
        {
            value = "now";
            note = "Power is cut at the next check (every 2 min)";
        }
        else
        {
            const h = Math.floor(left / 3600);
            const m = Math.floor((left % 3600) / 60);
            const s = left % 60;
            const mm = String(m).padStart(2, "0");
            const ss = String(s).padStart(2, "0");
            value = h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
        }
    }

    valueEl.textContent = value;
    noteEl.textContent = note;
}

setInterval(renderAutoOffCountdown, 1000);
setInterval(() =>
{
    const tab = byId("tab-power");

    if (!document.hidden && tab && !tab.hidden)
        loadAutoOffCountdown();
}, 30000);
loadAutoOffCountdown();

const autoOffSaveBtn = byId("autoOffSaveBtn");

if (autoOffSaveBtn)
{
    autoOffSaveBtn.addEventListener("click", async () =>
    {
        const enableEl = byId("autoOffEnable");
        const valueEl = byId("autoOffValue");
        const unitEl = byId("autoOffUnit");
        const resultEl = byId("autoOffResult");

        const rawValue = Number(valueEl.value);

        if (!Number.isFinite(rawValue) || rawValue < 1)
        {
            resultEl.textContent = "Enter a value of at least 1.";
            return;
        }

        const idleMinutes = unitEl.value === "hours" ? rawValue * 60 : rawValue;

        autoOffSaveBtn.disabled = true;
        resultEl.textContent = "Saving...";

        try
        {
            const res = await fetch("/api/auto-off-config", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ enabled: enableEl.checked, idleMinutes }),
            });
            const data = await res.json();

            resultEl.textContent = res.ok ? "Saved." : `Error: ${data.error || res.statusText}`;

            if (res.ok)
                await loadAutoOffConfig();
        }
        catch (err)
        {
            resultEl.textContent = `Request failed: ${err.message}`;
        }
        finally
        {
            autoOffSaveBtn.disabled = false;
        }
    });
}


// ===== Maintenance log (Printer Info tab) =====
// Rows live server-side (functions/api/maintenance.js). Export writes the six columns of the owner's service
// spreadsheet, so the exported file can replace it.
let maintEntries = [];
let maintEditId = null;

// Lubrication schedule: months between lubrications per axis. An axis counts as lubricated by any row that lists it
// with "lubricated" ticked. Warning starts MAINT_WARN_DAYS before the due date.
const MAINT_INTERVAL_MONTHS = { X: 1, Y: 1, Z: 3 };
const MAINT_WARN_DAYS = 5;

const maintCap = s => s.charAt(0).toUpperCase() + s.slice(1);

function maintDateText(iso)
{
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}.`;
}

function maintSorted()
{
    return [...maintEntries].sort((a, b) => a.date.localeCompare(b.date) || a.hours - b.hours);
}

// One status per axis: { axis, state: "none" | "ok" | "soon" | "due", dueText, days }.
function maintDueStatus()
{
    const today = new Date();

    today.setHours(0, 0, 0, 0);

    return Object.entries(MAINT_INTERVAL_MONTHS).map(([axis, months]) =>
    {
        const last = maintEntries
            .filter(e => e.axes.includes(axis) && e.work.includes("lubricated"))
            .map(e => e.date)
            .sort()
            .pop();

        if (!last)
            return { axis, state: "none" };

        const [y, m, d] = last.split("-").map(Number);
        let due = new Date(y, m - 1 + months, d);

        if (due.getDate() !== d)
            due = new Date(y, m + months, 0);   // 31 Jan + 1 month -> last day of February

        const days = Math.round((due - today) / 86400000);
        const dueText = maintDateText(due.toLocaleDateString("sv-SE"));

        return { axis, dueText, days, state: days <= 0 ? "due" : days <= MAINT_WARN_DAYS ? "soon" : "ok" };
    });
}

function renderMaintenanceDue()
{
    const row = byId("maintDue");
    const banner = byId("maintBanner");
    const status = maintDueStatus();

    if (row)
    {
        row.textContent = "";

        for (const s of status)
        {
            const chip = document.createElement("span");
            let text = `${s.axis}: no lubrication logged`;

            if (s.state === "ok" || s.state === "soon")
                text = `${s.axis}: lubricate by ${s.dueText} (in ${s.days} d)`;
            else if (s.state === "due")
                text = s.days === 0 ? `${s.axis}: lubricate today (${s.dueText})` : `${s.axis}: overdue ${-s.days} d (was due ${s.dueText})`;

            chip.className = `maintChip maintChip-${s.state}`;
            chip.textContent = text;
            row.append(chip);
        }
    }

    const due = status.filter(s => s.state === "due").map(s => s.axis);
    const soon = status.filter(s => s.state === "soon").map(s => s.axis);
    const alertState = due.length ? "due" : soon.length ? "soon" : "";

    byId("tabBtn-printer")?.classList.toggle("hasAlert", !!alertState);

    if (banner)
    {
        banner.hidden = !alertState;
        banner.className = `maintBanner maintBanner-${alertState || "soon"}`;
        banner.textContent = due.length
            ? `Maintenance: lubricate axis ${due.join(", ")} now${soon.length ? ` (${soon.join(", ")} soon)` : ""} - open Printer Info`
            : `Maintenance: axis ${soon.join(", ")} due within ${MAINT_WARN_DAYS} days - open Printer Info`;
    }
}

function resetMaintForm()
{
    maintEditId = null;
    byId("maintHours").value = "";
    byId("maintDate").value = new Date().toLocaleDateString("sv-SE");   // yyyy-mm-dd, local day
    byId("maintMaterial").value = "oil";
    byId("maintCalibrated").value = "yes";
    document.querySelectorAll(".maintAxis").forEach(el => { el.checked = false; });
    document.querySelectorAll(".maintWork").forEach(el => { el.checked = true; });
    byId("maintAddBtn").textContent = "Add";
    byId("maintCancelBtn").hidden = true;
}

function startMaintEdit(e)
{
    maintEditId = e.id;
    byId("maintHours").value = e.hours;
    byId("maintDate").value = e.date;
    byId("maintMaterial").value = e.material;
    byId("maintCalibrated").value = e.calibrated;
    document.querySelectorAll(".maintAxis").forEach(el => { el.checked = e.axes.includes(el.value); });
    document.querySelectorAll(".maintWork").forEach(el => { el.checked = e.work.includes(el.value); });
    byId("maintAddBtn").textContent = "Save changes";
    byId("maintCancelBtn").hidden = false;
    byId("maintResult").textContent = "Editing an entry.";
    byId("maintHours").scrollIntoView({ block: "center" });
}

function renderMaintenance()
{
    const list = byId("maintList");

    if (!list)
        return;

    renderMaintenanceDue();
    list.textContent = "";

    if (!maintEntries.length)
    {
        list.innerHTML = '<div class="historyItem">No entries yet</div>';
        return;
    }

    for (const e of maintSorted().reverse())
    {
        const item = document.createElement("div");
        const text = document.createElement("div");
        const title = document.createElement("strong");
        const detail = document.createElement("small");
        const side = document.createElement("span");
        const edit = document.createElement("button");
        const del = document.createElement("button");

        item.className = "historyItem";
        title.textContent = `${e.hours} h - axis ${e.axes.join(", ")} - ${maintCap(e.material)}`;
        detail.textContent = `${e.work.map(maintCap).join(", ") || "-"} - calibrated: ${e.calibrated} - ${maintDateText(e.date)}`;

        for (const [btn, label] of [[edit, "Edit"], [del, "Delete"]])
        {
            btn.type = "button";
            btn.className = "infoBtn";
            btn.style.marginTop = "0";
            btn.textContent = label;
        }

        edit.addEventListener("click", () => startMaintEdit(e));
        del.addEventListener("click", async () =>
        {
            if (confirm(`Delete the ${maintDateText(e.date)} entry (${e.hours} h)?`))
                await maintRequest("DELETE", `/api/maintenance?id=${encodeURIComponent(e.id)}`);
        });

        text.append(title, detail);
        side.append(edit, " ", del);
        item.append(text, side);
        list.append(item);
    }
}

async function maintRequest(method, url, body)
{
    const resultEl = byId("maintResult");

    try
    {
        const res = await fetch(url, {
            method,
            headers: body ? { "content-type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok)
            throw new Error(data.error || res.statusText);

        maintEntries = data.entries;
        renderMaintenance();
        return true;
    }
    catch (err)
    {
        if (resultEl)
            resultEl.textContent = `Error: ${err.message}`;

        return false;
    }
}

const maintAddBtn = byId("maintAddBtn");

if (maintAddBtn)
{
    resetMaintForm();

    byId("maintCancelBtn").addEventListener("click", () =>
    {
        resetMaintForm();
        byId("maintResult").textContent = "";
    });

    maintAddBtn.addEventListener("click", async () =>
    {
        const resultEl = byId("maintResult");
        const checked = cls => [...document.querySelectorAll(`.${cls}:checked`)].map(el => el.value);
        const hours = byId("maintHours").value;

        resultEl.textContent = "";

        if (hours === "")
        {
            resultEl.textContent = "Enter the working hours.";
            return;
        }

        const editing = maintEditId !== null;
        const ok = await maintRequest(
            editing ? "PUT" : "POST",
            editing ? `/api/maintenance?id=${encodeURIComponent(maintEditId)}` : "/api/maintenance",
            {
                hours: Number(hours),
                axes: checked("maintAxis"),
                work: checked("maintWork"),
                material: byId("maintMaterial").value,
                calibrated: byId("maintCalibrated").value,
                date: byId("maintDate").value,
            });

        if (ok)
        {
            resetMaintForm();
            resultEl.textContent = editing ? "Saved." : "Added.";
        }
    });
}

const maintBanner = byId("maintBanner");

if (maintBanner)
{
    maintBanner.addEventListener("click", () =>
    {
        byId("tabBtn-printer").click();
        byId("maintenancePanel").scrollIntoView({ block: "start" });
    });
}

setInterval(renderMaintenanceDue, 3600000);   // a dashboard left open for days still turns due on time

// --- xlsx export: hand-built minimal workbook in a store-only zip, no library ---
const crc32Table = (() =>
{
    const t = new Uint32Array(256);

    for (let n = 0; n < 256; n++)
    {
        let c = n;

        for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;

        t[n] = c >>> 0;
    }

    return t;
})();

function crc32(bytes)
{
    let c = 0xFFFFFFFF;

    for (const b of bytes)
        c = crc32Table[(c ^ b) & 0xFF] ^ (c >>> 8);

    return (c ^ 0xFFFFFFFF) >>> 0;
}

function zipStore(files)
{
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;

    for (const f of files)
    {
        const name = enc.encode(f.name);
        const data = enc.encode(f.text);
        const crc = crc32(data);
        const local = new DataView(new ArrayBuffer(30));
        const cen = new DataView(new ArrayBuffer(46));

        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true);          // UTF-8 names
        local.setUint16(12, 0x21, true);           // dos date 1980-01-01 (time 0)
        local.setUint32(14, crc, true);
        local.setUint32(18, data.length, true);
        local.setUint32(22, data.length, true);
        local.setUint16(26, name.length, true);

        cen.setUint32(0, 0x02014b50, true);
        cen.setUint16(4, 20, true);
        cen.setUint16(6, 20, true);
        cen.setUint16(8, 0x0800, true);
        cen.setUint16(14, 0x21, true);
        cen.setUint32(16, crc, true);
        cen.setUint32(20, data.length, true);
        cen.setUint32(24, data.length, true);
        cen.setUint16(28, name.length, true);
        cen.setUint32(42, offset, true);

        parts.push(new Uint8Array(local.buffer), name, data);
        central.push(new Uint8Array(cen.buffer), name);
        offset += 30 + name.length + data.length;
    }

    const end = new DataView(new ArrayBuffer(22));

    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, central.reduce((s, p) => s + p.length, 0), true);
    end.setUint32(16, offset, true);

    return new Blob([...parts, ...central, new Uint8Array(end.buffer)],
        { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function buildMaintenanceXlsx()
{
    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows = [
        ["WORKING HOURS", "AXIS", "WORK", "MATERIAL", "CALIBRATION", "DATE"],
        ...maintSorted().map(e => [`${e.hours}h`, e.axes.join(", "), e.work.map(maintCap).join(", "), maintCap(e.material), maintCap(e.calibrated), maintDateText(e.date)]),
    ];
    const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) =>
        `<c r="${"ABCDEF"[ci]}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join("") + "</row>").join("");
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

    return zipStore([
        { name: "[Content_Types].xml", text: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
        { name: "_rels/.rels", text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
        { name: "xl/workbook.xml", text: `${head}<workbook ${ns} xmlns:r="${rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>` },
        { name: "xl/_rels/workbook.xml.rels", text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
        { name: "xl/worksheets/sheet1.xml", text: `${head}<worksheet ${ns}><cols><col min="1" max="1" width="15.7" customWidth="1"/><col min="3" max="3" width="22.4" customWidth="1"/><col min="5" max="5" width="14.2" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>` },
    ]);
}

const maintExportBtn = byId("maintExportBtn");

if (maintExportBtn)
{
    maintExportBtn.addEventListener("click", async () =>
    {
        const resultEl = byId("maintResult");
        const blob = buildMaintenanceXlsx();

        // Chromium: a save dialog opened on the Desktop, so the owner can pick a1_servis.xlsx and confirm the overwrite.
        // Browsers without it (or with it switched off) fall back to a normal download.
        if (window.showSaveFilePicker)
        {
            try
            {
                const handle = await window.showSaveFilePicker({
                    suggestedName: "a1_servis.xlsx",
                    id: "maintenance-xlsx",
                    startIn: "desktop",
                    types: [{ description: "Excel workbook", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }],
                });
                const writable = await handle.createWritable();

                await writable.write(blob);
                await writable.close();
                resultEl.textContent = `Saved ${handle.name}.`;
                return;
            }
            catch (err)
            {
                if (err.name === "AbortError")
                    return;
            }
        }

        const a = document.createElement("a");

        a.href = URL.createObjectURL(blob);
        a.download = "a1_servis.xlsx";
        a.click();
        URL.revokeObjectURL(a.href);
        resultEl.textContent = "Downloaded a1_servis.xlsx - replace the Desktop copy with it.";
    });
}

maintRequest("GET", "/api/maintenance");
