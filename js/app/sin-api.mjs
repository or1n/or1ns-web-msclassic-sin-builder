// The Sin Builder's calls to the hub's maths (ROADMAP B9): POST /api/sin/state, /api/sin/plan, /api/sin/calc and GET /api/sin/skills.
// - The knowledge base is not sent each time: the page sends its hash and uploads the base only when the hub answers 409 { need: "kb" }.
// - A newer call with the same key aborts the one in flight, so a slider drag never queues a pile of answers (the page draws only the newest).
// - Answers are remembered by request, so going back to a number already seen is instant.
// - Every call's time is kept in window.__sin.latency (last, worst, count) so the delay can be measured, not guessed.
import { hubUrl } from "../../../../../shared/js/hub.mjs";

/** @type {{ obj: any, hash: string | null }} */
const KB = { obj: null, hash: null };
const INFLIGHT = new Map();
const MEMO = new Map();
export const latency = { last: 0, worst: 0, count: 0, uploads: 0, memoHits: 0 };

/** Tell the module the knowledge base (or its prices) changed: the next call hashes it again. */
export function kbChanged(kb) { KB.obj = kb; KB.hash = null; }
async function hashOf() {
  if (KB.hash) return KB.hash;
  const bytes = new TextEncoder().encode(JSON.stringify(KB.obj));
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return (KB.hash = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""));
}
async function post(path, body, signal) {
  const send = (extra) => fetch(hubUrl(path), { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...extra }) });
  const needsKb = body.kbHash !== undefined;
  let r = await send({});
  if (r.status === 409 && needsKb) { latency.uploads++; r = await send({ kbHash: await hashOf(), kb: KB.obj }); }
  if (!r.ok) { let d = ""; try { d = (await r.json()).error || ""; } catch { /* no body */ } throw new Error(`the hub answered ${r.status}${d ? ": " + d : ""}`); }
  return r.json();
}
/**
 * One call. key: calls with the same key replace each other (the older is aborted and rejects with AbortError); memo: remember the answer.
 * @param {string} path @param {any} body @param {{ key?: string, memo?: boolean, timeout?: number }} [o]
 */
export async function sinCall(path, body, { key = path, memo = true, timeout = 60000 } = {}) {
  if (body.kbHash !== undefined) body = { ...body, kbHash: await hashOf() };
  const sig = memo ? path + JSON.stringify(body) : null;
  if (sig && MEMO.has(sig)) { latency.memoHits++; const v = MEMO.get(sig); MEMO.delete(sig); MEMO.set(sig, v); return v; }
  INFLIGHT.get(key)?.abort();
  const ctl = new AbortController(); INFLIGHT.set(key, ctl);
  const timer = setTimeout(() => ctl.abort(), timeout), t0 = performance.now();
  try {
    const out = await post(path, body, ctl.signal);
    const ms = performance.now() - t0; latency.last = ms; latency.worst = Math.max(latency.worst, ms); latency.count++;
    if (sig) { MEMO.set(sig, out); if (MEMO.size > 60) MEMO.delete(MEMO.keys().next().value); }
    return out;
  } finally { clearTimeout(timer); if (INFLIGHT.get(key) === ctl) INFLIGHT.delete(key); }
}
export const isAbort = (e) => e?.name === "AbortError";
/** The same call, but resolves null when a newer call with that key replaced it (the newer call draws). */
export async function sinLatest(path, body, o) {
  try { return await sinCall(path, body, o); } catch (e) { if (isAbort(e)) return null; throw e; }
}
let SKILLS_P = null;
/** The skill table (names, maximum levels, text per level) from the hub, once. */
export function loadSkills() {
  SKILLS_P ||= fetch(hubUrl("/api/sin/skills")).then((r) => (r.ok ? r.json() : Promise.reject(new Error("skills " + r.status)))).then((j) => j.skills);
  return SKILLS_P;
}
/** The calculators of the planner and workbook pages. */
export async function sinCalc(body) {
  const r = await fetch(hubUrl("/api/sin/calc"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("the hub answered " + r.status);
  return r.json();
}
