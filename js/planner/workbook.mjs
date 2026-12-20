// Assassin workbook page: shows the imported workbook (data/assassin-workbook.json) and re-checks its damage numbers
// with js/planner/damage.mjs. Column letters are the workbook's own cell columns, so any number can be traced back.
import { sinCalc } from "../app/sin-api.mjs";
import { renderFooter } from "../../../../../shared/js/footer.mjs";
import { html, fresh } from "../../../../../shared/js/view.mjs";
import { cleanRows, summarize } from "../market/analyze.mjs";

/** @param {string} id @returns {any} */
const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d }) : n ?? "");
const sub = (text) => html`<p class="tile__sub">${text}</p>`;

// Sheet rows -> objects keyed by column letter, from the first data row after `headerRow`.
function table(wb, sheet, headerRow, firstCol, lastCol) {
  const rows = wb.sheets[sheet] || [];
  const header = rows.find((r) => r.row === headerRow)?.cells || {};
  const cols = [];
  for (let c = firstCol.charCodeAt(0); c <= lastCol.charCodeAt(0); c++) cols.push(String.fromCharCode(c));
  return rows.filter((r) => r.row > headerRow).map((r) => {
    const o = { _row: r.row };
    for (const c of cols) o[c] = r.cells[c];
    o._label = cols.map((c) => header[c]).find(Boolean);
    return o;
  });
}

async function main() {
  let wb;
  try {
    wb = await (await fetch("/data/workbook/assassin-workbook.json")).json();
  } catch {
    $("status").textContent = "Could not load data/assassin-workbook.json.";
    return;
  }
  // the maths (age of the import, the damage re-check of every plan row) runs on the hub: POST /api/sin/calc
  const planRows = [];
  const calc = await sinCalc({ freshnessOf: wb.imported_at, checks: [] }).catch(() => null);
  const f = calc?.freshness || { label: "age unknown (hub off)", level: "stale" };
  fresh(html`<p><b>Source:</b> ${wb.source}</p>
    <p><b>Imported:</b> ${new Date(wb.imported_at).toLocaleString("en-GB")} · <span class=${`fresh fresh--${f.level}`}>${f.label}</span></p>
    <p class="tile__sub">Update rule: the market prices in the Prices tab are dated 26 Nov 2026 in the workbook. Refresh them from the sources in the table below (your own Chrome export or your own look at the page). Anything older than 7 days is marked aging, older than 30 is stale.</p>`, $("fresh"));

  const plan = table(wb, "Plan", 4, "A", "W");
  const numbered = plan.filter((p) => typeof p.A === "number");
  const checks = (await sinCalc({ checks: numbered.map((p) => ({ wAtk: p.D, luk: p.E, strDex: p.F, attackPower: 30, crit: p.G, critDmg: p.H })) }).catch(() => ({ checks: [] }))).checks;
  numbered.forEach((p, i) => { planRows[i] = checks[i] ?? null; });
  const builds = table(wb, "Builds", 4, "A", "L");
  const selfBuy = table(wb, "Self vs buy", 6, "B", "O");
  const prices = table(wb, "Prices", 4, "B", "E");
  const inputs = table(wb, "Inputs", 4, "B", "D");

  // Budget selector 1-30 M
  const budgetSel = $("budget");
  fresh(plan.filter((p) => typeof p.A === "number").map((p) => html`<option value=${p.A}>${p.A} M</option>`), budgetSel);
  budgetSel.addEventListener("change", () => renderBudget(plan, builds));

  renderBudget(plan, builds);

  // Plan table with a live re-check of the damage formula
  fresh(html`<table class="sort-table"><thead><tr>
    <th>Budget (M)</th><th>Spent</th><th>W.ATK</th><th>LUK</th><th>STR+DEX</th><th>Crit</th><th>Crit dmg</th>
    <th>Avg dmg (workbook)</th><th>Avg dmg (re-checked)</th><th>Check</th><th>Index</th></tr></thead><tbody>${
    numbered.map((p, i) => {
      const re = planRows[i];
      const ok = re != null && Math.abs(re - p.K) < 1e-3;
      return html`<tr><td>${p.A}</td><td>${fmt(p.B)}</td><td>${p.D}</td><td>${p.E}</td><td>${p.F}</td><td>${fmt(p.G * 100)}%</td><td>${fmt(p.H * 100)}%</td>
        <td>${fmt(p.K, 1)}</td><td>${fmt(re, 1)}</td><td>${ok ? "matches" : "differs"}</td><td>${fmt(p.L * 100, 1)}</td></tr>`;
    })}</tbody></table>`, $("plan"));

  // Self vs buy (claws)
  fresh(html`<table class="sort-table"><thead><tr><th>Final attack</th><th>Buy pre-scrolled</th><th>Lessers only</th><th>Self-scroll @100%</th><th>Self-scroll @80%</th><th>Cheaper</th></tr></thead><tbody>${
    selfBuy.filter((r) => typeof r.B === "number").map((r) => html`<tr><td>${r.B}</td><td>${fmt(r.C)}</td><td>${fmt(r.D)}</td><td>${fmt(r.E)}</td><td>${fmt(r.G)}</td><td>${r.N || ""}</td></tr>`)
  }</tbody></table>`, $("selfbuy"));

  // Prices
  fresh(html`<table class="sort-table"><thead><tr><th>Item</th><th>Price (mesos)</th><th>Effect</th><th>Note / source in the workbook</th></tr></thead><tbody>${
    prices.filter((p) => p.B).map((p) => html`<tr><td>${p.B}</td><td>${fmt(p.C)}</td><td>${p.D}</td><td>${p.E}</td></tr>`)
  }</tbody></table>`, $("prices"));

  // Inputs
  fresh(html`<table class="sort-table"><thead><tr><th>Parameter</th><th>Value</th><th>Source / note</th></tr></thead><tbody>${
    inputs.filter((r) => r.B && r.C !== undefined).map((r) => html`<tr><td>${r.B}</td><td>${r.C}</td><td>${r.D}</td></tr>`)
  }</tbody></table>`, $("inputs"));

  // Market: latest 24-hour scan per item, read from the hub (msclassic/data/cozy-markets)
  try {
    // the hub answers in pages (B3): follow next_cursor until it is null
    const items = []; let cursor = "";
    do { const j = await (await fetch("/api/market/latest?limit=500" + (cursor ? "&cursor=" + cursor : ""))).json(); items.push(...j.items); cursor = j.next_cursor; } while (cursor);
    if (!items.length) {
      fresh(sub("No cozy.markets scans yet. Scan items with the extension; they appear here."), $("market"));
    } else {
      fresh(items.map((it) => {
        const rec = it.record;
        const raw = (rec.item.listings || []).map((l) => ({ price: l.price, watk: l.watk, slots: l.slots ?? 0, maxSlots: l.max_slots ?? 7 }));
        const { kept, dropped } = cleanRows(raw);
        const sum = summarize(kept);
        const age = Math.max(0, Math.floor((Date.now() - Date.parse(rec.captured_at)) / 86400000));
        const rows = sum.map((r) => html`<tr><td>${r.type}</td><td>${r.watk}</td><td>${r.listings}</td><td>${fmt(r.min)}</td><td>${fmt(r.p25)}</td><td>${fmt(r.median)}</td><td>${fmt(r.p75)}</td><td>${fmt(r.max)}</td></tr>`);
        return html`<section><h3>${rec.item.item_name} <small>ID ${it.item_id} · scanned ${new Date(rec.captured_at).toLocaleString("en-GB")} (${age} day${age === 1 ? "" : "s"} old) · ${raw.length} listings, ${dropped.absurd} dropped as absurd, ${dropped.noStats} without stats</small></h3>
        <table class="sort-table"><thead><tr><th>Type</th><th>W.Att</th><th>Listings</th><th>Min</th><th>25%</th><th>Median</th><th>75%</th><th>Max</th></tr></thead><tbody>${rows}</tbody></table></section>`;
      }), $("market"));
    }
  } catch {
    fresh(sub("The hub is not running, so market scans are not shown."), $("market"));
  }

  // Findings from the research conversation (data/assassin-findings.json), with status and source on every row
  const findings = await (await fetch("/data/workbook/assassin-findings.json")).json();
  fresh(html`<table class="sort-table"><thead><tr><th>Topic</th><th>Value</th><th>Status</th><th>Source</th></tr></thead><tbody>${
    findings.items.map((i) => html`<tr><td>${i.topic}</td><td>${i.value}</td><td><b>${i.status}</b></td><td>${i.source}</td></tr>`)
  }</tbody></table><p class="tile__sub"><b>Still needed from you:</b></p><ul class="tile__sub">${
    findings.open_needed_from_user.map((x) => html`<li>${x}</li>`)
  }</ul>`, $("findings"));

  // Notes (method, assumptions, caveats) exactly as the workbook wrote them
  const notes = (wb.sheets.Notes || []).filter((r) => r.cells.B && r.cells.C).map((r) => html`<li><b>${r.cells.B}:</b> ${r.cells.C}</li>`);
  fresh(html`<ul class="tile__sub">${notes}</ul>`, $("notes"));
}

