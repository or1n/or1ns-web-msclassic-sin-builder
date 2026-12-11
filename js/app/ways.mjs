// "Every way to add damage": slot by slot, from the hub's market data (clean variants, sold prices) and the build's own damage formula.
// The maths is the hub's (formulas/sin/ranking.mjs); this only gathers the inputs and draws the table.
import { hub } from "/shared/js/hub.mjs";
import { esc, fmt, meso, table } from "/shared/js/bento.mjs";
import { TIERS as CAT_TIERS } from "/shared/js/scrolls-catalog.mjs";
import { slotWays, fillBudget, gearTotals, damageModel } from "/formulas/sin/ranking.mjs";
import { computeBuild, SLOT_ORDER, TIERS, itemById, scrollFor, slotsLeft, resaleOf } from "/formulas/sin/build.mjs";

const BOOKS = new Map();
const books = (id) => { if (!BOOKS.has(id)) BOOKS.set(id, hub(`/api/variants?item_id=${id}`, { ttl: 300000 }).then((d) => d.books || {}).catch(() => ({}))); return BOOKS.get(id); };
const hubIdOf = (i) => i.hubId || i.live?.hubId || null;
const destroyOf = (tier) => CAT_TIERS.find((t) => t.tier === tier)?.destroyOnFail ?? 0;   // chaos: 50% on failure (henesys.gg item pages)

/** host: element; kb, S: the builder's knowledge and state; canWear(item, slot); budgetLeft: mesos still free. */
export async function renderWays(host, { kb, S, canWear, budgetLeft, perSlot = 5 }) {
  host.innerHTML = `<p class="small muted">Pricing every way to add damage from the hub's market data…</p>`;
  const b = computeBuild(kb, S), model = damageModel(kb, S), totals = gearTotals(b);
  const all = [];
  for (const slot of SLOT_ORDER) {
    const e = S.equips?.[slot], worn = itemById(kb, e?.item), part = b.parts.find((p) => p.slot === slot);
    const scrollsByStat = Object.fromEntries((kb.scroll_stats[slot] || []).map((st) => [st, TIERS.map((t) => { const sc = scrollFor(kb, slot, st, t); return sc && { ...sc, label: t[0].toUpperCase() + t.slice(1) + " " + Math.round(sc.success * 100) + "% " + st, destroyOnFail: sc.destroyOnFail ?? destroyOf(t) }; }).filter(Boolean)]));
    const cands = kb.items.filter((i) => i.slot === slot && hubIdOf(i) && !i.variantOf && canWear(i, slot)).sort((x, y) => (y.level ?? 0) - (x.level ?? 0));
    const seen = new Set(), pick = [];
    for (const i of [worn, ...cands]) { const h = i && hubIdOf(i); if (h && !seen.has(h) && pick.length < perSlot) { seen.add(h); pick.push(i); } }
    const candidates = await Promise.all(pick.map(async (i) => ({ name: i.name, hubId: hubIdOf(i), base: i.base || {}, books: await books(hubIdOf(i)) })));
    const wornInfo = worn ? { name: worn.name, stats: { watk: part?.watk, luk: part?.luk, dex: part?.dex, str: part?.str, critRate: part?.critRate, critDmg: part?.critDmg }, slotsLeft: slotsLeft(kb, slot, e), resale: e?.owned ? resaleOf(worn.price) : num(worn.price) } : null;
    all.push(...slotWays({ model, totals, slot, worn: wornInfo, scrollsByStat, candidates }));
  }
  const ways = all.filter((w) => w.damage > 0.5);
  const plan = fillBudget(ways, Math.max(0, budgetLeft));
  const cols = [
    { key: "slot", label: "Slot" }, { key: "kind", label: "Way" },
    { key: "what", label: "What", cell: (w) => `${esc(w.what)}${w.note ? `<br><span class="small muted">${esc(w.note)}</span>` : ""}` },
    { key: "damage", label: "+ avg damage", num: true, cell: (w) => fmt(w.damage, 0) },
    { key: "cost", label: "Net cost", num: true, title: "Buy price and expected scroll spend, less what you get back for the piece it replaces", cell: (w) => meso(w.cost) },
    { key: "perM", label: "Damage per 1M", num: true, cell: (w) => (w.perM === Infinity ? "free" : fmt(w.perM, 1)) },
  ];
  host.innerHTML = `<p class="small">With ${meso(budgetLeft)} left: ${plan.pick.length ? `${plan.pick.map((w) => esc(w.what)).join("; ")}, for about +${fmt(plan.damage, 0)} average damage (${meso(plan.spent)}).` : "nothing on the market adds damage within it."}</p>
    ${table({ columns: cols, rows: ways, sort: { key: "perM", dir: -1 }, empty: "No way found: scan the slots' items on cozy.markets first." })}
    <p class="small muted">Damage: this build's own formula. Prices: clean asks and sales of the last 30 days (hub), scroll prices from the market; chaos counts the item it can destroy. Bargains: listed at least 15% under what that exact roll sold for (3+ sales).</p>`;
}
const num = (v) => (Number.isFinite(v) ? v : 0);
