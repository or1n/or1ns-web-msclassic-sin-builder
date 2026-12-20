// Thief Planner page wiring. Maths lives in math.mjs; reference data in ../../data/planner-data.json.
import "/shared/js/central-store.mjs";   // settings follow the hub (before anything reads them)
import { initTabs, initTheme, initNavSwitch } from "../../../../../shared/js/ui.mjs";
import { initMapleCursor, bindCursorSize } from "../../../../../shared/js/cursor.mjs";
import { hubItems, hubOnline } from "../../../../../shared/js/hub.mjs";
import { sinCalc } from "../app/sin-api.mjs";
import { renderEquipWindow } from "../../../../../shared/js/equip-window.mjs";
import { html, fresh } from "../../../../../shared/js/view.mjs";
import { tableView } from "../../../../../shared/js/table-view.mjs";

/** @param {string} id @returns {any} */
const $ = (id) => document.getElementById(id);
const num = (id) => {
  const v = Number($(id)?.value);
  return Number.isFinite(v) ? v : 0;
};
const fmt = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "n/a");
const KEY = "planner.v1";

// localStorage is a per-viewer convenience only; every read and write is guarded.
function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* blocked storage: keep working */ }
}
let state = load();
state.budgets ??= [];
state.goals ??= [];
state.equip ??= {};
state.mesos ??= 0;

// Tabs: shared controller (arrow keys, aria-selected) from shared/js/ui.mjs
initNavSwitch($("nav-btn"));
initTheme({ button: $("theme-btn"), icon: $("theme-icon"), key: "msclassic.theme" });
initMapleCursor();
bindCursorSize($("cursor-size"), $("cursor-size-out"));

