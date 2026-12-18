import { test } from "node:test";
import assert from "node:assert/strict";
import { nameVariants, wornPieces } from "./wear.mjs";

test("a top is also tried under the game's own name", () => {
  assert.deepEqual(nameVariants("Green China Top", "top"), ["Green China Top", "Green China"]);
  assert.deepEqual(nameVariants("Green China Pants", "bottom"), ["Green China Pants"]);
  assert.deepEqual(nameVariants("Maple Hat", "hat"), ["Maple Hat"]);
  assert.deepEqual(nameVariants("", "top"), []);
});

test("an overall replaces top and bottom; a top with a bottom keeps both", () => {
  const eq = { hat: { name: "H" }, top: { name: "T" }, bottom: { name: "B" }, overall: { name: "O" }, shoes: { name: "S" } };
  assert.deepEqual(wornPieces(eq).map((p) => p.slot), ["hat", "overall", "shoes"]);
  const { overall, ...rest } = eq;
  assert.deepEqual(wornPieces(rest).map((p) => p.slot), ["hat", "top", "bottom", "shoes"]);
  assert.deepEqual(wornPieces({ top: { name: "" } }), []);
});

import { pickHit } from "./wear.mjs";
test("pickHit finds a top and a pants by sub-category when the name differs", () => {
  const hits = [{ id: 1, name: "Green China", sub: "Top" }, { id: 2, name: "Green China Pants", sub: "Bottom" }];
  assert.equal(pickHit(hits, "Green China Top", "top")?.id, 1);
  assert.equal(pickHit(hits, "Green China Bottom", "bottom")?.id, 2);
  assert.equal(pickHit(hits, "Green China Top", "hat"), null);
});
test("a worn name with the hub's (top) suffix resolves to the top, not the bottom", () => {
  assert.deepEqual(nameVariants("Green China (top)", "top"), ["Green China"]);
  const hits = [{ id: 1, name: "Green China", sub: "Top" }, { id: 2, name: "Green China Pants", sub: "Bottom" }];
  assert.equal(pickHit(hits, "Green China", "bottom")?.id, 2);
});
