// Thief Planner page wiring. Maths lives in math.mjs; reference data in ../../data/planner-data.json.
import "/shared/js/central-store.mjs";   // settings follow the hub (before anything reads them)
import { initTabs, initTheme, initNavSwitch } from "../../../shared/js/ui.mjs";
import { initMapleCursor, bindCursorSize } from "../../../shared/js/cursor.mjs";
import { hubItems, hubOnline } from "../../../shared/js/hub.mjs";
import { starDamage } from "../../../hub/formulas/sin/damage.mjs";
import { renderEquipWindow } from "../../../shared/js/equip-window.mjs";
import { expectedCostToFinish, comparePaths, buyPartialCost, starSets, maxDamage, chance, cozyItemUrl, parseMarketExport, lowestPrice } from "../../../hub/formulas/sin/math.mjs";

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
function renderScrolls() {
  const clean = num("s-clean"), s10 = num("s-10"), s60 = num("s-60"), s100 = num("s-100");
  const resale = num("s-resale"), slots = Math.max(1, Math.floor(num("s-slots")));
  const budget = num("s-budget");
  const rows = [];
  const paths = comparePaths({
    clean,
    scroll10: { price: s10 }, scroll60: { price: s60 }, scroll100: { price: s100 },
    resale, slotsLeft: slots,
  });
  for (const key of Object.keys(paths)) rows.push([paths[key].label, paths[key].cost]);
  rows.push(["Buy a clean item (no scrolling)", clean]);
  const tbl = $("scroll-table");
  tbl.innerHTML = `<thead><tr><th>Path (expected meso per finished equip)</th><th>Cost</th><th>Items affordable with budget</th></tr></thead><tbody>${
    rows.map(([label, cost]) => {
      const n = cost > 0 && budget > 0 ? Math.floor(budget / cost) : 0;
      return `<tr><td>${escapeHtml(label)}</td><td>${fmt(cost)}</td><td>${n}</td></tr>`;
    }).join("")
  }</tbody>`;
  // Chaos is in the price list but its success stat is not in this model; say so.
  if (num("s-chaos") > 0) $("status").textContent = "Chaos scroll price saved, but chaos stat results are not modelled (no verified data).";
  renderBuy();
}

function renderBuy() {
  const listing = num("b-listing"), open = Math.max(0, Math.floor(num("b-open")));
  const p = (() => { try { return chance(num("b-odds")); } catch { return null; } })();
  const out = $("buy-result");
  if (!p || listing <= 0) { out.textContent = "Enter a listing price and odds."; return; }
  const total = buyPartialCost({ listing, slotsLeft: open, scrollPrice: num("s-100"), p, resale: num("s-resale") });
  out.textContent = `Expected cost to finish this listing: ${fmt(total)} meso (listing ${fmt(listing)}, ${open} slot(s) at ${num("b-odds")}% scrolls, scroll price from the 100% field).`;
}

// ---------- Equip window ----------
const SLOTS = [
  ["hat", "Hat", "accuracy"], ["earring", "Earring", "dex / luk / crit dmg"], ["cape", "Cape", "dex / luk"],
  ["overall", "Overall", "dex / luk"], ["gloves", "Gloves", "attack / crit"], ["claw", "Claw", "attack"],
  ["top", "Top", "dex / luk"], ["bottom", "Bottom", "—"], ["shoes", "Shoes", "jump"],
];
// Equip window: shared vector layout (shared/js/equip-window.mjs). Keys map planner slots to window cells.
// Item lists per equip slot come from the hub database (items scanned or added through the extension).
const CELL_CATEGORY = { hat: "Hat", ear: "Earring", cape: "Cape", top: "Top", bottom: "Bottom", weapon: "Claw", gloves: "Gloves", shoes: "Shoes", pet: "Pet" };
let equipChoices = {};
async function loadEquipChoices() {
  if (!(await hubOnline())) { $("status").textContent = "Hub is off: item lists are empty. Turn it on in the tray."; return; }
  for (const [cell, category] of Object.entries(CELL_CATEGORY)) {
    try {
      const items = await hubItems({ category, limit: 500 });
      equipChoices[cell] = items.filter((i) => i.name && !/^Item d+$/.test(i.name)).map((i) => ({ id: i.id, name: i.name, usual: i.usual }));
    } catch { equipChoices[cell] = []; }
  }
  renderEquip();
}
const WINDOW_KEY = { hat: "hat", earring: "ear", cape: "cape", top: "top", bottom: "bottom", claw: "weapon", gloves: "gloves", shoes: "shoes" };
function renderEquip() {
  const slots = {};
  for (const [key, cell] of Object.entries(WINDOW_KEY)) {
    const e = state.equip[key] || {};
    slots[cell] = { name: e.name || "" };
  }
  const sets = starSets(num("st-target"), num("st-size"));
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
  const data = window.__plannerData;
  $("equip-db-note").textContent = data
    ? `Database entries: ${data.equips.length}. None are verified yet; add entries with a source in data/planner-data.json.`
    : "";
  $("equip-db").innerHTML = data && data.equips.length ? "" : `<p class="small muted">No equip records yet. Nothing is invented: entries need a source.</p>`;
}