initTabs($("tabs"), (view) => {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${view}`));
});

// ---------- Scrolls ----------
// The maths of this page runs on the hub (POST /api/sin/calc); a newer keystroke replaces the call in flight.
let CALC_RUN = 0;
async function renderScrolls() {
  const my = ++CALC_RUN;
  const clean = num("s-clean"), s100 = num("s-100"), resale = num("s-resale"), slots = Math.max(1, Math.floor(num("s-slots")));
  const budget = num("s-budget");
  const open = Math.max(0, Math.floor(num("b-open")));
  let r;
  try {
    r = await sinCalc({
      scrolls: { clean, s10: num("s-10"), s60: num("s-60"), s100, resale, slots },
      buy: { listing: num("b-listing"), open, odds: num("b-odds"), scrollPrice: s100, resale },
      damage: { wAtk: num("d-wa"), luk: num("d-luk"), strDex: num("d-dex"), attackPower: num("d-ap") || 30, crit: num("d-crit") / 100, critDmg: num("d-cdmg") / 100 },
      stars: { target: num("st-target"), size: num("st-size") },
    });
  } catch { $("status").textContent = "The hub is off: the planner maths runs there. Turn it on in the tray."; return; }
  if (my !== CALC_RUN) return;
  const rows = r.paths.map((p) => [p.label, p.cost]);
  rows.push(["Buy a clean item (no scrolling)", clean]);
  const tbl = $("scroll-table");
  fresh(html`<thead><tr><th>Path (expected meso per finished equip)</th><th>Cost</th><th>Items affordable with budget</th></tr></thead><tbody>${
    rows.map(([label, cost]) => {
      const n = cost > 0 && budget > 0 ? Math.floor(budget / cost) : 0;
      return html`<tr><td>${label}</td><td>${fmt(cost)}</td><td>${n}</td></tr>`;
    })
  }</tbody>`, tbl);
  // Chaos is in the price list but its success stat is not in this model; say so.
  if (num("s-chaos") > 0) $("status").textContent = "Chaos scroll price saved, but chaos stat results are not modelled (no verified data).";
  const listing = num("b-listing"), out = $("buy-result");
  if (r.buy?.error || listing <= 0) out.textContent = "Enter a listing price and odds.";
  else out.textContent = `Expected cost to finish this listing: ${fmt(r.buy.total)} meso (listing ${fmt(listing)}, ${open} slot(s) at ${num("b-odds")}% scrolls, scroll price from the 100% field).`;
  const d = r.damage;
  $("d-out").textContent = d?.error ? "Enter the numbers above." : `Min ${fmt(d.min)} · Max ${fmt(d.max)} · Average ${fmt(d.avg)} per star throw (workbook formula)`;
  const st = r.stars;
  $("st-out").textContent = st?.sets ? `${st.sets} set(s) of ${num("st-size")} = ${st.total} stars (${st.over} over target). Your guess, not verified against the game.` : "Enter stars and set size.";
  renderEquip(st);
}


// ---------- Equip window ----------
// Equip window: shared vector layout (shared/js/equip-window.mjs). Keys map planner slots to window cells.
// Item lists per equip slot come from the hub database (items scanned or added through the extension).
const CELL_CATEGORY = { hat: "Hat", ear: "Earring", cape: "Cape", top: "Top", bottom: "Bottom", weapon: "Claw", gloves: "Gloves", shoes: "Shoes", pet: "Pet" };
let equipChoices = {};
async function loadEquipChoices() {
  if (!(await hubOnline())) { $("status").textContent = "Hub is off: item lists are empty. Turn it on in the tray."; return; }
  for (const [cell, category] of Object.entries(CELL_CATEGORY)) {
    try {
      const items = await hubItems({ category, limit: 500, fields: "id,name,usual" });
      equipChoices[cell] = items.filter((i) => i.name && !/^Item d+$/.test(i.name)).map((i) => ({ id: i.id, name: i.name, usual: i.usual }));
    } catch { equipChoices[cell] = []; }
  }
  renderEquip();
}
const WINDOW_KEY = { hat: "hat", earring: "ear", cape: "cape", top: "top", bottom: "bottom", claw: "weapon", gloves: "gloves", shoes: "shoes" };
let STARS = { sets: 0, total: 0 };
function renderEquip(sets = STARS) {
  STARS = sets;
  const slots = {};
  for (const [key, cell] of Object.entries(WINDOW_KEY)) {
    const e = state.equip[key] || {};
    slots[cell] = { name: e.name || "" };
  }
  renderEquipWindow($("equip-window"), {
    slots,
    choices: equipChoices,
    stars: { sets: sets.sets, perSet: num("st-size"), total: sets.total },
    onChange: (cell, v) => {
      const key = Object.keys(WINDOW_KEY).find((k) => WINDOW_KEY[k] === cell);
      state.equip[key] = { ...(state.equip[key] || {}), name: v.name };
      save(state);
    },
  });
  const data = /** @type {any} */ (window).__plannerData;
  $("equip-db-note").textContent = data
    ? `Database entries: ${data.equips.length}. None are verified yet; add entries with a source in data/planner-data.json.`
    : "";
  fresh(data && data.equips.length ? "" : html`<p class="small muted">No equip records yet. Nothing is invented: entries need a source.</p>`, $("equip-db"));
}


// ---------- Budgets & goals ----------
function renderBudgets() {
  $("g-mesos").value = state.mesos;
  fresh(state.budgets.length ? state.budgets.map((b, i) => rowView("budget", i, b)) : html`<p class="small muted">No budgets yet.</p>`, $("budgets"));
  fresh(state.goals.length ? state.goals.map((g, i) => rowView("goal", i, g)) : html`<p class="small muted">No goals yet.</p>`, $("goals"));
}
function rowView(kind, i, r) {
  return html`<div class="row-edit" data-kind=${kind} data-i=${i}>
    <input data-f="name" placeholder="Name" .value=${r.name || ""}>
    <input data-f="amount" type="number" min="0" .value=${String(r.amount ?? 0)} aria-label="Amount">
    <button class="btn btn--sm" data-del type="button">Remove</button></div>`;
}
$("budgets").addEventListener("input", (e) => editRow("budgets", e));
$("goals").addEventListener("input", (e) => editRow("goals", e));
$("budgets").addEventListener("click", (e) => delRow("budgets", e));
$("goals").addEventListener("click", (e) => delRow("goals", e));
function editRow(listName, e) {
  const row = /** @type {any} */ (e.target).closest(".row-edit"); if (!row) return;
  const item = state[listName === "budgets" ? "budgets" : "goals"][Number(row.dataset.i)];
  item[/** @type {any} */ (e.target).dataset.f] = /** @type {any} */ (e.target).dataset.f === "amount" ? Number(/** @type {any} */ (e.target).value) : /** @type {any} */ (e.target).value;
  save(state);
}
function delRow(listName, e) {
  const btn = /** @type {any} */ (e.target).closest("[data-del]"); if (!btn) return;
  const row = btn.closest(".row-edit");
  state[listName].splice(Number(row.dataset.i), 1);
  save(state); renderBudgets();
}
$("add-budget").addEventListener("click", () => { state.budgets.push({ name: "Budget", amount: 0 }); save(state); renderBudgets(); });
$("add-goal").addEventListener("click", () => { state.goals.push({ name: "Goal", amount: 0 }); save(state); renderBudgets(); });
$("g-mesos").addEventListener("input", () => { state.mesos = num("g-mesos"); save(state); });


// ---------- Market ----------
/** @type {{ items: any[] }} */
const cozy = { items: [] };
$("market-file").addEventListener("change", async (e) => {
  const f = /** @type {any} */ (e.target).files[0]; if (!f) return;
  try {
    const r = await sinCalc({ market: await f.text() });
    if (r.market?.error) throw new Error(r.market.error);
    cozy.items = r.market;
    renderMarket();
    $("status").textContent = `Imported ${cozy.items.length} item(s).`;
  } catch (err) {
    $("status").textContent = err.message;
  }
});
function renderMarket() {
  // C5: a captured market file can hold thousands of items: the shared table draws only the rows in view
  fresh(tableView({
    columns: [
      { key: "name", label: "Item", cell: (it) => it.name || String(it.id) },
      { key: "lowest", label: "Lowest listed", num: true, cell: (it) => fmt(it.lowest ?? NaN) },
      { key: "listings", label: "Listings", num: true },
      { key: "capturedAt", label: "Captured" },
      { key: "url", label: "", cell: (it) => html`<a class="btn" target="_blank" rel="noopener" href=${it.url}>Open on cozy.markets</a>` },
    ],
    rows: cozy.items, sort: null, filters: false, rowId: (it) => it.id ?? it.url, label: "Captured market items", empty: "No market file imported.",
  }), $("market-list"));
}

// ---------- Reference ----------
function renderReference(data) {
  const s = data.scroll_types_by_slot;
  fresh(html`<table class="sort-table"><thead><tr><th>Slot</th><th>Scroll types</th></tr></thead><tbody>${
    Object.keys(s).filter((k) => !k.startsWith("_")).map((k) => html`<tr><td>${k}</td><td>${s[k].join(", ")}</td></tr>`)
  }</tbody></table><p class="small muted">Source: ${s._source}</p>`, $("ref-scrolls"));
}

// Recalculate on every input.
document.querySelectorAll("input[type=number], #level").forEach((el) => el.addEventListener("input", () => {
  renderScrolls();
  if (el.id === "g-mesos") { state.mesos = num("g-mesos"); save(state); }
}));
["s-clean", "s-10", "s-60", "s-100", "s-chaos", "s-slots", "s-resale", "s-budget", "b-listing", "b-open", "b-odds"]
  .forEach((id) => $(id).addEventListener("input", renderScrolls));
["d-wa", "d-luk", "d-dex", "d-ap", "d-crit", "d-cdmg", "st-target", "st-size"].forEach((id) => $(id)?.addEventListener("input", renderScrolls));

fetch("/data/workbook/planner-data.json").then((r) => r.json()).then((data) => {
  /** @type {any} */ (window).__plannerData = data;
  renderReference(data);
  renderEquip();
}).catch(() => renderEquip());
renderScrolls(); renderBudgets(); renderMarket();
loadEquipChoices();
