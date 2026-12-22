// Sin Builder keeps its saved stat filters on the hub like Market (T20): load at start, save on every change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../js/app/market-view.mjs", import.meta.url), "utf8");

test("Sin Builder loads and saves saved filters through the shared hub module", () => {
  assert.match(src, /from "\/shared\/js\/saved-filters-hub\.mjs"/);
  assert.match(src, /loadHubFilters\(\)\.then/);
  assert.match(src, /onSaved:[^\n]*saveHubFilters\(l\)/);
  assert.match(src, /mergeSaved\(r\.saved, HF\.saved\)/);
});