function renderBudget(plan, builds) {
  const b = Number($("budget").value);
  const p = plan.find((r) => r.A === b);
  const rows = builds.filter((r) => r.B === b);
  fresh(p
    ? html`<p class="text-big">Avg damage per star throw: ${fmt(p.K, 1)} (index ${fmt(p.L * 100, 1)}%)</p>
       <p>Spent ${fmt(p.B)} of ${b} M · W.ATK ${p.D} · LUK ${p.E} · STR+DEX ${p.F} · crit ${fmt(p.G * 100)}% × ${fmt(p.H * 100)}% crit dmg</p>`
    : html`<p>No plan row for ${b} M.</p>`, $("budget-out"));
  fresh(html`<table class="sort-table"><thead><tr><th>Slot</th><th>Item</th><th>Cost</th><th>W.ATK</th><th>LUK-equiv</th><th>STR</th><th>Crit +</th><th>Crit dmg +</th></tr></thead><tbody>${
    rows.map((r) => html`<tr><td>${r.C}</td><td>${r.D}</td><td>${fmt(r.E)}</td><td>${fmt(r.F)}</td><td>${fmt(r.G)}</td><td>${fmt(r.H)}</td><td>${fmt(r.I * 100)}%</td><td>${fmt(r.J * 100)}%</td></tr>`)
  }</tbody></table>`, $("gear"));
}

renderFooter($("site-footer"), {
  sources: [
    { name: "meso.watch", url: "https://meso.watch/", used: "typical Windia sale prices (workbook Prices tab)" },
    { name: "cozy.markets", url: "https://cozy.markets/", used: "claw asks, pre-scrolled listings (you export them yourself)" },
    { name: "meowdb", url: "https://meowdb.com/msclassic", used: "damage guide formula. Permission and credit required; see CREDITS.md" },
    { name: "henesys.gg", url: "https://henesys.gg/", used: "low-DEX sin guide (resale estimate, cited in the workbook)" },
  ],
  apps: [
    { name: "Sin Builder", url: "planner.html" },
    { name: "Assassin workbook", url: "workbook.html", here: true },
    { name: "Potion Market", url: "/potions/" },
    { name: "NX Portfolio", url: "/nx-portfolio/" },
  ],
});

main();
