// Craft or buy: an item with a recipe you can make (your crafting level reaches it) costs the recipe's fee plus its ingredients at market price
// (an ingredient that is itself craftable is made when that is cheaper). When that beats the market price, the item's price becomes the crafting cost.
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export async function loadCraft(hub) {
  const d = await hub("/api/crafting", { ttl: 600000 });
  const recipes = d.recipes || [], byName = new Map();
  for (const r of recipes) if (r.available) { const k = norm(r.name); if (!byName.has(k) || byName.get(k).cost > r.cost) byName.set(k, r); }
  const names = [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.name)))];
  const prices = new Map();
  const chunks = []; for (let i = 0; i < names.length; i += 60) chunks.push(names.slice(i, i + 60));
  await Promise.all(chunks.map(async (chunk) => {
    try { const r = await hub(`/api/items/lookup?names=${encodeURIComponent(chunk.join("|"))}`, { ttl: 30000 }); for (const x of r.items || []) if (x.usual != null) prices.set(norm(x.name), x.usual); } catch { /* ingredient prices are optional */ }
  }));
  return { recipes, byName, prices };
}
/** levels: { smithing: 5, ... }. Returns { cost, steps } or null when it cannot be made or an ingredient has no price. */
export function craftCost(craft, name, levels, depth = 0, seen = new Set()) {
  const key = norm(name), r = craft.byName.get(key);
  const market = craft.prices.get(key) ?? null;
  let made = null;
  if (r && depth < 4 && !seen.has(key) && (Number(levels?.[r.discipline.toLowerCase()]) || 0) >= r.level) {
    const sub = new Set(seen).add(key); let total = r.cost, steps = [], ok = true;
    for (const ing of r.ingredients) {
      const m = craft.prices.get(norm(ing.name)) ?? null, c = craftCost(craft, ing.name, levels, depth + 1, sub);
      const unit = c && (m == null || c.cost < m) ? c.cost : m;
      if (unit == null) { ok = false; break; }
      total += unit * ing.qty; steps.push({ name: ing.name, qty: ing.qty, unit, crafted: !!(c && (m == null || c.cost < m)) });
    }
    if (ok) made = { cost: total, discipline: r.discipline, level: r.level, steps, fee: r.cost };
  }
  if (made && (market == null || made.cost < market)) return made;
  return market != null ? { cost: market, market: true, steps: [] } : null;
}
/** Re-prices the equips in kb: price = the cheaper of market and crafting. */
export function applyCraft(kb, craft, levels) {
  for (const it of kb.items) {
    if (it.marketPrice === undefined) it.marketPrice = it.price ?? null;
    it.price = it.marketPrice; it.crafted = null;
    if (!craft || it.slot === "pet") continue;
    const c = craftCost(craft, it.name, levels);
    if (c && !c.market && (it.marketPrice == null || c.cost < it.marketPrice)) { it.price = c.cost; it.crafted = c; }
  }
}
