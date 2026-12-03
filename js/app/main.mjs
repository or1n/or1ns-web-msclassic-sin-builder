// Sin Builder: one app. Sections: Build, Budget plan, Items & prices, Scroll routes, Stars, Market, Sources & data.
import { initShell } from "../../../../../shared/js/shell.mjs";
import { mountSourceBar } from "../../../../../shared/js/source-bar.mjs";
import { renderEquipWindow } from "../../../../../shared/js/equip-window.mjs";
import { renderPiecePicker } from "../../../../../shared/js/piece-picker.mjs";
import { renderStatWindow } from "../../../../../shared/js/stat-window.mjs";
import { hub, hubUrl, getNewData } from "../../../../../shared/js/hub.mjs";
import { computeBuild, suggestUpgrades, slotsLeft, itemById, scrollFor, TIERS, pricePerStar, setsFor } from "../planner/build.mjs";
import { comparePaths } from "../planner/math.mjs";
import { parseMarketExport } from "../planner/math.mjs";
import { esc, fmt, meso, pct, signed, ago, ageClass, tile, chip, statusChip, table, bindSort, statChips } from "./ui.mjs";
import { loadAll, equipChoices } from "./data.mjs";

const $ = (s, r = document) => r.querySelector(s);
const CELL_SLOT = { weapon: "claw", ear: "earring", hat: "hat", top: "top", bottom: "bottom", gloves: "gloves", cape: "cape", shoes: "shoes", pet: "pet" };
const SLOT_CELL = Object.fromEntries(Object.entries(CELL_SLOT).map(([c, s]) => [s, c]));
const KEY = "sin-builder.state.v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ } };

const S = Object.assign({ character: {}, equips: {}, stars: { id: "wolbi", sets: 5 }, budget: 10000000, selected: "claw", planBudget: 10 }, load() || {});
let D = null;          // everything loaded (knowledge, workbook, hub)
const sorts = { items: { key: "slot", dir: 1 }, plan: { key: "A", dir: 1 }, hunt: { key: "price", dir: 1 } };
let hunt = { rows: [], note: "" };
let imported = null;

const status = (t) => { $("#status").textContent = t; };
const setStarsInPlan = () => D.kb.stars.find((s) => s.id === S.stars?.id);

// ---------- Build ----------
function statRows(b) {
  const c = { ...D.kb.character, ...S.character };
  return [
    { kind: "pink", label: "LEVEL", value: String(c.level) },
    { kind: "pink", label: "JOB", value: c.job },
    { kind: "sep" },
    { kind: "green", label: "AP POOL", input: { id: "pool", value: c.pool, min: 0, max: 999 }, note: "LUK + DEX to share" },
    { kind: "green", label: "BASE STR", input: { id: "baseStr", value: c.base_str, min: 0, max: 999 } },
    { kind: "green", label: "ATK POWER", input: { id: "attackPower", value: c.attack_power, min: 0, max: 200 }, note: "mastery + potion" },
    { kind: "sep" },
    { kind: "blue", label: "LUK", value: fmt(b.luk, 1), note: `${fmt(b.luk - (c.pool - b.baseDex), 1)} gear` },
    { kind: "blue", label: "DEX", value: fmt(b.dex), note: `${b.baseDex} base` },
    { kind: "blue", label: "STR", value: fmt(b.str) },
    { kind: "blue", label: "W.ATK", value: fmt(b.watk, 1), note: b.starWatk ? `${b.starWatk} stars` : "" },
    { kind: "blue", label: "CRIT", value: pct(b.critRate, 0) },
    { kind: "blue", label: "CRIT DMG", value: pct(b.critDmg, 0) },
  ];
}

