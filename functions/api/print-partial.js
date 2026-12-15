// /api/print-partial - how far a print got before it was stopped/failed.
// POST (X-Sync-Secret, from cron-worker): { printName, startTime, pct, layer, totalLayers, outcome } or { printName, startTime, perColour: [{material,color,grams}] }
// GET (session cookie or X-Sync-Secret): { partials: { "<printName>__<startTime>": {...} } }
// One KV write per stopped print, so it costs nothing against the free-tier write budget.
// The dashboard turns layer/totalLayers into an ESTIMATE of grams used (slicer weight x layer share);
// nothing here ever changes a spool weight.
import { verifySessionCookie } from "../_lib/session.js";

const KV_KEY = "print-partials";
const MAX_ENTRIES = 200;

function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
}

function hasSecret(request, env) {
    return Boolean(env.LOCAL_SYNC_SECRET) && request.headers.get("X-Sync-Secret") === env.LOCAL_SYNC_SECRET;
}

export async function onRequestGet(context) {
    const { request, env } = context;

    const ok = hasSecret(request, env)
        || await verifySessionCookie(request.headers.get("Cookie"), env.ADMIN_USERNAME, env.SESSION_SECRET);
    if (!ok) return jsonResponse({ error: "unauthorized" }, 401);
    if (!env.FILAMENT_KV) return jsonResponse({ error: "FILAMENT_KV not bound" }, 501);

    const raw = await env.FILAMENT_KV.get(KV_KEY);
    return jsonResponse({ partials: raw ? JSON.parse(raw) : {} });
}

export async function onRequestPost(context) {
    const { request, env } = context;

    if (!env.LOCAL_SYNC_SECRET) return jsonResponse({ error: "LOCAL_SYNC_SECRET not configured" }, 501);
    if (!hasSecret(request, env)) return jsonResponse({ error: "unauthorized" }, 401);
    if (!env.FILAMENT_KV) return jsonResponse({ error: "FILAMENT_KV not bound" }, 501);

    let body;
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ error: "invalid JSON body" }, 400);
    }

    const printName = String(body.printName || "");
    const startTime = String(body.startTime || "");
    const layer = Number(body.layer);
    const totalLayers = Number(body.totalLayers);

    // A missing/zero layer count is recorded as "unknown" instead of guessing a percentage.
    if (!printName || !startTime) return jsonResponse({ error: "printName and startTime required" }, 400);

    const raw = await env.FILAMENT_KV.get(KV_KEY);
    const all = raw ? JSON.parse(raw) : {};

    const key = `${printName}__${startTime}`;
    const entry = all[key] || {};

    // Two writers share one entry: the cron worker (how far it got) and the LAN gcode agent (grams per colour).
    // Each only replaces its own fields, so neither wipes the other's.
    if (body.perColour !== undefined) {
        entry.perColour = Array.isArray(body.perColour)
            ? body.perColour.slice(0, 8).map((c) => ({
                material: String(c.material || ""),
                color: String(c.color || ""),
                grams: Math.round(Number(c.grams) * 100) / 100 || 0,
            }))
            : null;
        entry.perColourAt = new Date().toISOString();
    } else {
        const pct = Number(body.pct);
        entry.pct = Number.isFinite(pct) && pct > 0 ? Math.min(100, pct) : null;
        entry.layer = Number.isFinite(layer) && layer > 0 ? layer : null;
        entry.totalLayers = Number.isFinite(totalLayers) && totalLayers > 0 ? totalLayers : null;
        entry.outcome = String(body.outcome || "");
        entry.at = new Date().toISOString();
    }

    all[key] = entry;

    // Oldest first out: keys are insertion-ordered, so dropping from the front keeps the newest.
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) delete all[k];

    await env.FILAMENT_KV.put(KV_KEY, JSON.stringify(all));
    return jsonResponse({ ok: true, key });
}
