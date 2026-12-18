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