function renderBuild() {
  const host = $("#view-build");
  const b = computeBuild(D.kb, S);
  const adv = suggestUpgrades(D.kb, S, { budgetLeft: Math.max(0, S.budget - b.cost.total), limit: 8 });
  const star = setStars();
  host.innerHTML = `<div class="build-grid">
    <div class="col"><div id="statw"></div>
      ${tile("Totals", `<div class="kpis"><div class="kpi"><b>${meso(b.cost.total)}</b><small>spent</small></div><div class="kpi"><b>${meso(Math.max(0, S.budget - b.cost.total))}</b><small>left of ${meso(S.budget)}</small></div></div>
        <label class="field"><span class="field__label">Budget (meso)</span><input id="budget" type="number" min="0" step="100000" value="${esc(S.budget)}"></label>`, { sub: `items ${meso(b.cost.items)} · scrolls ${meso(b.cost.scrolls)} · stars ${meso(b.cost.stars)}` })}
    </div>
    <div class="build-main">
      <div class="col"><div class="seg" role="group" aria-label="Equipment view"><button type="button" class="seg__btn" data-eqview="pieces" aria-pressed="${S.eqView !== "window"}">Pieces</button><button type="button" class="seg__btn" data-eqview="window" aria-pressed="${S.eqView === "window"}">Equip window</button></div><div id="eqw"></div><div id="slot-detail"></div></div>
      <div class="col">
        ${tile("Damage per star throw", `<div class="kpis"><div class="kpi"><b>${fmt(b.avg, 1)}</b><small>average (crit-weighted)</small></div><div class="kpi"><b>${fmt(b.min, 1)}</b><small>min</small></div><div class="kpi"><b>${fmt(b.max, 1)}</b><small>max</small></div></div>
          ${b.wear.length ? `<ul class="warn-list">${b.wear.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          ${b.missing.length ? `<p class="small muted">Missing prices: ${esc(b.missing.join("; "))}. They count as 0 in the total.</p>` : ""}`, { sub: "Workbook formula, verified against the spreadsheet." })}
        ${tile("Best next upgrade", adv.suggestions.length ? table({ columns: [
          { key: "label", label: "Buy" }, { key: "cost", label: "Cost", num: true, cell: (r) => meso(r.cost) },
          { key: "gain", label: "Avg dmg", num: true, cell: (r) => "+" + fmt(r.gain, 1) }, { key: "perMillion", label: "Per 1M", num: true, cell: (r) => "+" + fmt(r.perMillion, 1) },
        ], rows: adv.suggestions, sort: { key: "perMillion", dir: -1 } }) : `<p class="empty">Nothing affordable adds damage within ${meso(Math.max(0, S.budget - b.cost.total))}. Raise the budget or fill an empty slot.</p>`,
          { sub: "Every item swap, extra scroll and star set the budget left can pay, ranked by average damage per million meso. Expected values; a failed scroll burns its slot." })}
      </div>
    </div></div>`;
  renderStatWindow($("#statw"), { rows: statRows(b), onInput: (id, v) => { S.character[id] = v; save(); renderBuild(); } });
  const worn = {};
  for (const [slot, e] of Object.entries(S.equips)) { const it = itemById(D.kb, e.item); if (it && SLOT_CELL[slot]) worn[SLOT_CELL[slot]] = { name: it.id }; }
  document.querySelectorAll("[data-eqview]").forEach((bt) => bt.addEventListener("click", () => { S.eqView = bt.dataset.eqview; save(); renderBuild(); }));
  if (S.eqView === "window") {
  renderEquipWindow($("#eqw"), {
    slots: worn, choices: D.choices, selected: SLOT_CELL[S.selected] || null,
    stars: { sets: S.stars?.sets || 0, perSet: star?.per_set || 0, total: b.starsTotal || 0, watk: star?.watk ?? null },
    note: "Pick an item per slot from everything known (workbook prices and the hub's cozy.markets data).",
    onChange: (cell, id) => { const slot = CELL_SLOT[cell]; if (!id) delete S.equips[slot]; else S.equips[slot] = { item: id, scrolls: {} }; S.selected = slot; save(); renderBuild(); },
    onSelect: (cell) => { S.selected = CELL_SLOT[cell]; save(); renderBuild(); },
    onStarsClick: () => switchView("stars"),
  });
  } else {
    const slotsList = Object.keys(D.kb.slot_labels).filter((k) => k !== "overall" || D.kb.items.some((i) => i.slot === "overall")).map((k) => ({ key: k, label: D.kb.slot_labels[k] }));
    const asPiece = (it) => ({ id: it.id, slot: it.slot, name: it.name, level: it.level, price: it.live?.usual ?? it.price, icon: it.icon_url ? "http://127.0.0.1:8770" + it.icon_url : null, stats: statChips(it.base, { slots: it.slots }) });
    const wornMap = {};
    for (const [slot, e] of Object.entries(S.equips)) { const it = itemById(D.kb, e.item); if (it) wornMap[slot] = asPiece(it); }
    const draw = (keepFocus = false) => renderPiecePicker($("#eqw"), {
      slots: slotsList, worn: wornMap, pieces: D.kb.items.map(asPiece), category: S.pieceCat || S.selected || "all", query: S.pieceQ || "", keepFocus,
      onWear: (slot, id) => { S.equips[slot] = { item: id, scrolls: {} }; S.selected = slot; save(); renderBuild(); },
      onClear: (slot) => { delete S.equips[slot]; save(); renderBuild(); },
      onCategory: (c) => { S.pieceCat = c; if (c !== "all") S.selected = c; save(); draw(); },
      onQuery: (t) => { S.pieceQ = t; draw(true); },
      onSelect: (slot) => { S.selected = slot; save(); renderSlotDetail(computeBuild(D.kb, S)); },
    });
    draw();
  }
  renderSlotDetail(b);
  $("#budget").addEventListener("change", (e) => { S.budget = Math.max(0, Number(e.target.value) || 0); save(); renderBuild(); });
}
const setStars = () => D.kb.stars.find((s) => s.id === S.stars?.id) || null;

function renderSlotDetail(b) {
  const host = $("#slot-detail");
  const slot = S.selected, e = S.equips[slot];
  const it = itemById(D.kb, e?.item);
  if (!it) { host.innerHTML = tile(`${D.kb.slot_labels[slot] || slot}`, `<p class="empty">Nothing worn here. Pick an item in the equip window.</p>`); return; }
  const stats = D.kb.scroll_stats[slot] || [];
  const left = slotsLeft(D.kb, slot, e);
  const stat = e.scrollStat || stats[0];
  const price = it.live?.usual ?? it.price;
  host.innerHTML = tile(it.name, `<div class="slot-detail">
      <div class="stat-chips">${statChips(it.base, { slots: it.slots, level: it.level }).map((c) => `<span class="stat-chip"><small>${esc(c.label)}</small>${esc(c.value)}</span>`).join("")}</div>
      <p class="small">Price ${price != null ? meso(price) : "unknown"} ${statusChip(it.status)} <span class="muted">· ${esc(it.source)}${it.asof ? " · " + esc(ago(it.asof)) : ""}</span></p>
      ${(it.hubId || it.live?.hubId) ? `<p class="small"><a href="http://127.0.0.1:8770/scroll-lab/?item=${it.hubId || it.live.hubId}&stat=${(D.kb.scroll_stats[slot] || ["watk"])[0]}">Open in Scroll Lab: buy, scroll or resell this item</a></p>` : ""}
      ${stats.length ? `<div class="form-row">
        <label class="field"><span class="field__label">Scroll stat</span><select id="sc-stat">${stats.map((s) => `<option${s === stat ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
        ${TIERS.map((t) => { const sc = scrollFor(D.kb, slot, stat, t); return sc ? `<label class="field"><span class="field__label">${esc(t)} ${Math.round(sc.success * 100)}% · ${meso(sc.price)}</span><input class="sc-n" data-t="${t}" type="number" min="0" max="10" value="${e.scrolls?.[t] || 0}"></label>` : ""; }).join("")}
      </div><p class="small muted">${left == null ? "Slot count unknown" : left + " slot(s) left"}. Expected gain ${signed(b.parts.find((p) => p.slot === slot)?.scrolls.gain, 2)} ${esc(stat || "")}.</p>` : `<p class="small muted">No scroll route known for this slot.</p>`}
    </div>`, { sub: D.kb.slot_labels[slot] });
  $("#sc-stat")?.addEventListener("change", (ev) => { e.scrollStat = ev.target.value; e.scrolls = {}; save(); renderBuild(); });
  host.querySelectorAll(".sc-n").forEach((i) => i.addEventListener("change", () => { e.scrolls = e.scrolls || {}; e.scrolls[i.dataset.t] = Math.max(0, Number(i.value) || 0); e.scrollStat = $("#sc-stat")?.value || stat; save(); renderBuild(); }));
}

