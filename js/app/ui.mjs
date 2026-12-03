// Small helpers shared by the Sin Builder's views: escaping, number formats, tiles, tables, chips.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (n, d = 0) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d }) : "—");
/** 1,250,000 → "1.25M", 450,000 → "450K": the way prices are spoken in the game. */
export function meso(n) {
  if (!(typeof n === "number" && Number.isFinite(n))) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M";
  if (a >= 1e4) return Math.round(n / 1e3) + "K";
  if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}
export const pct = (v, d = 1) => (typeof v === "number" && Number.isFinite(v) ? (v * 100).toFixed(d).replace(/\.0+$/, "") + "%" : "—");
export const signed = (v, d = 1) => (typeof v === "number" && Number.isFinite(v) ? (v > 0 ? "+" : "") + v.toFixed(d).replace(/\.0+$/, "") : "—");

export function ago(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "never";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 2) return "just now";
  if (m < 90) return `${m} min ago`;
  if (m < 2880) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
}
export const ageClass = (iso, freshH = 6, agingH = 48) => {
  const h = (Date.now() - Date.parse(iso)) / 3600000;
  return !Number.isFinite(h) ? "stale" : h <= freshH ? "fresh" : h <= agingH ? "aging" : "stale";
};

/** A tile: a titled surface. body is HTML. */
export const tile = (title, body, { sub = "", id = "", cls = "", tools = "" } = {}) => `
  <section class="tile-surface ${esc(cls)}"${id ? ` id="${esc(id)}"` : ""}>
    <header class="tile__head"><div><h2 class="tile__title">${esc(title)}</h2>${sub ? `<p class="tile__sub">${sub}</p>` : ""}</div>${tools ? `<div class="cluster">${tools}</div>` : ""}</header>
    <div class="tile__body">${body}</div>
  </section>`;

export const chip = (text, tone = "") => `<span class="badge badge--${esc(tone || "muted")}">${esc(text)}</span>`;
export const statusChip = (status) => chip(status, status === "workbook" || status === "site data" ? "good" : status === "unverified" || status === "inferred" ? "warn" : status === "assumption" ? "info" : "muted");

/**
 * A sortable table. columns: [{ key, label, num?, cell?(row) -> html, value?(row) -> sortable, title? }].
 * Returns the HTML; call bindSort(host, state, redraw) once to make the headers work.
 */
export function table({ columns, rows, sort, empty = "Nothing to show." }) {
  if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
  const key = sort?.key, dir = sort?.dir ?? 1;
  const col = columns.find((c) => c.key === key);
  const sorted = col ? [...rows].sort((a, b) => {
    const get = col.value || ((r) => r[col.key]);
    const x = get(a), y = get(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * dir;
  }) : rows;
  const head = columns.map((c) => `<th scope="col" class="${c.num ? "num" : ""}" ${c.key === key ? `aria-sort="${dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" class="tt-sort" data-sort="${esc(c.key)}"${c.title ? ` title="${esc(c.title)}"` : ""}>${esc(c.label)}</button></th>`).join("");
  const body = sorted.map((r) => `<tr>${columns.map((c) => `<td class="${c.num ? "num" : ""}">${c.cell ? c.cell(r) : esc(r[c.key] ?? "")}</td>`).join("")}</tr>`).join("");
  return `<div class="table-wrap"><table class="sort-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
/** Click on a header cycles ascending → descending. state = { key, dir }. */
export function bindSort(host, state, redraw) {
  host.addEventListener("click", (e) => {
    const b = e.target.closest(".tt-sort");
    if (!b || !host.contains(b)) return;
    const key = b.dataset.sort;
    if (state.key === key) state.dir = -state.dir; else { state.key = key; state.dir = 1; }
    redraw();
  });
}

/** Stat chips for an item's base stats, in the order that matters for a Sin. */
export function statChips(base = {}, extra = {}) {
  const out = [];
  const add = (label, v, tone) => { if (v) out.push({ label, value: v, tone }); };
  add("W.ATK", base.watk && `+${base.watk}`, "good");
  add("LUK", base.luk && `+${base.luk}`, "good");
  add("DEX", base.dex && `+${base.dex}`, "good");
  add("STR", base.str && `+${base.str}`);
  add("Crit", base.critRate && `+${(base.critRate * 100).toFixed(0)}%`, "good");
  add("Crit dmg", base.critDmg && `+${(base.critDmg * 100).toFixed(0)}%`, "good");
  add("W.DEF", base.wdef && `+${base.wdef}`);
  add("M.DEF", base.mdef && `+${base.mdef}`);
  add("Acc", base.acc && `+${base.acc}`);
  add("Avoid", base.avoid && `+${base.avoid}`);
  if (extra.slots != null) add("Slots", String(extra.slots));
  if (extra.level != null) add("Lv", String(extra.level));
  return out;
}
