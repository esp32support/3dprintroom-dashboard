// GET /api/auto-off-countdown - browser-facing (session cookie) summary of when the auto power-off will cut the plug,
// for the Plug Control card on the Power tab. The real decision stays in cron-worker's runAutoOff: it cuts once the
// printer has been idle for idleMinutes AND the relay has been on for idleMinutes, so the moment is
// max(idleSince, relayOnSince) + idleMinutes. The Worker only runs every 2 minutes, so the actual cut can come up to
// ~2 minutes after offAt. Read-only: three KV reads, no writes.
import { verifySessionCookie } from "../_lib/session.js";

function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
}

async function readKv(env, key) {
    const raw = await env.FILAMENT_KV.get(key);
    return raw ? JSON.parse(raw) : {};
}

export async function onRequestGet(context) {
    const { request, env } = context;

    if (!(await verifySessionCookie(request.headers.get("Cookie"), env.ADMIN_USERNAME, env.SESSION_SECRET))) {
        return jsonResponse({ error: "unauthorized" }, 401);
    }

    if (!env.FILAMENT_KV) {
        return jsonResponse({ error: "FILAMENT_KV not bound" }, 501);
    }

    const [config, autoOff, watch] = await Promise.all([
        readKv(env, "power-auto-off-config"),
        readKv(env, "power-auto-off-state"),
        readKv(env, "printer-watch-state"),
    ]);

    const serverNow = new Date().toISOString();
    const idleMinutes = Number(config.idleMinutes) || 60;

    if (!config.enabled) return jsonResponse({ status: "disabled", serverNow });
    if (!autoOff.relayOnSince) return jsonResponse({ status: "relay_off", serverNow });
    if (!watch.idleSince) return jsonResponse({ status: "printer_busy", serverNow });

    const startMs = Math.max(new Date(watch.idleSince).getTime(), new Date(autoOff.relayOnSince).getTime());

    return jsonResponse({
        status: "counting",
        offAt: new Date(startMs + idleMinutes * 60 * 1000).toISOString(),
        idleMinutes,
        serverNow,
    });
}
