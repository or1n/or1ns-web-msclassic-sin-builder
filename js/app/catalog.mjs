// What the builder can buy: every scroll worth using (with the numbers henesys.gg states and cozy.markets prices) and
// pre-scrolled versions of each item as they are actually listed. Both are added to the knowledge file's lists.
import { hub } from "../../../../../shared/js/hub.mjs";
import { isFresh } from "../../../../../shared/js/fresh-listings.mjs";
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

const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); const p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };

/**
 * Can this state exist? Every stat above what the item drops with (its range maximum) must come from scrolls, each scroll uses a
 * slot, so scrolled stats need used slots: stat gain <= used slots x the biggest gain of one scroll for that stat. A stat no scroll adds
 * (e.g. M.DEF on an earring) can never be above the item's own range. DEX +10 with all 5 slots still free is therefore impossible.
 */
const RANGE_KEY = { watk: "watk", luk: "luk", dex: "dex", str: "str", int: "int", wdef: "wdef", mdef: "mdef", acc: "acc", avoid: "avoid", speed: "speed", jump: "jump", critDmg: "critDamage", critRate: "critRate" };
function isClean(cell, item, facts) {
  const maxSlots = facts.slots?.value ?? item.slots;
  if (maxSlots == null || cell.slots !== maxSlots) return false;
  return Object.entries(cell.base).every(([k, v]) => { const rk = RANGE_KEY[k] || k; const dropMax = facts[`range_${rk}_max`]?.value ?? facts[rk]?.value; const value = k === "critDmg" || k === "critRate" ? v * 100 : v; return dropMax != null && value <= dropMax + 1e-9; });
}
function possible(cell, item, facts, kb) {
  const maxSlots = facts.slots?.value ?? item.slots;
  if (maxSlots == null) return true;
  if (cell.slots > maxSlots) return false;
  const used = maxSlots - cell.slots;
  for (const [k, v] of Object.entries(cell.base)) {
    const rk = RANGE_KEY[k] || k;
    const dropMax = facts[`range_${rk}_max`]?.value ?? facts[rk]?.value ?? (item.base?.[k] != null ? (k === "critDmg" || k === "critRate" ? item.base[k] * 100 : item.base[k]) : 0);
    const value = k === "critDmg" || k === "critRate" ? v * 100 : v;
    const extra = value - dropMax;
    if (!(extra > 1e-9)) continue;
    const best = Math.max(0, ...kb.scrolls.filter((x) => x.slot === item.slot && x.stat === k && x.gain > 0).map((x) => x.gain * (k === "critDmg" || k === "critRate" ? 100 : 1)));
    if (!(best > 0) || Math.ceil(extra / best - 1e-9) > used) return false;
  }
  return true;
}

/**
 * Pre-scrolled versions of an item as the market lists them: one variant per (stats, slots left). Only the last 6 hours count
 * (older listings are mostly sold or gone), mistakes and bait are dropped, and each variant keeps the cheapest real listing so you can find it.
 */
