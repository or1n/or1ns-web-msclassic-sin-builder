// Pure rules for which worn pieces go into the preview and which names to look up (DOM-free, tested in tests/wear.test.mjs).

/** Names to try for one worn piece, best first. The game calls a top just "Green China" where the hub says "Green China Top". */
export function nameVariants(name, slot = "") {
  const n = String(name || "").replace(/\s*\((top|bottom|pants|overall|skirt|shirt)\)\s*$/i, "").trim();   // the hub writes "Green China (top)"
  if (!n) return [];
  const out = [n];
  if (slot === "top" || slot === "overall") { const s = n.replace(/\s+(Top|Shirt|Overall)$/i, ""); if (s && s !== n) out.push(s); }
  if (slot === "bottom") { const s = n.replace(/\s+(Bottom|Skirt)$/i, ""); if (s && s !== n) out.push(s); }
  return out;
}

/** The pieces to draw from a slot -> { name } map: an overall replaces top and bottom; a top and a bottom are both kept. Returns [{ slot, name }]. */
export function wornPieces(equips) {
  const list = Object.entries(equips || {}).map(([slot, e]) => ({ slot, name: e?.name || "" })).filter((p) => p.name);
  if (list.some((p) => p.slot === "overall")) return list.filter((p) => p.slot !== "top" && p.slot !== "bottom");
  return list;
}

/** The maplestory.io sub-category a worn slot belongs to (used to accept a close name match for a top, bottom or overall). */
export const SUBCATEGORY = { top: "Top", bottom: "Bottom", overall: "Overall" };

/** Picks the hit for a piece: an exact name first, then (tops, bottoms, overalls only) a hit of the right sub-category whose words contain every word of the base name. */
export function pickHit(hits, name, slot = "") {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const sub0 = SUBCATEGORY[slot]; const exact = hits.find((h) => norm(h.name) === norm(name) && (!sub0 || h.sub === sub0));
  if (exact) return exact;
  const sub = SUBCATEGORY[slot]; if (!sub) return null;
  const words = norm(name).replace(/ (top|shirt|overall|bottom|skirt|pants)$/, "").split(" ").filter(Boolean);
  return hits.find((h) => h.sub === sub && words.every((x) => norm(h.name).split(" ").includes(x))) || null;
}
