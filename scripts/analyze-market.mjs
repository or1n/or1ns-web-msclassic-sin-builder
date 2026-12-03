// Reads a market export CSV (Cozy_Market_Logic_<id>.csv or the extension's export) and writes a summary JSON.
// Usage: node scripts/analyze-market.mjs <input.csv> <itemId> <item name> [data/market/out.json]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parseLogicCsv, cleanRows, summarize, confidence } from "../js/market/analyze.mjs";

const [, , input, itemId, name = "", out = `data/market/item-${itemId}.json`] = process.argv;
if (!input || !itemId) {
  console.error("usage: node scripts/analyze-market.mjs <input.csv> <itemId> <item name> [out.json]");
  process.exit(1);
}
const raw = parseLogicCsv(readFileSync(input, "utf8"));
const { kept, dropped } = cleanRows(raw);
const summary = summarize(kept);
const result = {
  item_id: Number(itemId),
  item_name: name,
  source: `cozy.markets/items/${itemId} (listings export, 24h window, your own export)`,
  source_file: input.split(/[\\/]/).pop(),
  analysed_at: new Date().toISOString(),
  window_days_in_export: 1,
  rows_in_file: raw.length,
  rows_used: kept.length,
  dropped,
  rule: "dropped: no W.Att, and prices under 10% of the median of their W.Att group",
  confidence_1d: confidence(kept.length, 1),
  confidence_7d: "need a 7-day export",
  confidence_30d: "need a 30-day export",
  summary,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(`wrote ${out}: ${kept.length} of ${raw.length} rows used; dropped ${JSON.stringify(dropped)}`);
