// What the builder can buy: every scroll worth using (with the numbers henesys.gg states and cozy.markets prices) and
// pre-scrolled versions of each item as they are actually listed. Both are added to the knowledge file's lists.
import { hub } from "../../../../../shared/js/hub.mjs";
import { FAMILY, TIERS, SIN_STATS, STAT_LABEL, norm } from "../../../../../shared/js/scrolls-catalog.mjs";

const PCT_STATS = new Set(["critRate", "critDmg"]);   // the site says "+1", the maths wants 0.01

/** kb.scrolls from the facts file (gain, odds, destroy chance) and the hub's usual scroll prices. */
export function buildScrollCatalog(kb, hubScrolls, facts) {
  const byName = new Map(hubScrolls.map((h) => [norm(h.name), h]));
  const fact = new Map((facts?.scrolls || []).map((f) => [norm(f.name), f]));
  const rows = [];
  for (const [slot, fam] of Object.entries(FAMILY)) {
    for (const stat of Object.keys(fam)) {
      if (!SIN_STATS.includes(stat)) continue;
      if (slot === "shoes" && stat !== "jump") continue;       // shoes: jump only, speed comes from potions and haste
      for (const t of TIERS) {
        const name = `${fam[stat]} Scroll: ${t.label}`;
        const f = fact.get(norm(name)), h = byName.get(norm(name));
        const old = kb.scrolls.find((x) => x.slot === slot && x.stat === stat && x.tier === t.tier);
        const gain = f?.gain != null ? (PCT_STATS.has(stat) ? f.gain / 100 : f.gain) : old?.gain ?? null;
        const price = h?.usual ?? old?.price ?? null;
        if (gain == null) continue;
        rows.push({ slot, stat, tier: t.tier, name, success: f?.success ?? old?.success ?? t.success, gain, price, destroyOnFail: f?.destroyOnFail ?? t.destroyOnFail, hubId: h?.id ?? null, source: f ? "henesys.gg item page" + (h?.usual != null ? " + cozy.markets price" : "") : old?.source || "workbook", status: f ? "site data" : old?.status || "workbook" });
      }
    }
  }
  kb.scrolls = rows;
  kb.scroll_stats = {};
  for (const slot of Object.keys(FAMILY)) kb.scroll_stats[slot] = [...new Set(rows.filter((r) => r.slot === slot && r.price != null).map((r) => r.stat))];
}

const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); const p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };

/** Pre-scrolled versions of an item as the market lists them: one variant per (stats, slots left) with at least 2 sane listings. */
async function variantsFor(item, hubId) {
  let data;
  try { data = await hub(`/api/listings?item_id=${hubId}`, { ttl: 60000 }); } catch { return []; }
  const cells = new Map();
  for (const l of data.listings || []) {
    const st = l.stats || {};
    const slots = l.slots ?? st.slots;
    if (!Number.isFinite(slots) || !(l.price > 0)) continue;
    const base = {};
    for (const k of ["watk", "luk", "dex", "str", "int", "wdef", "mdef", "acc", "avoid", "speed", "jump"]) if (Number.isFinite(st[k])) base[k] = st[k];
    if (Number.isFinite(st.critDamage)) base.critDmg = st.critDamage / 100;
    if (Number.isFinite(st.critRate)) base.critRate = st.critRate / 100;
    if (!Object.keys(base).length) continue;
    const key = JSON.stringify([base, slots]);
    if (!cells.has(key)) cells.set(key, { base, slots, prices: [] });
    cells.get(key).prices.push(l.price);
  }
  const out = [];
  for (const c of cells.values()) {
    const med = quantile(c.prices, 0.5);
    const sane = c.prices.filter((p) => p >= med * 0.5 && p <= med * 3);      // drop mistakes and bait
    if (sane.length < 2) continue;
    out.push({ base: c.base, slots: c.slots, price: Math.round(quantile(sane, 0.25)), n: sane.length });
  }
  // the best few: most main-stat for the money
  const main = item.slot === "claw" || item.slot === "gloves" ? "watk" : "luk";
  return out.sort((a, b) => (b.base[main] ?? 0) - (a.base[main] ?? 0) || a.price - b.price).slice(0, 6);
}

/** Adds the pre-scrolled variants as items of their own ("buy it already scrolled"). */
export async function addVariants(kb, maxLevel = 60) {
  const base = kb.items.filter((i) => !i.variantOf && (i.hubId || i.live?.hubId) && (i.level == null || i.level <= maxLevel) && ["claw", "gloves", "cape", "earring", "hat", "shoes", "top", "bottom", "overall"].includes(i.slot));
  let scanned = new Set();
  try { scanned = new Set((await hub("/api/scanned-items", { ttl: 30000 })).items.filter((i) => i.listing_count > 0).map((i) => i.id)); } catch { /* optional */ }
  const todo = base.filter((i) => scanned.has(i.hubId || i.live.hubId));
  const added = [];
  let idx = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (idx < todo.length) {
      const it = todo[idx++];
      for (const v of await variantsFor(it, it.hubId || it.live.hubId)) {
        // name it by what the scrolling added compared with a clean one, e.g. "+8 W.ATK, +4 LUK"
        const diff = Object.entries(v.base).map(([k, x]) => [k, x - ((it.base || {})[k] || 0)]).filter(([, d]) => d > 1e-9).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k, d]) => (PCT_STATS.has(k) ? "+" + Math.round(d * 100) + "% " : "+" + d + " ") + (STAT_LABEL[k] || k));
        added.push({ ...it, id: `${it.id}@${Object.entries(v.base).map(([k, x]) => k + x).join("")}/${v.slots}`, variantOf: it.id, name: `${it.name} (${diff.length ? diff.join(", ") : "as listed"}, ${v.slots} slots left)`, base: { ...(it.base || {}), ...v.base }, slots: v.slots, price: v.price, live: undefined, source: `${v.n} cozy.markets listings (pre-scrolled)`, status: "site data", note: "bought already scrolled" });
      }
    }
  }));
  kb.items.push(...added);
  return added.length;
}
