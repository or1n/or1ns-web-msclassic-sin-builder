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

import { gameIdFor } from "./wear.mjs";
test("a name is matched among the game items of its slot", () => {
  const items = [{ game_id: 1040001, name: "Green China" }, { game_id: 1060001, name: "Green China Pants" }, { game_id: 1002001, name: "Green China" }];
  assert.equal(gameIdFor("Green China Top", "top", items), 1040001);
  assert.equal(gameIdFor("Green China Pants", "bottom", items), 1060001);
  assert.equal(gameIdFor("Green China (top)", "top", items), 1040001);
  assert.equal(gameIdFor("Green China", "shoes", items), null);
  assert.equal(gameIdFor("Green China", "pet", items), null);
});

test("a worn piece keeps its game id", () => {
  assert.deepEqual(wornPieces({ hat: { name: "H", gameId: 1002001 } }), [{ slot: "hat", name: "H", gameId: 1002001 }]);
});
