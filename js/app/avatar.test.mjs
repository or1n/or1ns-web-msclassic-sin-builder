// The preview's addresses and picker tiles: everything points at the hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadLooks, avatarSrc, lookIcon, lookName, lookColor, lookPieces, skinOf, idForLookName, SKINS } from "./avatar.mjs";

const answer = { available: true, skins: [2000], hair: [{ id: 30000, name: "Black Toben Hair", gender: "male" }, { id: 30001, name: "Red Toben Hair", gender: "male" }, { id: 31000, name: "Black Sammy Hair", gender: "female" }], face: [{ id: 20000, name: "Motivated Look (Black)", gender: "male" }] };

test("without an extract there are no styles", async () => {
  assert.deepEqual(await loadLooks(async () => ({ available: false })), { available: false, hair: [], face: [] });
  assert.equal((await loadLooks(async () => { throw new Error("off"); })).available, false);
});

test("names, colours and gendered tiles come from the hub's list", async () => {
  const looks = await loadLooks(async () => answer);
  assert.equal(lookName(30001), "Toben");
  assert.equal(lookColor(30001), "Red");
  assert.equal(lookName(20000), "Motivated Look");
  assert.equal(idForLookName("Black Toben", "hair"), 30000);
  assert.equal(lookColor(30024), "Green");   // no colour in the game's name: read from the id
  assert.equal(lookColor(20800), "White");
  const tiles = lookPieces(looks, { gender: "male" });
  assert.deepEqual(tiles.filter((t) => t.slot === "hair").map((t) => t.id), ["30000"]);
  assert.equal(tiles.filter((t) => t.slot === "skin").length, SKINS.length);
  assert.ok(tiles.every((t) => t.icon.includes("/api/avatar/part/")));
});

test("the preview address holds ids only; old skin ids are read by their colour", async () => {
  await loadLooks(async () => answer);
  assert.ok(avatarSrc({ skin: 2001, hairId: 30001, faceId: 20000 }, [1002001, 1002001, null, "x", 5]).endsWith("/api/avatar/look?skin=2001&hair=30001&face=20000&items=1002001"));
  assert.ok(avatarSrc({ hairName: "Black Toben Hair" }).includes("hair=30000&face=20021"));
  assert.ok(lookIcon(30000).endsWith("/api/avatar/part/30000"));
  assert.equal(skinOf({ skinId: 2009 }), 2005);
  assert.equal(skinOf({ skinId: 2009, skin: 2009 }), 2009);
  assert.equal(skinOf(undefined), 2000);
});
