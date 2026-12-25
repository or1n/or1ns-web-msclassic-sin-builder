// Sin Builder page: market view and view switching (split from main.mjs).
import { skeletonTable, emptyState, errorBanner } from "/shared/js/data-states.mjs";
import { statFilterView, loadStatFilter, storeStatFilter } from "../../../../../shared/js/stat-filter-view.mjs";
import { normalizeFilter, toHubRules, STATS as FILTER_STATS } from "../../../../../shared/js/stat-filter.mjs";
import { loadHubFilters, saveHubFilters, mergeSaved } from "/shared/js/saved-filters-hub.mjs";
import { hub, hubUrl } from "../../../../../shared/js/hub.mjs";
import { sinLatest } from "./sin-api.mjs";
import { makeSeq, needsRun, planSig, savedFromHub } from "./logic.mjs";
import { loadForecast, forecastView, forecastSortValue, FORECAST_TITLE } from "/shared/js/forecast.mjs";
import { hubPost } from "../../../../../shared/js/hub.mjs";
import { fmt, meso, ago, bindSort } from "./ui.mjs";
import { html, nothing, draw, fresh, render, sty } from "/shared/js/view.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { itemIcon } from "/shared/js/item-icon.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { $, D, HFC, S, save, sorts } from "./state.mjs";
import { applyBuffs } from "./stat-view.mjs";
import { stateBody } from "./preset-view.mjs";
import { renderBuild } from "./build-view.mjs";
import { getGender, genderOf, wearableRows } from "/shared/js/gender.mjs";

