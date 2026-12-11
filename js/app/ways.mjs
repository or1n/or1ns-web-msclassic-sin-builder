// "Every way to add damage": slot by slot, from the hub's market data (clean variants, sold prices) and the build's own damage formula.
// The maths is the hub's (formulas/sin/ranking.mjs); this only gathers the inputs and draws the table.
import { hub, hubPost } from "/shared/js/hub.mjs";
import { esc, fmt, meso, table } from "/shared/js/bento.mjs";
import { TIERS as CAT_TIERS } from "/shared/js/scrolls-catalog.mjs";
import { slotWays, fillBudget, gearTotals, damageModel } from "/formulas/sin/ranking.mjs";
import { computeBuild, SLOT_ORDER, TIERS, itemById, scrollFor, slotsLeft, resaleOf } from "/formulas/sin/build.mjs";

const BOOKS = new Map();
const books = (id) => { if (!BOOKS.has(id)) BOOKS.set(id, hub(`/api/variants?item_id=${id}`, { ttl: 300000 }).then((d) => d.books || {}).catch(() => ({}))); return BOOKS.get(id); };
const hubIdOf = (i) => i.hubId || i.live?.hubId || null;
const destroyOf = (tier) => CAT_TIERS.find((t) => t.tier === tier)?.destroyOnFail ?? 0;   // chaos: 50% on failure (henesys.gg item pages)

