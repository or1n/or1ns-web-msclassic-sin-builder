// What the builder can buy: every scroll worth using (with the numbers henesys.gg states and cozy.markets prices) and
// pre-scrolled versions of each item as they are actually listed. Both are added to the knowledge file's lists.
import { hubPost } from "../../../../../shared/js/hub.mjs";
import { scrollPrice } from "../../../../../shared/js/scroll-market.mjs";
import { FAMILY, TIERS, SIN_STATS, STAT_LABEL, norm } from "../../../../../shared/js/scrolls-catalog.mjs";

const PCT_STATS = new Set(["critRate", "critDmg"]);   // the site says "+1", the maths wants 0.01

/** kb.scrolls from the facts file (gain, odds, destroy chance) and the hub's usual scroll prices. */
export function buildScrollCatalog(kb, hubScrolls, facts, market = null, npc = {}) {
  const byName = new Map(hubScrolls.map((h) => [norm(h.name), h]));
  const fact = new Map((facts?.scrolls || []).map((f) => [norm(f.name), f]));
  const rows = [];
  for (const [slot, fam] of Object.entries(FAMILY)) {
    for (const stat of Object.keys(fam)) {
      if (!SIN_STATS.includes(stat)) continue;
      for (const t of TIERS) {
        const name = `${fam[stat]} Scroll: ${t.label}`;
        const f = fact.get(norm(name)), h = byName.get(norm(name));
        const old = kb.scrolls.find((x) => x.slot === slot && x.stat === stat && x.tier === t.tier);
        // every scroll family climbs +1 / +2 / +3 / +4 (Complete Scrolling Guide) unless the site says otherwise, so a scroll the data has no gain for (shoes Speed) is still offered
        const std = { lesser: 1, intermediate: 2, greater: 3, chaos: 4 }[t.tier];
        const gain = f?.gain != null ? (PCT_STATS.has(stat) ? f.gain / 100 : f.gain) : old?.gain ?? (std != null ? (PCT_STATS.has(stat) ? std / 100 : std) : null);
        // price = what it costs on the market now (cheap end of the last 24 h of listings); nobody listing it means it is not available
        const mk = market && h ? scrollPrice(market.get(h.id), h.usual) : null;
        let price = mk ? mk.price : h?.usual ?? old?.price ?? null;
        const shop = npc[norm(name)];                                   // an NPC may sell the Lesser scroll cheaper than the market
        const useShop = !!shop && (price == null || shop.price < price); if (useShop) price = shop.price;
        if (gain == null) continue;
        rows.push({ slot, stat, tier: t.tier, name, success: f?.success ?? old?.success ?? t.success, gain, price, destroyOnFail: f?.destroyOnFail ?? t.destroyOnFail, hubId: h?.id ?? null, source: f ? "henesys.gg item page" + (h?.usual != null ? " + cozy.markets price" : "") : old?.source || "workbook", status: f ? "site data" : old?.status || "workbook" });
      }
    }
  }
  kb.scrolls = rows;
  kb.scroll_stats = {};
  for (const slot of Object.keys(FAMILY)) kb.scroll_stats[slot] = [...new Set(rows.filter((r) => r.slot === slot && r.price != null).map((r) => r.stat))];
}

// The market the builder looks at: listings of the last 6 hours (the hub builds the variants of every item in one call, lib/sin-variants.mjs).
export const MARKET_WINDOW_MIN = 6 * 60;

/** The biggest gain one scroll gives, per slot and stat: the hub needs it to drop states no scrolls could produce. */
function scrollGains(kb) {
  const out = {};
  for (const x of kb.scrolls) if (x.gain > 0) (out[x.slot] ??= {})[x.stat] = Math.max(out[x.slot]?.[x.stat] ?? 0, x.gain);
  return out;
}

/** Adds the pre-scrolled variants as items of their own ("buy it already scrolled"). */
export async function addVariants(kb, maxLevel = 60, onProgress = (/** @type {number} */ _done, /** @type {number} */ _total) => {}, { ttl = 60000 } = {}) {
  // one run per hub item, from a clean entry (not a workbook "pre-scrolled" or "roll" entry, which would carry made-up stats)
  const seenHub = new Set();
  const base = kb.items.filter((i) => !i.variantOf && !/pre-scrolled|roll[)]/i.test(i.name) && (i.hubId || i.live?.hubId) && (i.level == null || i.level <= maxLevel) && ["claw", "gloves", "cape", "earring", "hat", "shoes", "top", "bottom", "overall"].includes(i.slot)).filter((i) => { const h = i.hubId || i.live.hubId; if (seenHub.has(h)) return false; seenHub.add(h); return true; });
  const added = [];
  onProgress(0, base.length);
  const body = { items: base.map((i) => ({ hubId: i.hubId || i.live.hubId, slot: i.slot, slots: i.slots ?? null, base: i.base || {} })), gains: scrollGains(kb) };
  let found = {};
  try { if (body.items.length) found = (await hubPost("/api/sin/variants", body, { ttl, timeout: 30000 })).items || {}; } catch { /* without variants the builder still works */ }
  for (const it of base) {
    const hubId = it.hubId || it.live.hubId, got = found[hubId];
    for (const v of got?.variants || []) {
      // name it by what the scrolling added compared with a clean one, e.g. "+8 W.ATK, +4 LUK"
      const diff = Object.entries(v.base).map(([k, x]) => /** @type {[string, number]} */ ([k, x - ((v.cleanBase || it.base || {})[k] || 0)])).filter(([, d]) => d > 1e-9).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k, d]) => (PCT_STATS.has(k) ? "+" + Math.round(d * 100) + "% " : "+" + d + " ") + (STAT_LABEL[k] || k));
      added.push({ ...it, id: `${it.id}@${Object.entries(v.base).map(([k, x]) => k + x).join("")}/${v.slots}`, variantOf: it.id, name: `${got.name || it.name} (${diff.length ? diff.join(", ") : "as listed"}, ${v.slots} slots left)`, base: { ...v.base }, slots: v.slots, price: v.price, live: undefined, source: `${v.n} cozy.markets listings (pre-scrolled)`, status: "site data", listing: { ...v.listing, hubId }, note: "bought already scrolled" });
    }
  }
  onProgress(base.length, base.length);
  kb.items.push(...added);
  return added.length;
}
