// Pure rules for which worn pieces go into the preview and which game item a name stands for (DOM-free, tested in wear.test.mjs).

/** Names to try for one worn piece, best first. The game calls a top just "Green China" where the hub says "Green China Top". */
export function nameVariants(name, slot = "") {
  const n = String(name || "").replace(/\s*\((top|bottom|pants|overall|skirt|shirt)\)\s*$/i, "").trim();   // the hub writes "Green China (top)"
  if (!n) return [];
  const out = [n];
  if (slot === "top" || slot === "overall") { const s = n.replace(/\s+(Top|Shirt|Overall)$/i, ""); if (s && s !== n) out.push(s); }
  if (slot === "bottom") { const s = n.replace(/\s+(Bottom|Skirt)$/i, ""); if (s && s !== n) out.push(s); }
  return out;
}

/** The pieces to draw from a slot -> { name, gameId } map: an overall replaces top and bottom; a top and a bottom are both kept. */
export function wornPieces(equips) {
  const list = Object.entries(equips || {}).map(([slot, e]) => ({ slot, name: e?.name || "", gameId: e?.gameId ?? null })).filter((p) => p.name);
  if (list.some((p) => p.slot === "overall")) return list.filter((p) => p.slot !== "top" && p.slot !== "bottom");
  return list;
}

/** The first three digits of the game ids of each worn slot. */
const SLOT_PREFIX = { hat: "100", earring: "103", top: "104", overall: "105", bottom: "106", shoes: "107", gloves: "108", cape: "110", claw: "147" };

/** The game id of a piece known only by name: an exact name among the game items of that slot, or null. */
export function gameIdFor(name, slot, items) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const prefix = SLOT_PREFIX[slot];
  if (!prefix) return null;
  for (const variant of nameVariants(name, slot)) {
    const hit = (items || []).find((g) => String(g.game_id).startsWith(prefix) && norm(g.name) === norm(variant));
    if (hit) return hit.game_id;
  }
  return null;
}