// The market the builder looks at: listings of the last 6 hours (older ones are mostly sold), the cheapest of the last hour when there is one.
export const MARKET_WINDOW_MIN = 6 * 60;
const MAX_VARIANTS = 12;
async function variantsFor(item, hubId, kb, ttl = 60000) {
  let data, facts = {};
  try { data = await hub(`/api/listings?item_id=${hubId}`, { ttl }); } catch { return []; }
  try { const h = (await hub(`/api/items/${hubId}`, { ttl: 60000 })).item; item = { ...item, hubName: h?.name || item.name }; const st = await hub(`/api/item-stats?names=${encodeURIComponent(item.hubName)}`, { ttl: 60000 }); facts = Object.values(st.stats || {})[0] || {}; } catch { /* without ranges only the basic checks run */ }
  const day = (data.listings || []).filter((l) => isFresh(l, MARKET_WINDOW_MIN) && l.price > 0);
  // a clean copy (all slots left) sets the floor: a scrolled copy of the same item never really sells far below it
  const maxSlots = Math.max(0, ...day.map((l) => l.slots ?? l.stats?.slots).filter(Number.isFinite));
  const cleanPrices = day.filter((l) => (l.slots ?? l.stats?.slots) === maxSlots).map((l) => l.price);
  const floor = cleanPrices.length >= 2 ? quantile(cleanPrices, 0.5) * 0.6 : 0;
  const cells = new Map();
  for (const l of day) {
    const st = l.stats || {};
    const slots = l.slots ?? st.slots;
    if (!Number.isFinite(slots)) continue;
    const base = {};
    for (const k of ["watk", "luk", "dex", "str", "int", "wdef", "mdef", "acc", "avoid", "speed", "jump"]) if (Number.isFinite(st[k])) base[k] = st[k];
    if (Number.isFinite(st.critDamage)) base.critDmg = st.critDamage / 100;
    if (Number.isFinite(st.critRate)) base.critRate = st.critRate / 100;
    if (!Object.keys(base).length) continue;
    const key = JSON.stringify([base, slots]);
    if (!cells.has(key)) cells.set(key, { base, slots, rows: [] });
    cells.get(key).rows.push(l);
  }
  /** @type {{ base: Record<string, number>, cleanBase: Record<string, number>, [k: string]: any }[]} */
  const out = [];
  for (const c of cells.values()) {
    if (!possible(c, item, facts, kb)) continue;
    if (isClean(c, item, facts)) continue;                              // an unscrolled copy is just the item itself, not a "variant"                       // a state no sequence of scrolls could produce is a misread or a fake
    const med = quantile(c.rows.map((r) => r.price), 0.5);
    const sane = c.rows.filter((r) => r.price >= med * 0.5 && r.price <= med * 3 && r.price >= floor);      // drop mistakes and bait
    if (sane.length < 2) continue;
    // the price to BUY at comes from the last hour's listings of this variant; with none that recent, from the rest of the day
    const hour = sane.filter((r) => isFresh(r));
    const use = hour.length ? hour : sane;
    const cheapest = [...use].sort((x, y) => x.price - y.price)[0];
    out.push({ cleanBase: Object.fromEntries(Object.keys(c.base).map((k) => { const rk = RANGE_KEY[k] || k; const v = facts[rk]?.value; return [k, v == null ? 0 : (k === "critDmg" || k === "critRate" ? v / 100 : v)]; })), hubName: item.hubName, base: c.base, slots: c.slots, price: Math.round(quantile(use.map((r) => r.price), 0.25)), n: sane.length, freshN: hour.length,
      listing: { hubId, sig: cheapest.sig ?? `${cheapest.price}|${cheapest.listed_at}|${cheapest.channel}|${cheapest.room}`, price: cheapest.price, listed_at: cheapest.listed_at ?? null, channel: cheapest.channel ?? null, room: cheapest.room ?? null, map_name: cheapest.map_name ?? null, shop: cheapest.shop ?? null, shop_title: cheapest.shop_title ?? null } });
  }
  // the best few: most main-stat for the money
  const main = item.slot === "claw" || item.slot === "gloves" ? "watk" : "luk";
  return out.sort((a, b) => (b.base[main] ?? 0) - (a.base[main] ?? 0) || a.price - b.price).slice(0, MAX_VARIANTS);
}

/** Adds the pre-scrolled variants as items of their own ("buy it already scrolled"). */
export async function addVariants(kb, maxLevel = 60, onProgress = (/** @type {number} */ _done, /** @type {number} */ _total) => {}, { ttl = 60000 } = {}) {
  // one run per hub item, from a clean entry (not a workbook "pre-scrolled" or "roll" entry, which would carry made-up stats)
  const seenHub = new Set();
  const base = kb.items.filter((i) => !i.variantOf && !/pre-scrolled|roll[)]/i.test(i.name) && (i.hubId || i.live?.hubId) && (i.level == null || i.level <= maxLevel) && ["claw", "gloves", "cape", "earring", "hat", "shoes", "top", "bottom", "overall"].includes(i.slot)).filter((i) => { const h = i.hubId || i.live.hubId; if (seenHub.has(h)) return false; seenHub.add(h); return true; });
  let scanned = new Set();
  try { scanned = new Set((await hub("/api/scanned-items?limit=5000", { ttl: 30000 })).items.filter((i) => i.listing_count > 0).map((i) => i.id)); } catch { /* optional */ }
  const todo = base.filter((i) => scanned.has(i.hubId || i.live.hubId));
  const added = [];
  let idx = 0, doneN = 0; onProgress(0, todo.length);
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (idx < todo.length) {
      const it = todo[idx++];
      const vs = await variantsFor(it, it.hubId || it.live.hubId, kb, ttl); onProgress(++doneN, todo.length);
      for (const v of vs) {
        // name it by what the scrolling added compared with a clean one, e.g. "+8 W.ATK, +4 LUK"
        const diff = Object.entries(v.base).map(([k, x]) => /** @type {[string, number]} */ ([k, x - ((v.cleanBase || it.base || {})[k] || 0)])).filter(([, d]) => d > 1e-9).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k, d]) => (PCT_STATS.has(k) ? "+" + Math.round(d * 100) + "% " : "+" + d + " ") + (STAT_LABEL[k] || k));
        added.push({ ...it, id: `${it.id}@${Object.entries(v.base).map(([k, x]) => k + x).join("")}/${v.slots}`, variantOf: it.id, name: `${v.hubName || it.name} (${diff.length ? diff.join(", ") : "as listed"}, ${v.slots} slots left)`, base: { ...v.base }, slots: v.slots, price: v.price, live: undefined, source: `${v.n} cozy.markets listings (pre-scrolled)`, status: "site data", listing: v.listing, note: "bought already scrolled" });
      }
    }
  }));
  kb.items.push(...added);
  return added.length;
}