// ---------- Budget plan (workbook) ----------
function renderPlan() {
  const host = $("#view-plan");
  const sheets = D.wb?.sheets;
  if (!sheets?.Plan) { host.innerHTML = tile("Budget plan", `<p class="empty">The workbook data is missing (data/workbook/assassin-workbook.json).</p>`); return; }
  const head = sheets.Plan.find((r) => r.row === 4)?.cells || {};
  const rows = sheets.Plan.filter((r) => r.row >= 5 && r.cells.A != null).map((r) => ({ ...r.cells }));
  const gear = Object.fromEntries(sheets.Gear.filter((r) => r.row >= 5 && r.cells.A != null).map((r) => [r.cells.A, r.cells]));
  const gh = sheets.Gear.find((r) => r.row === 4)?.cells || {};
  const cur = rows.find((r) => r.A === S.planBudget) || rows[0];
  const g = gear[cur.A] || {};
  host.innerHTML = tile("Budget plan", `<div class="form-row"><label class="field"><span class="field__label">Budget (M meso): <output id="pb-out">${cur.A}</output></span><input id="pb" type="range" min="${rows[0].A}" max="${rows.at(-1).A}" value="${cur.A}"></label></div>
      <div class="kpis"><div class="kpi"><b>${fmt(cur.K, 1)}</b><small>avg damage</small></div><div class="kpi"><b>${fmt(cur.D)}</b><small>W.ATK</small></div><div class="kpi"><b>${fmt(cur.E)}</b><small>LUK</small></div><div class="kpi"><b>${meso(cur.B)}</b><small>spent</small></div><div class="kpi"><b>${fmt(cur.L * 100)}%</b><small>vs the 1M build</small></div></div>
      <h3>Gear at ${cur.A}M</h3><ul>${Object.entries(gh).filter(([k]) => k !== "A").map(([k, label]) => `<li><b>${esc(label)}:</b> ${esc(g[k] ?? "—")}</li>`).join("")}</ul>`,
    { sub: `Beam-search optimizer output from ${esc(D.wb.source)}, imported ${esc(D.wb.imported_at || "")}. Prices are market asks of 26 Nov 2026 (assumption: they have moved since).` })
    + tile("All budgets", `<div id="plan-table"></div>`, { sub: "Click a header to sort." });
  const draw = () => {
    $("#plan-table").innerHTML = table({ columns: [
      { key: "A", label: "Budget M", num: true }, { key: "B", label: "Spent", num: true, cell: (r) => meso(r.B) }, { key: "D", label: "W.ATK", num: true }, { key: "E", label: "LUK", num: true, cell: (r) => fmt(r.E, 1) },
      { key: "K", label: "Avg dmg", num: true, cell: (r) => fmt(r.K, 1) }, { key: "N", label: "Gain vs prev", num: true, cell: (r) => "+" + fmt(r.N, 1) }, { key: "P", label: "Pts per +1M", num: true, cell: (r) => fmt(r.P, 2) }, { key: "R", label: "With Cider", num: true, cell: (r) => fmt(r.R, 1) },
    ], rows, sort: sorts.plan });
  };
  draw(); bindSort($("#plan-table"), sorts.plan, draw);
  $("#pb").addEventListener("input", (e) => { S.planBudget = Number(e.target.value); save(); renderPlan(); });
}

