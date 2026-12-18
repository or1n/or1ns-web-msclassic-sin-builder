// Pure rules for which worn pieces go into the preview and which names to look up (DOM-free, tested in tests/wear.test.mjs).

/** Names to try for one worn piece, best first. The game calls a top just "Green China" where the hub says "Green China Top". */
export function nameVariants(name, slot = "") {
  const n = String(name || "").trim();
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
