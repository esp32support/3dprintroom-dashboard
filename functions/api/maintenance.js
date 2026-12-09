// GET/POST/DELETE /api/maintenance - the printer service log shown in the Printer Info tab (same columns as the
// owner's "a1 servis" spreadsheet: hours, axis, work, material, calibration, date). Browser only (session cookie,
// no X-Sync-Secret path), KV-backed, one JSON array. Writes happen only when the owner adds or deletes a row.
import { verifySessionCookie } from "../_lib/session.js";

const KV_KEY = "printer-maintenance";
const MAX_ENTRIES = 500;

// First run only: the rows already in the owner's spreadsheet, so the first export does not lose them.
const SEED = [
    { hours: 363, axes: "Y", work: "ocisceno, podmazano", material: "ulje", calibrated: "NE", date: "2026-08-30" },
    { hours: 370, axes: "Z", work: "ocisceno, podmazano", material: "mast", calibrated: "DA", date: "2026-09-01" },
    { hours: 400, axes: "Y", work: "ocisceno, podmazano", material: "ulje", calibrated: "DA", date: "2026-09-06" },
    { hours: 486, axes: "Y", work: "ocisceno, podmazano", material: "ulje", calibrated: "DA", date: "2026-11-05" },
    { hours: 583, axes: "Y, X", work: "ocisceno, podmazano", material: "ulje", calibrated: "DA", date: "2026-12-09" },
].map((e, i) => ({ id: `seed${i}`, ...e }));

function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
}

async function guard(context) {
    const { request, env } = context;

    if (!(await verifySessionCookie(request.headers.get("Cookie"), env.ADMIN_USERNAME, env.SESSION_SECRET))) {
        return jsonResponse({ error: "unauthorized" }, 401);
    }

    if (!env.FILAMENT_KV) {
        return jsonResponse({ error: "FILAMENT_KV not bound" }, 501);
    }

    return null;
}

async function readEntries(env) {
    const raw = await env.FILAMENT_KV.get(KV_KEY);
    return raw ? JSON.parse(raw) : SEED;
}

export async function onRequestGet(context) {
    const denied = await guard(context);
    if (denied) return denied;

    return jsonResponse({ entries: await readEntries(context.env) });
}

export async function onRequestPost(context) {
    const denied = await guard(context);
    if (denied) return denied;

    let body;

    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ error: "invalid JSON body" }, 400);
    }

    const hours = Number(body.hours);
    const axes = ["X", "Y", "Z"].filter(a => Array.isArray(body.axes) && body.axes.includes(a));
    const work = ["ocisceno", "podmazano"].filter(w => Array.isArray(body.work) && body.work.includes(w));

    if (!Number.isFinite(hours) || hours < 0 || hours > 1000000) return jsonResponse({ error: "bad hours" }, 400);
    if (!axes.length) return jsonResponse({ error: "pick at least one axis" }, 400);
    if (!["ulje", "mast"].includes(body.material)) return jsonResponse({ error: "bad material" }, 400);
    if (!["DA", "NE"].includes(body.calibrated)) return jsonResponse({ error: "bad calibration value" }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || "")) return jsonResponse({ error: "bad date" }, 400);

    const entries = await readEntries(context.env);

    if (entries.length >= MAX_ENTRIES) return jsonResponse({ error: "log is full" }, 400);

    entries.push({
        id: crypto.randomUUID(),
        hours,
        axes: axes.join(", "),
        work: work.join(", "),
        material: body.material,
        calibrated: body.calibrated,
        date: body.date,
    });

    await context.env.FILAMENT_KV.put(KV_KEY, JSON.stringify(entries));
    return jsonResponse({ entries });
}

export async function onRequestDelete(context) {
    const denied = await guard(context);
    if (denied) return denied;

    const id = new URL(context.request.url).searchParams.get("id");
    const entries = (await readEntries(context.env)).filter(e => e.id !== id);

    await context.env.FILAMENT_KV.put(KV_KEY, JSON.stringify(entries));
    return jsonResponse({ entries });
}