// ---------- Items & prices ----------
function renderItems() {
  const host = $("#view-items");
  host.innerHTML = tile("Items & prices", `<p class="small muted">Workbook items carry the price from the spreadsheet (26 Nov 2026). Where the hub has a newer cozy.markets scan, its usual price is shown next to it.</p><div id="items-table"></div>`, { sub: `${D.kb.items.length} items` })
    + (D.hub.clawTiers?.length ? tile("Steel Slain by W.ATK (live)", table({ columns: [
      { key: "value", label: "W.ATK", num: true }, { key: "slots", label: "Slots left", num: true }, { key: "count", label: "Listings", num: true }, { key: "median", label: "Median", num: true, cell: (r) => meso(r.median) }, { key: "min", label: "Lowest", num: true, cell: (r) => meso(r.min) },
    ], rows: D.hub.clawTiers.map((r) => ({ value: r.value ?? r.stat_value, slots: r.slots ?? r.slots_left, count: r.count ?? r.n, median: r.median, min: r.min ?? r.lowest })), sort: { key: "value", dir: 1 } }), { sub: `Hub scan ${esc(D.hub.clawScan?.captured_at ? ago(D.hub.clawScan.captured_at) : "")}. Source: cozy.markets listings.` }) : "");
  const rows = D.kb.items.map((i) => ({ ...i, wprice: i.price, live: i.live?.usual ?? null, stats: statChips(i.base).map((c) => `${c.label} ${c.value}`).join(" · ") }));
  const draw = () => {
    $("#items-table").innerHTML = table({ columns: [
      { key: "name", label: "Item", cell: (r) => `<span class="tt-row-icon">${r.icon_url ? `<img class="item-icon" src="${esc(hubUrl(r.icon_url))}" alt="" loading="lazy">` : ""}${esc(r.name)}</span>` },
      { key: "slot", label: "Slot", cell: (r) => esc(D.kb.slot_labels[r.slot] || r.slot) }, { key: "stats", label: "Base stats" }, { key: "slots", label: "Slots", num: true },
      { key: "wprice", label: "Workbook price", num: true, cell: (r) => meso(r.wprice) }, { key: "live", label: "Live (hub)", num: true, cell: (r) => (r.live != null ? meso(r.live) : "—") },
      { key: "status", label: "Status", cell: (r) => statusChip(r.status) }, { key: "asof", label: "Age", cell: (r) => (r.asof ? `<span class="age ${ageClass(r.asof)}">${esc(ago(r.asof))}</span>` : "—") },
      { key: "source", label: "Source", cell: (r) => `<span class="small muted">${esc(r.source)}</span>` },
    ], rows, sort: sorts.items });
  };
  draw(); bindSort($("#items-table"), sorts.items, draw);
}