// ---------- Damage ----------
function renderDamage() {
  const r = starDamage({ wAtk: num("d-wa"), luk: num("d-luk"), strDex: num("d-dex"), attackPower: num("d-ap") || 30, crit: num("d-crit") / 100, critDmg: num("d-cdmg") / 100 });
  $("d-out").textContent = `Min ${fmt(r.min)} · Max ${fmt(r.max)} · Average ${fmt(r.avg)} per star throw (workbook formula)`;
}

// ---------- Budgets & goals ----------
function renderBudgets() {
  $("g-mesos").value = state.mesos;
  $("budgets").innerHTML = state.budgets.map((b, i) => rowHtml("budget", i, b)).join("") || `<p class="small muted">No budgets yet.</p>`;
  $("goals").innerHTML = state.goals.map((g, i) => rowHtml("goal", i, g)).join("") || `<p class="small muted">No goals yet.</p>`;
}
function rowHtml(kind, i, r) {
  return `<div class="row-edit" data-kind="${kind}" data-i="${i}">
    <input data-f="name" placeholder="Name" value="${escapeAttr(r.name || "")}">
    <input data-f="amount" type="number" min="0" value="${r.amount ?? 0}" aria-label="Amount">
    <button class="btn btn--sm" data-del type="button">Remove</button></div>`;
}
$("budgets").addEventListener("input", (e) => editRow("budgets", e));
$("goals").addEventListener("input", (e) => editRow("goals", e));
$("budgets").addEventListener("click", (e) => delRow("budgets", e));
$("goals").addEventListener("click", (e) => delRow("goals", e));
function editRow(listName, e) {
  const row = e.target.closest(".row-edit"); if (!row) return;
  const item = state[listName === "budgets" ? "budgets" : "goals"][Number(row.dataset.i)];
  item[e.target.dataset.f] = e.target.dataset.f === "amount" ? Number(e.target.value) : e.target.value;
  save(state);
}
function delRow(listName, e) {
  const btn = e.target.closest("[data-del]"); if (!btn) return;
  const row = btn.closest(".row-edit");
  state[listName].splice(Number(row.dataset.i), 1);
  save(state); renderBudgets();
}
$("add-budget").addEventListener("click", () => { state.budgets.push({ name: "Budget", amount: 0 }); save(state); renderBudgets(); });
$("add-goal").addEventListener("click", () => { state.goals.push({ name: "Goal", amount: 0 }); save(state); renderBudgets(); });
$("g-mesos").addEventListener("input", () => { state.mesos = num("g-mesos"); save(state); });

// ---------- Stars ----------
function renderStars() {
  const r = starSets(num("st-target"), num("st-size"));
  $("st-out").textContent = r.sets ? `${r.sets} set(s) of ${num("st-size")} = ${r.total} stars (${r.over} over target). Your guess, not verified against the game.` : "Enter stars and set size.";
}

// ---------- Market ----------
const cozy = { items: [] };
$("market-file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    cozy.items = parseMarketExport(await f.text());
    renderMarket();
    $("status").textContent = `Imported ${cozy.items.length} item(s).`;
  } catch (err) {
    $("status").textContent = err.message;
  }
});
function renderMarket() {
  $("market-list").innerHTML = cozy.items.length
    ? `<table class="sort-table"><thead><tr><th>Item</th><th>Lowest listed</th><th>Listings</th><th>Captured</th><th></th></tr></thead><tbody>${
        cozy.items.map((it) => `<tr><td>${escapeHtml(it.name || String(it.id))}</td><td>${fmt(lowestPrice(it.listings))}</td><td>${it.listings.length}</td><td>${escapeHtml(it.capturedAt)}</td><td><a class="btn" target="_blank" rel="noopener" href="${escapeAttr(cozyItemUrl(it.id, "#listings"))}">Open on cozy.markets</a></td></tr>`).join("")
      }</tbody></table>`
    : `<p class="small muted">No market file imported.</p>`;
}

// ---------- Reference ----------
function renderReference(data) {
  const s = data.scroll_types_by_slot;
  $("ref-scrolls").innerHTML = `<table class="sort-table"><thead><tr><th>Slot</th><th>Scroll types</th></tr></thead><tbody>${
    Object.keys(s).filter((k) => !k.startsWith("_")).map((k) => `<tr><td>${escapeHtml(k)}</td><td>${s[k].map(escapeHtml).join(", ")}</td></tr>`).join("")
  }</tbody></table><p class="small muted">Source: ${escapeHtml(s._source)}</p>`;
}

function escapeHtml(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function escapeAttr(s) { return escapeHtml(s); }

// Recalculate on every input.
document.querySelectorAll("input[type=number], #level").forEach((el) => el.addEventListener("input", () => {
  renderScrolls(); renderDamage(); renderStars();
  if (el.id === "g-mesos") { state.mesos = num("g-mesos"); save(state); }
}));
["s-clean", "s-10", "s-60", "s-100", "s-chaos", "s-slots", "s-resale", "s-budget", "b-listing", "b-open", "b-odds"]
  .forEach((id) => $(id).addEventListener("input", renderScrolls));

fetch("/data/workbook/planner-data.json").then((r) => r.json()).then((data) => {
  window.__plannerData = data;
  renderReference(data);
  renderEquip();
}).catch(() => renderEquip());
renderScrolls(); renderDamage(); renderBudgets(); renderStars(); renderMarket();
loadEquipChoices();
