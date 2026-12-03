// Imports an .xlsx workbook into data/<name>.json: every sheet as rows of values (formulas dropped).
// An .xlsx is a zip. Unzip it first (PowerShell: Expand-Archive), then point this script at the folder:
//   node scripts/import-xlsx.mjs <unzipped-folder> data/assassin-workbook.json "<source name>"
// Output keeps the workbook's own cell refs (A1, B4 ...) so every number can be traced to its sheet and cell.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const [, , folder, outFile, sourceName = "workbook"] = process.argv;
if (!folder || !outFile) {
  console.error("usage: node scripts/import-xlsx.mjs <unzipped-folder> <out.json> [source name]");
  process.exit(1);
}

const decode = (s) => s
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, "&");

const sharedStrings = [];
const sstPath = `${folder}/xl/sharedStrings.xml`;
if (existsSync(sstPath)) {
  const sst = readFileSync(sstPath, "utf8");
  for (const m of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    sharedStrings.push(decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("")));
  }
}

const workbook = readFileSync(`${folder}/xl/workbook.xml`, "utf8");
const rels = readFileSync(`${folder}/xl/_rels/workbook.xml.rels`, "utf8");
const relTarget = {};
for (const tag of rels.match(/<Relationship [^>]*>/g) || []) {
  const id = (tag.match(/Id="([^"]+)"/) || [])[1];
  const target = (tag.match(/Target="([^"]+)"/) || [])[1];
  if (id && target) relTarget[id] = target;
}

const sheets = {};
for (const m of workbook.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
  const name = decode(m[1]);
  const target = relTarget[m[2]];
  const file = target.startsWith("/") ? `${folder}${target}` : `${folder}/xl/${target}`;
  const xml = readFileSync(file, "utf8");
  const cells = {};
  for (const c of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, col, row, attrs, body = ""] = c;
    const type = (attrs.match(/t="([^"]+)"/) || [])[1];
    const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
    const inline = (body.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/) || [])[1];
    let value;
    if (inline !== undefined) value = decode(inline);
    else if (v === undefined) continue;
    else if (type === "s") value = sharedStrings[Number(v)];
    else if (type === "str" || type === "e") value = decode(v);
    else if (type === "b") value = v === "1";
    else value = Number(v);
    if (value === "" || value === undefined) continue;
    (cells[row] ??= {})[col] = value;
  }
  const rows = Object.keys(cells).map(Number).sort((a, b) => a - b)
    .map((r) => ({ row: r, cells: cells[r] }));
  sheets[name] = rows;
}

const out = {
  source: sourceName,
  imported_at: new Date().toISOString(),
  note: "Values only. Formulas are not kept; the numbers are as the workbook showed them when saved.",
  sheets,
};
writeFileSync(outFile, JSON.stringify(out, null, 1) + "\n", "utf8");
console.log(`wrote ${outFile}: ${Object.keys(sheets).length} sheets`);