// ---------- Market ----------
// The finder is built once and moved into each redraw of the builder; it reads again only when its filters or your build changed, or its rows are a minute old.
const BODY = document.createElement("div"), runs = makeSeq(), ROWS = new Map(), UPLOADED = "sin-builder.hunt.filters.uploaded";
let LAST = null, rerun = null;
export function resetHunt() { LAST = null; ROWS.clear(); }
const huntSig = () => JSON.stringify([planSig(S), S.pieceJob, getGender()]);
async function readHunt(query) {
  const hit = ROWS.get(query);
  if (hit && Date.now() - hit.at < 60000) return hit.r;
  const r = await hub(`/api/hunt?${query}`, { ttl: 0 });
  ROWS.set(query, { at: Date.now(), r });
  return r;
}
const uploaded = (ok) => { try { ok ? localStorage.setItem(UPLOADED, "1") : localStorage.removeItem(UPLOADED); } catch { /* storage blocked */ } };
export function renderMarket() {
  const host = $("#bargains");
  if (!host) return;   // the Bargain finder lives in the builder view
  if (BODY.parentNode !== host) host.replaceChildren(BODY);
  if (!rerun) mountMarket(); else if (needsRun(LAST, huntSig(), Date.now())) rerun();
}
function mountMarket() {
  const opt = (list, cur) => list.map((c) => html`<option ?selected=${c === cur}>${c}</option>`);
  fresh(html`<p class="small muted">Re-filters the scan already saved in the hub: no new page loads. To refresh the scan, use “Get new prices” in the bar above, or the scan buttons in Scroll Lab.</p><div class="form-row">
      <label class="field"><span class="field__label">Category</span><select id="h-cat">${opt(["Earring", "Cape", "Gloves", "Claw", "Hat", "Top", "Bottom", "Overall", "Shoes"], S.hunt?.category || "Earring")}</select></label>
      <div id="h-sf" ${sty("flex-basis:100%")}></div>
      <label class="field"><span class="field__label" title="Listings with at least this many upgrade slots left">Slots left (at least)</span><input id="h-slots" type="number" min="0" max="10" .value=${String(S.hunt?.slots ?? 0)}></label>
      <label class="view-menu__check" title="Only listings with every slot of the item still free"><input type="checkbox" id="h-clean" .checked=${!!S.hunt?.clean}> Clean only</label>
      <label class="field"><span class="field__label">Max level</span><input id="h-lvl" type="number" min="0" .value=${String(S.hunt?.maxLevel ?? 50)}></label>
      <label class="field"><span class="field__label">Listed within (h)</span><input id="h-win" type="number" min="0" .value=${String(S.hunt?.within ?? 1)}></label>
      <button id="h-go" class="btn btn--primary" type="button">Filter</button></div><div id="hunt-out">${skeletonTable({ rows: 5, cols: 4 })}</div>
    `, BODY);
  const L = { str: "STR", dex: "DEX", int: "INT", luk: "LUK", watk: "W.ATK", matk: "M.ATK", acc: "ACC", avoid: "AVOID", critRate: "Crit rate", critDamage: "Crit DMG", wdef: "W.DEF", mdef: "M.DEF", speed: "Speed", jump: "Jump" };
  const statsCell = (x) => { const st = x.stats || {}; const s = Object.keys(L).filter((k) => Number.isFinite(st[k]) && st[k] !== 0).map((k) => `${L[k]} ${st[k]}`); if (x.slots != null) s.unshift(`Slots ${x.slots}`); if (!s.length) return "—"; const h = Math.ceil(s.length / 2); return html`<small>${s.slice(0, h).join(" · ")}</small>${s.length > 1 ? html`<br><small>${s.slice(h).join(" · ")}</small>` : nothing}`; };
  const cols = () => [
    { key: "name", label: "Item", cell: (x) => html`<span class="tt-row-icon">${itemIcon(x, { size: 28 })}<b>${x.name}</b></span>`, value: (x) => x.name },
    { key: "level", label: "Lv", num: true }, { key: "value", label: (FILTER_STATS.find(([k]) => k === S.hunt.stat)?.[1] || "Stat"), num: true, cell: (x) => fmt(x.value ?? x.stat_value) },
    { key: "stats", label: "Stats", title: "Every stat of this listing: slots left, attack, magic attack, accuracy, crit rate and damage", cell: statsCell, value: () => 0 },
    { key: "delta", label: "DMG +", num: true, title: "Average damage change if you swapped it in, counting every stat you would gain or lose", cell: (x) => (x.delta == null ? "—" : html`<b class=${x.delta >= 0 ? "pos" : "neg"}>${x.delta >= 0 ? "+" : ""}${fmt(x.delta, 1)}</b>`) },
    { key: "price", label: "Price", num: true, cell: (x) => meso(x.price) },
    { key: "fc", label: "In 30 days", num: true, title: FORECAST_TITLE, cell: (x) => forecastView(HFC.get(Number(x.item_id))), value: (x) => forecastSortValue(HFC.get(Number(x.item_id))) },
    { key: "shop", label: "Seller / shop", cell: (x) => html`${x.shop ? "🏪 " + x.shop : html`<span class="muted">unknown</span>`}${x.shop_title ? html`<br><small class="muted">“${x.shop_title}”</small>` : nothing}` },
    { key: "channel", label: "Where", cell: (x) => html`${(x.channel != null ? "Ch " + x.channel : "—") + (x.room != null ? " · Room " + x.room : "")}${x.map_name && !/^free market\s*<\d+>$/i.test(String(x.map_name).trim()) ? html`<br><small class="muted">${x.map_name}</small>` : nothing}` },
    { key: "listed_at", label: "Listed", cell: (x) => (x.listed_at ? html`<small>${ago(x.listed_at)}</small>` : "—") },
    { key: "act", label: "Gone?", title: "Mark a listing that is sold, gone or fake: it is left out for good", cell: (x) => html`<button type="button" class="btn btn--sm btn--ghost" data-gone=${x.sig} data-item=${x.item_id} data-price=${x.price} title="Gone, sold or fake: remove it for good" aria-label="Unavailable">✕</button>`, value: () => 0 },
  ];
  // The stat rules are the shared filter (shared/js/stat-filter*.mjs): several stats, operators, all or any, saved filters. They go to the hub as rule text and the hub's one
  // hunt engine runs them. A hunt saved before this (one stat, one minimum) becomes the first rule.
  const SK = "sin-builder.hunt.filter.v1", HF = loadStatFilter(SK, (s) => { HF.saved = s.saved; drawSF(); });
  if (!HF.filter.rules.length && !localStorage.getItem(SK)) HF.filter = normalizeFilter({ join: "all", rules: [{ stat: S.hunt?.stat || "luk", op: ">=", value: S.hunt?.min ?? 1 }] });
  const drawSF = () => render(statFilterView({ filter: HF.filter, perPoint: HF.perPoint, saved: HF.saved, onFilter: (f) => { HF.filter = f; storeStatFilter(SK, HF); drawSF(); run(); }, onPerPoint: (s) => { HF.perPoint = s; storeStatFilter(SK, HF); drawSF(); }, onSaved: (l) => { HF.saved = l; storeStatFilter(SK, HF); drawSF(); saveHubFilters(l).then((r) => { uploaded(r.fromHub); if (r.fromHub) { HF.saved = r.saved; storeStatFilter(SK, HF); drawSF(); } }); } }), $("#h-sf", BODY));
  const run = async () => {
    const mine = runs.next(), current = () => runs.isCurrent(mine);
    LAST = { sig: huntSig(), at: Date.now() };
    const first = HF.filter.rules[0];
    const before = JSON.stringify(S.hunt);
    S.hunt = { slots: Number($("#h-slots", BODY).value) || 0, clean: $("#h-clean", BODY).checked, category: $("#h-cat", BODY).value, stat: first?.stat || "", min: first?.value ?? 0, maxLevel: Number($("#h-lvl", BODY).value), within: Number($("#h-win", BODY).value) };
    if (JSON.stringify(S.hunt) !== before) save();
    const hubRules = toHubRules(HF.filter);
    const q = (within) => new URLSearchParams(Object.fromEntries(Object.entries({ ...(S.hunt.slots ? { slots: S.hunt.slots } : {}), ...(S.hunt.clean ? { clean: 1 } : {}), category: S.hunt.category, ...(hubRules.stats ? hubRules : {}), ...(within ? { within } : {}), maxLevel: S.hunt.maxLevel, job: "Thief", limit: 5000 }).map(([k, v]) => [k, String(v)])));   // thief and all-class gear only
    const out = $("#hunt-out", BODY);
    try {
      let r = await readHunt(q(S.hunt.within * 60));   // the hub counts minutes; the box says hours
      /** @type {import("lit-html").TemplateResult | typeof nothing} */
      let note = nothing;
      // Only what was listed inside the window: older saved listings are not shown as bargains.
      // nothing inside the window: show the newest older listings (marked by age) instead of an empty table
      if (!(r.rows || []).length && S.hunt.within) { const old = await readHunt(q(0)); if ((old.rows || []).length) { r = old; note = html`<p class="small text-warn">Nothing matching was listed in the last ${S.hunt.within} h. Showing the newest older listings instead (see “Listed”); “Get new prices” scans again.</p>`; } }
      if (!current()) return;
      if (!(r.rows || []).length) note = html`<p class="small neg">No saved listing matches at all. Scan the category first (“Get new prices”).</p>`;
      const NOT_THIEF = { claw: /^reef claw$/i };   // Reef Claw is not a thief claw: never a claw bargain
      const kbGender = (x) => D.kb.items.find((i) => i.hubId === x.item_id || i.live?.hubId === x.item_id)?.gender;   // when the row has no game id
      const rows = wearableRows((r.rows || r.items || []).map((x) => ({ ...x, price: x.price ?? x.unit_price })), getGender(), (x) => genderOf(x.game_id) ?? kbGender(x)).filter((x) => !NOT_THIEF[S.hunt.category.toLowerCase()]?.test(String(x.name).trim()));
      const slotKey = S.hunt.category.toLowerCase();
      // what each listing would do to your average damage (every stat it shows counts, not only the hunted ones): worked out on the hub
      const asks = [];
      for (const x of rows) {
        x.delta = null;
        const it = D.kb.items.find((i) => i.slot === slotKey && (i.hubId === x.item_id || i.live?.hubId === x.item_id));
        if (!it) continue;
        const over = {};
        for (const [k, v] of Object.entries(x.stats || {})) { if (!Number.isFinite(v) || k === "slots" || k === "level") continue; if (k === "critDamage") over.critDmg = v / 100; else if (k === "critRate") over.critRate = v / 100; else over[k] = v; }
        asks.push({ x, ask: { slot: slotKey, item: it.id, over } });
      }
      if (asks.length) {
        applyBuffs();
        const M = await sinLatest("/api/sin/state", stateBody({ deltas: asks.slice(0, 3000).map((a) => a.ask) }), { key: "hunt", memo: false });
        if (!M || !current()) return;
        if (M.deltas) asks.forEach((a, k) => { a.x.delta = M.deltas[k] ?? null; });
      }
      const columns = cols();
      const drawT = () => draw(html`${note}${rows.length ? tableView({ columns, rows, sort: sorts.hunt, rowKey: (x) => x.sig || `${x.item_id}-${x.price}` }) : emptyState({ kind: "filtered", what: "saved listings with that stat", hint: "Scan this category first (Scroll Lab: “Scan the shown …”)." })}`, out);
      { const ids = [...new Set(rows.map((x) => Number(x.item_id)).filter((id) => id && !HFC.has(id)))]; if (ids.length) loadForecast({ ids }).then((m) => { for (const [k, v] of m) if (typeof k === "number") HFC.set(k, v); if (out.isConnected) drawT(); }); }
      out._redraw = drawT;   // the sort buttons redraw the latest result
      if (!out.dataset.sortBound) bindSort(out, sorts.hunt, () => out._redraw?.());
      drawT();
    } catch (e) { if (!current()) return; LAST = null; draw(errorBanner({ message: "Could not read the hunt from the hub", error: e }), out); }
  };
  rerun = run;
  const fresher = () => { ROWS.clear(); run(); };
  $("#hunt-out", BODY).addEventListener("click", async (e) => { const b = /** @type {any} */ (e.target).closest("[data-gone]"); if (!b) return; await hubPost("/api/listing-flags", { item_id: Number(b.dataset.item), sig: b.dataset.gone, price: Number(b.dataset.price), reason: "unavailable" }); fresher(); });
  $("#h-go", BODY).addEventListener("click", fresher);
  ["#h-cat", "#h-lvl", "#h-win"].forEach((id) => $(id, BODY).addEventListener("change", run));
  drawSF();
  loadHubFilters().then((r) => {
    if (!r.fromHub) return;
    let done = false; try { done = !!localStorage.getItem(UPLOADED); } catch { /* storage blocked */ }
    HF.saved = savedFromHub(r.saved, done, () => mergeSaved(r.saved, HF.saved)); storeStatFilter(SK, HF); drawSF();
    if (HF.saved.length > r.saved.length) saveHubFilters(HF.saved).then((w) => uploaded(w.fromHub)); else uploaded(true);
  });
  run();
}

// ---------- plumbing ----------
export const renderers = { build: renderBuild, market: renderMarket };
export function switchView(v) {
  document.querySelectorAll(".tab").forEach((t) => { const on = /** @type {any} */ (t).dataset.view === v; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", String(on)); });
  document.querySelectorAll(".view").forEach((s) => s.classList.toggle("is-active", s.id === "view-" + v));
  try { history.replaceState(null, "", "#" + v); } catch { /* ignore */ }
  renderers[v]?.();
}
