// GET/POST/PUT/DELETE /api/maintenance - the printer service log shown in the Printer Info tab (hours, axes, work,
// material, calibration, date). Browser only (session cookie, no X-Sync-Secret path), KV-backed, one JSON array.
// Writes happen only when the owner adds, edits or deletes a row.
import { verifySessionCookie } from "../_lib/session.js";

const KV_KEY = "printer-maintenance";
const MAX_ENTRIES = 500;
const AXES = ["X", "Y", "Z"];
const WORK = ["cleaned", "lubricated"];
const MATERIALS = ["oil", "grease"];

// First run only: the rows already in the owner's spreadsheet, so the first export does not lose them.
const SEED = [
    { hours: 363, axes: ["Y"], work: ["cleaned", "lubricated"], material: "oil", calibrated: "no", date: "2026-08-30" },
    { hours: 370, axes: ["Z"], work: ["cleaned", "lubricated"], material: "grease", calibrated: "yes", date: "2026-09-01" },
    { hours: 400, axes: ["Y"], work: ["cleaned", "lubricated"], material: "oil", calibrated: "yes", date: "2026-09-06" },
    { hours: 486, axes: ["Y"], work: ["cleaned", "lubricated"], material: "oil", calibrated: "yes", date: "2026-11-05" },
    { hours: 583, axes: ["Y", "X"], work: ["cleaned", "lubricated"], material: "oil", calibrated: "yes", date: "2026-12-09" },
].map((e, i) => ({ id: `seed${i}`, ...e }));

// Rows saved by the first version used Croatian values and comma-joined strings.
const LEGACY = { ocisceno: "cleaned", podmazano: "lubricated", ulje: "oil", mast: "grease", DA: "yes", NE: "no" };
const asList = v => (Array.isArray(v) ? v : String(v || "").split(/,\s*/).filter(Boolean)).map(s => LEGACY[s] || s);

function normalize(e) {
    return {
        id: e.id,
        hours: e.hours,
        axes: asList(e.axes),
        work: asList(e.work),
        material: LEGACY[e.material] || e.material,
        calibrated: LEGACY[e.calibrated] || e.calibrated,
        date: e.date,
    };
}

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
    return (raw ? JSON.parse(raw) : SEED).map(normalize);
}

async function writeEntries(env, entries) {
    await env.FILAMENT_KV.put(KV_KEY, JSON.stringify(entries));
    return jsonResponse({ entries });
}

// Validates a request body; returns { entry } (without id) or { error }.
function parseEntry(body) {
    const hours = Number(body.hours);
    const axes = AXES.filter(a => Array.isArray(body.axes) && body.axes.includes(a));
    const work = WORK.filter(w => Array.isArray(body.work) && body.work.includes(w));

    if (body.hours === "" || !Number.isFinite(hours) || hours < 0 || hours > 1000000) return { error: "bad hours" };
    if (!axes.length) return { error: "pick at least one axis" };
    if (!MATERIALS.includes(body.material)) return { error: "bad material" };
    if (!["yes", "no"].includes(body.calibrated)) return { error: "bad calibration value" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || "")) return { error: "bad date" };

    return { entry: { hours, axes, work, material: body.material, calibrated: body.calibrated, date: body.date } };
}

async function readBody(request) {
    try {
        return await request.json();
    } catch {
        return null;
    }
}

export async function onRequestGet(context) {
    const denied = await guard(context);
    if (denied) return denied;

    return jsonResponse({ entries: await readEntries(context.env) });
}

export async function onRequestPost(context) {
    const denied = await guard(context);
    if (denied) return denied;

    const body = await readBody(context.request);
    if (!body) return jsonResponse({ error: "invalid JSON body" }, 400);

    const { entry, error } = parseEntry(body);
    if (error) return jsonResponse({ error }, 400);

    const entries = await readEntries(context.env);
    if (entries.length >= MAX_ENTRIES) return jsonResponse({ error: "log is full" }, 400);

    entries.push({ id: crypto.randomUUID(), ...entry });
    return writeEntries(context.env, entries);
}

export async function onRequestPut(context) {
    const denied = await guard(context);
    if (denied) return denied;

    const id = new URL(context.request.url).searchParams.get("id");
    const body = await readBody(context.request);
    if (!body) return jsonResponse({ error: "invalid JSON body" }, 400);

    const { entry, error } = parseEntry(body);
    if (error) return jsonResponse({ error }, 400);

    const entries = await readEntries(context.env);
    const index = entries.findIndex(e => e.id === id);
    if (index < 0) return jsonResponse({ error: "entry not found" }, 404);

    entries[index] = { id, ...entry };
    return writeEntries(context.env, entries);
}

export async function onRequestDelete(context) {
    const denied = await guard(context);
    if (denied) return denied;

    const id = new URL(context.request.url).searchParams.get("id");
    const entries = (await readEntries(context.env)).filter(e => e.id !== id);

    return writeEntries(context.env, entries);
}
