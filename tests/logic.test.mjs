// Page rules, the hub caller (timeouts, remembered answers) and craft pricing: no DOM, no hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isWorn, makeSeq, needsRun, planSig, savedFromHub } from "../js/app/logic.mjs";
import { sinCall, sinLatest } from "../js/app/sin-api.mjs";
import { loadCraft } from "../js/app/craft.mjs";

test("wearing the worn piece again is recognised, so nothing is sold or reset", () => {
  assert.equal(isWorn({ hat: { item: "a" } }, "hat", "a"), true);
  assert.equal(isWorn({ hat: { item: "a" } }, "hat", "b"), false);
  assert.equal(isWorn({}, "hat", "a"), false);
});

test("an older run is stale", () => {
  const s = makeSeq(), a = s.next(), b = s.next();
  assert.equal(s.isCurrent(a), false);
  assert.equal(s.isCurrent(b), true);
});

test("the bargain hunt runs again only for new inputs or old rows", () => {
  const prev = { sig: "x", at: 1000 };
  assert.equal(needsRun(null, "x", 1000), true);
  assert.equal(needsRun(prev, "x", 2000), false);
  assert.equal(needsRun(prev, "y", 2000), true);
  assert.equal(needsRun(prev, "x", 62000), true);
  assert.notEqual(planSig({ budget: 1 }), planSig({ budget: 2 }));
});

test("a filter deleted on the hub stays deleted once the local list was uploaded", () => {
  assert.deepEqual(savedFromHub(["a"], true, () => ["a", "gone"]), ["a"]);
  assert.deepEqual(savedFromHub(["a"], false, () => ["a", "local"]), ["a", "local"]);
});

const answer = (body) => ({ ok: true, status: 200, json: async () => body });
const hanging = (_url, o) => new Promise((_r, reject) => o.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))));

test("a timeout is an error, not a silently replaced call", async () => {
  globalThis.fetch = hanging;
  await assert.rejects(sinLatest("/api/sin/state", { v: 0 }, { key: "t", timeout: 10 }), /did not answer in time/);
});

test("a remembered answer also stops the slower call in flight", async () => {
  globalThis.fetch = async () => answer({ v: 1 });
  await sinCall("/api/sin/state", { v: 1 }, { key: "m" });
  globalThis.fetch = hanging;
  const slow = sinLatest("/api/sin/state", { v: 2 }, { key: "m" });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(await sinCall("/api/sin/state", { v: 1 }, { key: "m" }), { v: 1 });
  assert.equal(await slow, null);
});

test("ingredient prices are read in chunks side by side", async () => {
  const asked = [];
  const ingredients = Array.from({ length: 70 }, (_, i) => ({ name: "Ore " + i, qty: 1 }));
  const craft = await loadCraft(async (path) => {
    if (path === "/api/crafting") return { recipes: [{ name: "Thing", available: true, cost: 1, ingredients }] };
    asked.push(path);
    return { items: [{ name: "Ore " + (asked.length === 1 ? 0 : 65), usual: 5 }] };
  });
  assert.equal(asked.length, 2);
  assert.equal(craft.prices.size, 2);
});