// ---------- Scroll routes ----------
function renderRoutes() {
  const host = $("#view-routes");
  const claw = D.kb.items.filter((i) => i.slot === "claw" && i.slots != null);
  const sel = claw.find((i) => i.id === (S.routeItem || claw[0]?.id)) || claw[0];
  const lesser = scrollFor(D.kb, "claw", "watk", "lesser"), inter = scrollFor(D.kb, "claw", "watk", "intermediate"), great = scrollFor(D.kb, "claw", "watk", "greater");
  const r = S.route || { resale: 0, slots: sel?.slots ?? 7 };
  const paths = sel ? comparePaths({ clean: sel.live?.usual ?? sel.price ?? 0, scroll10: great, scroll60: inter, scroll100: lesser, resale: r.resale, slotsLeft: r.slots }) : {};
  host.innerHTML = tile("Scroll routes", `<div class="form-row">
      <label class="field"><span class="field__label">Claw</span><select id="rt-item">${claw.map((i) => `<option value="${esc(i.id)}"${i.id === sel?.id ? " selected" : ""}>${esc(i.name)}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">Slots to finish</span><input id="rt-slots" type="number" min="1" max="10" value="${r.slots}"></label>
      <label class="field"><span class="field__label">Resale of a failed item</span><input id="rt-resale" type="number" min="0" value="${r.resale}"></label></div>
      ${Object.keys(paths).length ? table({ columns: [{ key: "label", label: "Route" }, { key: "cost", label: "Expected cost", num: true, cell: (x) => meso(x.cost) }, { key: "gain", label: "Expected W.ATK", num: true, cell: (x) => x.gain }], rows: Object.entries(paths).map(([k, v]) => ({ ...v, gain: k.startsWith("ten") ? "+4 (10%)" : k.startsWith("sixty") ? `+${(2 * r.slots * 1).toFixed(0)} if all pass` : `+${r.slots}` })), sort: { key: "cost", dir: 1 } }) : `<p class="empty">Pick a claw with a known price and scroll prices.</p>`}`,
    { sub: "Failed scrolls destroy the item; resale is what a failed item sells for (0 = nothing). The 10% route uses the Greater scroll price, the 60% route Intermediate, the 100% route Lesser (workbook prices). Expected cost = (item + scrolls per run − resale × failure chance) ÷ chance of a successful run." })
    + tile("Workbook routes", `<p class="small muted">The workbook's own self-vs-buy and retry tables (Claw routes, Self vs buy, Retry flow, Restart math) are kept as data in the workbook JSON; open the Sources & data tab for the file.</p>`);
  $("#rt-item").addEventListener("change", (e) => { S.routeItem = e.target.value; S.route = { ...r, slots: itemById(D.kb, e.target.value)?.slots ?? r.slots }; save(); renderRoutes(); });
  $("#rt-slots").addEventListener("change", (e) => { S.route = { ...r, slots: Math.max(1, Number(e.target.value) || 1) }; save(); renderRoutes(); });
  $("#rt-resale").addEventListener("change", (e) => { S.route = { ...r, resale: Math.max(0, Number(e.target.value) || 0) }; save(); renderRoutes(); });
}

// ---------- Stars ----------
function renderStars() {
  const host = $("#view-stars");
  const target = S.starTarget || 2000;
  host.innerHTML = tile("Star sets", `<div class="form-row"><label class="field"><span class="field__label">Stars wanted (your estimate)</span><input id="st-target" type="number" min="0" value="${target}"></label></div><div id="star-table"></div>`,
    { sub: "Price per star lets sets of different sizes be compared. W.ATK is per star. The wanted number of stars is your own guess, not a game value." });
  const rows = D.kb.stars.map((s) => { const sf = setsFor(target, s.per_set); return { ...s, pps: pricePerStar(s), sets: sf?.sets ?? null, total: sf?.total ?? null, cost: sf ? sf.sets * s.price_per_set : null }; });
  const draw = () => {
    const st = sorts.stars ||= { key: "pps", dir: 1 };
    $("#star-table").innerHTML = table({ columns: [
      { key: "name", label: "Star" }, { key: "watk", label: "W.ATK", num: true }, { key: "per_set", label: "Per set", num: true, cell: (r) => (r.per_set ?? "?") }, { key: "price_per_set", label: "Price / set", num: true, cell: (r) => meso(r.price_per_set) },
      { key: "pps", label: "Per star", num: true, cell: (r) => (r.pps != null ? fmt(r.pps, 2) : "—") }, { key: "sets", label: "Sets needed", num: true }, { key: "cost", label: "Cost", num: true, cell: (r) => meso(r.cost) },
      { key: "status", label: "Status", cell: (r) => statusChip(r.status) }, { key: "source", label: "Source", cell: (r) => `<span class="small muted">${esc(r.source)}</span>` },
    ], rows, sort: st });
    bindSortOnce();
  };
  let bound = false;
  const bindSortOnce = () => { if (!bound) { bindSort($("#star-table"), sorts.stars, draw); bound = true; } };
  draw();
  $("#st-target").addEventListener("change", (e) => { S.starTarget = Math.max(0, Number(e.target.value) || 0); save(); renderStars(); });
}

// ---------- Market ----------
async function renderMarket() {
  const host = $("#view-market");
  host.innerHTML = tile("Cheapest thief gear by stat", `<div class="form-row">
      <label class="field"><span class="field__label">Category</span><select id="h-cat">${["Earring", "Cape", "Gloves", "Claw", "Hat", "Top", "Bottom", "Overall", "Shoes"].map((c) => `<option${c === (S.hunt?.category || "Earring") ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">Stat</span><select id="h-stat">${["luk", "dex", "watk", "str", "critDamage", "critRate"].map((c) => `<option${c === (S.hunt?.stat || "luk") ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">At least</span><input id="h-min" type="number" min="0" value="${S.hunt?.min ?? 1}"></label>
      <label class="field"><span class="field__label">Max level</span><input id="h-lvl" type="number" min="0" value="${S.hunt?.maxLevel ?? 50}"></label>
      <label class="field"><span class="field__label">Listed within (h)</span><input id="h-win" type="number" min="0" value="${S.hunt?.within ?? 1}"></label>
      <button id="h-go" class="btn btn--primary" type="button">Filter saved scan</button></div><div id="hunt-out"><p class="empty">Loading…</p></div>`,
    { sub: "Re-filters the scan already saved in the hub: no new page loads. To refresh the scan, use “Get new data” in the bar above or scan from the extension panel on cozy.markets." });
  const run = async () => {
    S.hunt = { category: $("#h-cat").value, stat: $("#h-stat").value, min: Number($("#h-min").value), maxLevel: Number($("#h-lvl").value), within: Number($("#h-win").value) }; save();
    const p = new URLSearchParams({ category: S.hunt.category, stat: S.hunt.stat, min: S.hunt.min, within: S.hunt.within, maxLevel: S.hunt.maxLevel, limit: 100 });
    try {
      const r = await hub(`/api/hunt?${p}`, { ttl: 0 });
      const rows = (r.rows || r.items || []).map((x) => ({ ...x, price: x.price ?? x.unit_price }));
      const draw = () => { $("#hunt-out").innerHTML = rows.length ? table({ columns: [
        { key: "name", label: "Item" }, { key: "level", label: "Lv", num: true }, { key: "value", label: S.hunt.stat.toUpperCase(), num: true, cell: (x) => fmt(x.value ?? x.stat_value) },
        { key: "price", label: "Price", num: true, cell: (x) => meso(x.price) }, { key: "listed_at", label: "Listed", cell: (x) => (x.listed_at ? esc(ago(x.listed_at)) : "—") }, { key: "stock", label: "Stock", num: true },
      ], rows, sort: sorts.hunt }) : `<p class="empty">No saved listing matches. Scan this category first (extension panel on cozy.markets, “Hunt”).</p>`; };
      draw(); bindSort($("#hunt-out"), sorts.hunt, draw);
    } catch (e) { $("#hunt-out").innerHTML = `<p class="empty">Could not read the hunt from the hub: ${esc(e.message)}</p>`; }
  };
  $("#h-go").addEventListener("click", run);
  run();
  if (imported) host.insertAdjacentHTML("beforeend", tile("Imported market export", `<p class="small">${esc(imported.name)}: ${fmt(imported.count)} listings. Imported into this session; the hub keeps its own copy when the extension saves it.</p>`));
}

// ---------- Sources ----------
function renderSources() {
  const host = $("#view-sources");
  setTimeout(() => $("#eqdb")?.addEventListener("click", async () => { const m = $("#eqdb-msg"); try { const j = await getNewData({ kind: "equip-db", params: { url: "https://cozy.markets/items?cat=Equip&job=Thief&sort=level", max_level: 60 } }, { onProgress: (t) => { m.textContent = t; } }); m.textContent = `Done: ${j.result?.count} items saved.`; } catch (e) { m.textContent = e.message; } }));
  const o = D.hub.overview;
  const srcs = new Map();
  for (const r of [...D.kb.items, ...D.kb.scrolls, ...D.kb.stars]) { const k = r.source; const e = srcs.get(k) || { source: k, rows: 0, status: new Set() }; e.rows++; e.status.add(r.status); srcs.set(k, e); }
  host.innerHTML = tile("Where the numbers come from", table({ columns: [{ key: "source", label: "Source" }, { key: "rows", label: "Rows", num: true }, { key: "status", label: "Status", cell: (r) => [...r.status].map(statusChip).join(" ") }], rows: [...srcs.values()], sort: { key: "rows", dir: -1 } }), { sub: `Knowledge file generated ${esc(D.kb.generated_at || "")}. Rows marked “workbook” come from the spreadsheet; “site data” from the hub; unverified values stay empty.` })
    + tile("Formula", `<p class="small">${esc(typeof D.kb.formula === "string" ? D.kb.formula : JSON.stringify(D.kb.formula))}</p>`)
    + tile("Hub", o ? `<div class="kpis">${Object.entries({ Items: o.items, "Price points": o.price_points?.n, Scans: o.scans?.n, "Icons cached": o.with_icon }).map(([k, v]) => `<div class="kpi"><b>${fmt(Number(v))}</b><small>${esc(k)}</small></div>`).join("")}</div>` : `<p class="empty">${D.hub.online ? "The hub returned no overview." : "The hub is off. Start it from the tray menu."}</p>`)
    + tile("Equipment database", '<p class="small">Reads every thief and any-job equip up to level 60 (Claw, Gloves, Cape, Earring, Hat, Top, Bottom, Overall, Shoes) from cozy.markets: prices, base stats with ranges, icons. Takes a few minutes; the extension must be on.</p><button id="eqdb" class="btn btn--primary" type="button">Get equipment database</button> <span id="eqdb-msg" class="small muted"></span>')
    + (D.notes.length ? tile("Notes", `<ul>${D.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`) : "")
    + (D.wb?.sheets?.Notes ? tile("Workbook notes", `<ul>${D.wb.sheets.Notes.filter((r) => r.cells.B && r.cells.C).map((r) => `<li><b>${esc(r.cells.B)}:</b> ${esc(r.cells.C)}</li>`).join("")}</ul>`) : "");
}

// ---------- plumbing ----------
const renderers = { build: renderBuild, plan: renderPlan, items: renderItems, routes: renderRoutes, stars: renderStars, market: renderMarket, sources: renderSources };
function switchView(v) {
  document.querySelectorAll(".tab").forEach((t) => { const on = t.dataset.view === v; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", String(on)); });
  document.querySelectorAll(".view").forEach((s) => s.classList.toggle("is-active", s.id === "view-" + v));
  try { history.replaceState(null, "", "#" + v); } catch { /* ignore */ }
  renderers[v]?.();
}

async function main() {
  await initShell({ appId: "sin-builder", defaultNav: "left", defaultShape: "soft", footer: { about: "Plans gear, scrolls and stars for a level 50 Assassin. Your data stays on your computer.", sources: [
    { name: "cozy.markets", url: "https://cozy.markets/", used: "Item prices and listings", ageFrom: "cozy" },
    { name: "meso.watch", url: "https://meso.watch/", used: "Typical sale prices (workbook, 26 Nov 2026)" },
    { name: "meowdb", url: "https://meowdb.com/msclassic", used: "Item stats", ageFrom: "meowdb" },
  ] } });
  status("Loading…");
  D = await loadAll();
  if (!D.kb) { $("#view-build").innerHTML = tile("Cannot start", `<p class="empty">The knowledge file is missing: ${esc(D.notes.join("; "))}</p>`); return; }
  D.choices = equipChoices(D.kb);
  status(D.hub.online ? "Hub connected." : "Hub is off: showing workbook data only.");
  mountSourceBar($("#source-bar"), { label: "Prices", source: { name: "cozy.markets", url: "https://cozy.markets/items?cat=Equip" }, job: { kind: "list-prices", params: { url: "https://cozy.markets/items?sort=level&cat=Equip&job=Thief" } },
    load: async () => { const o = await hub("/api/overview", { ttl: 5000 }); return { capturedAt: o.price_points?.newest || o.scans?.newest, count: o.items }; }, getLabel: "Get new prices" });
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) switchView(b.dataset.view); });
  $("#import-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = parseMarketExport(JSON.parse(await f.text())); imported = { name: f.name, count: j.listings?.length ?? j.rows?.length ?? 0 }; status(`Imported ${f.name}.`); switchView("market"); }
    catch (err) { status("Import failed: " + err.message); }
  });
  const start = (location.hash || "").slice(1);
  switchView(renderers[start] ? start : "build");
}
main().catch((e) => { console.error(e); status("Error: " + e.message); });