/** host: element; kb, S: the builder's knowledge and state; canWear(item, slot); budgetLeft: mesos still free. */
export async function renderWays(host, { kb, S, canWear, budgetLeft, perSlot = Infinity }) {   // every item this character can wear in a slot is priced (was: only the 5 highest-level ones)
  host.onclick = async (e) => {
    const g = e.target.closest("[data-gone]");
    if (g) { g.disabled = true; await hubPost("/api/listing-flags", { item_id: Number(g.dataset.item), sig: g.dataset.gone, price: Number(g.dataset.price), reason: "unavailable" }); g.closest("li").remove(); BOOKS.delete(Number(g.dataset.item)); return; }   /* gone: never offered again */
    const b = e.target.closest("[data-asks]"); if (b) showAsks(b);
  };
  host.innerHTML = `<p class="small muted">Pricing every way to add damage from the hub's market data…</p>`;
  const b = computeBuild(kb, S), model = damageModel(kb, S), totals = gearTotals(b);
  const all = [];
  for (const slot of SLOT_ORDER) {
    const e = S.equips?.[slot], worn = itemById(kb, e?.item), part = b.parts.find((p) => p.slot === slot);
    const scrollsByStat = Object.fromEntries((kb.scroll_stats[slot] || []).map((st) => [st, TIERS.map((t) => { const sc = scrollFor(kb, slot, st, t); return sc && { ...sc, label: t[0].toUpperCase() + t.slice(1) + " " + Math.round(sc.success * 100) + "% " + st, destroyOnFail: sc.destroyOnFail ?? destroyOf(t) }; }).filter(Boolean)]));
    const cands = kb.items.filter((i) => i.slot === slot && hubIdOf(i) && !i.variantOf && canWear(i, slot)).sort((x, y) => (y.level ?? 0) - (x.level ?? 0));
    const seen = new Set(), pick = [];
    for (const i of [worn, ...cands]) { const h = i && hubIdOf(i); if (h && !seen.has(h) && pick.length < perSlot) { seen.add(h); pick.push(i); } }
    const candidates = await Promise.all(pick.map(async (i) => ({ name: i.name, hubId: hubIdOf(i), base: i.base || {}, req: i.req || {}, books: await books(hubIdOf(i)) })));
    const wornInfo = worn ? { name: worn.name, stats: { watk: part?.watk, luk: part?.luk, dex: part?.dex, str: part?.str, critRate: part?.critRate, critDmg: part?.critDmg }, slotsLeft: slotsLeft(kb, slot, e), resale: e?.owned ? resaleOf(worn.price) : num(worn.price) } : null;
    all.push(...slotWays({ model, totals, slot, worn: wornInfo, scrollsByStat, candidates }));
  }
  // a piece bought with its real roll must still leave enough STR / DEX / LUK / INT for every other worn piece (claw, clothes)
  const ways = all.filter((w) => w.damage > 0.5 && (!w.piece || canWear({ name: w.what, base: w.piece, req: w.req || {} }, w.slot)));
  // the picks together: put every new piece on (with its real roll), then every worn piece must still meet its STR / DEX / LUK / INT
  const fits = (picks) => {
    const eq = { ...(S.equips || {}) };
    for (const w of picks) if (w.piece && w.hubId) { if (w.slot === "overall") { delete eq.top; delete eq.bottom; } if (w.slot === "top" || w.slot === "bottom") delete eq.overall; eq[w.slot] = { item: "hub-" + w.hubId, scrolls: {}, override: { base: w.piece, slots: 0 } }; }
    const st = { ...S, equips: eq };
    return Object.entries(eq).every(([sl, e]) => { const it = itemById(kb, e.item); return !it || canWear({ ...it, level: null, job: null, gender: null, base: { ...(it.base || {}), ...(e.override?.base || {}) } }, sl, st); });
  };
  const plan = fillBudget(ways, Math.max(0, budgetLeft), fits);
  // buy order: each step on its own must keep everything wearable (the DEX pieces before the piece that loses DEX)
  { const rest = [...plan.pick], order = []; while (rest.length) { const i = rest.findIndex((w) => fits([...order, w])); order.push(...rest.splice(i < 0 ? 0 : i, 1)); } plan.order = order;
    plan.dependsOn = order.map((w, k) => (w.piece && k > 0 && !fits([w]) ? k : null)); }
  const cols = [
    { key: "slot", label: "Slot" }, { key: "kind", label: "Way" },
    { key: "what", label: "What", cell: (w) => `${esc(w.what)}${w.note ? `<br><span class="small muted">${esc(w.note)}</span>` : ""}${w.hubId && w.want ? `<br><button type="button" class="btn btn--sm btn--ghost" data-asks="${w.hubId}" data-stat="${esc(w.want.stat)}" data-value="${w.want.value}" data-slots="${w.want.slots ?? ""}">Listed now</button><div class="asks-now"></div>` : ""}` },
    { key: "damage", label: "+ avg damage", num: true, cell: (w) => fmt(w.damage, 0) },
    { key: "cost", label: "Net cost", num: true, title: "Buy price and expected scroll spend, less what you get back for the piece it replaces", cell: (w) => meso(w.cost) },
    { key: "perM", label: "Damage per 1M", num: true, cell: (w) => (w.perM === Infinity ? "free" : fmt(w.perM, 1)) },
  ];
  host.innerHTML = `<p class="small">With ${meso(budgetLeft)} left: ${plan.pick.length ? `${plan.order.map((w, k) => `${k + 1}. ${esc(w.what)}${plan.dependsOn[k] ? ` <span class="muted">(only after the steps before it: alone it drops a stat under what your gear needs)</span>` : ""}`).join("; ")}, for about +${fmt(plan.damage, 0)} average damage (${meso(plan.spent)}).` : "nothing on the market adds damage within it."}</p>
    ${table({ columns: cols, rows: ways, sort: { key: "perM", dir: -1 }, empty: "No way found: scan the slots' items on cozy.markets first." })}
    <p class="small muted">“Listed now” shows who sells exactly that roll right now. Damage: this build's own formula. Prices: clean asks and sales of the last 30 days (hub), scroll prices from the market; chaos counts the item it can destroy. Bargains: listed at least 15% under what that exact roll sold for (3+ sales).</p>`;
}
const num = (v) => (Number.isFinite(v) ? v : 0);
const ago = (t) => { const h = (Date.now() - Date.parse(t)) / 36e5; return !Number.isFinite(h) ? "" : h < 1 ? Math.round(h * 60) + " min ago" : h < 48 ? Math.round(h) + " h ago" : Math.round(h / 24) + " days ago"; };
// "Listed now": the asks of the item's latest scan with exactly that roll (and those slots, when the listing shows them), cheapest first
async function showAsks(btn) {
  const out = btn.nextElementSibling, { asks: id, stat, value, slots } = btn.dataset;
  out.innerHTML = '<span class="small muted">Reading the listings…</span>';
  try {
    const r = await hub(`/api/listings?item_id=${id}`, { ttl: 0 }), key = stat === "critDmg" ? "critDamage" : stat;
    const match = (r.listings || []).filter((l) => { const st = l.stats?.st || l.stats || {}, v = Number(st[key] ?? st[stat] ?? 0), sl = l.slots ?? l.stats?.sl; return Math.abs(v - Number(value)) < 0.01 && (slots === "" || sl == null || Number(sl) === Number(slots)); }).sort((a, b) => a.price - b.price).slice(0, 8);
    out.innerHTML = match.length ? `<ul class="small asks-list">${match.map((l) => `<li>${meso(l.price)} · ${l.shop ? esc(l.shop) : "shop ?"} · Ch ${l.channel ?? "?"}${l.room != null ? " room " + l.room : ""} · ${esc(ago(l.listed_at))} <button type="button" class="btn btn--sm btn--ghost" data-gone="${esc(l.sig)}" data-item="${id}" data-price="${l.price}" title="Not there any more: never offer this listing again">Gone</button></li>`).join("")}</ul><span class="small muted">From the scan of ${esc(ago(r.scan?.captured_at))}.</span>` : `<span class="small muted">No listing with exactly this roll in the latest scan (${esc(ago(r.scan?.captured_at))}). Scan the item again to check.</span>`;
  } catch (e) { out.innerHTML = `<span class="small neg">Could not read the listings: ${esc(e.message)}</span>`; }
}
