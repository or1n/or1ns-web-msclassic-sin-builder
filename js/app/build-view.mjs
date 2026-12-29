// Sin Builder page: the build view (split from main.mjs).
import { keepPosition } from "/shared/js/keep-position.mjs";
import { skeletonTable, errorBanner } from "/shared/js/data-states.mjs";
import { isWorn, planSig } from "./logic.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { renderPiecePicker } from "../../../../../shared/js/piece-picker.mjs";
import { renderStatWindow } from "../../../../../shared/js/stat-window.mjs";
import { sinLatest, sinCall, kbChanged } from "./sin-api.mjs";
import { renderPlanner } from "./planner-view.mjs";
import { renderWays } from "./ways.mjs";
import { bindSkillBuild, fitLevels } from "/shared/js/skill-build.mjs";
import { wornPieces, gameIdFor } from "./wear.mjs";
import { hubGameItems } from "../../../../../shared/js/hub.mjs";
import { avatarSrc, lookPieces, lookIcon, skinOf, hairBase, hairColor, faceBase, faceColor, DEFAULT_LOOK } from "./avatar.mjs";
import { meso, statChips } from "./ui.mjs";
import { html, nothing, fresh, render, sty } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { repriceScrolls, itemById } from "./data.mjs";
import { bindCitizenBox } from "../../../../../shared/js/citizen.mjs";
import { citizenBoxView } from "/shared/js/citizen-box.mjs";
import { enhanceInputs } from "../../../../../shared/js/inputs.mjs";
import { holdLayout } from "../../../../../shared/js/hold-layout.mjs";
import { loading } from "../../../../../shared/js/loading.mjs";
import { getGender, setGender, genderOk } from "../../../../../shared/js/gender.mjs";
import { $, CATALOG, D, LOOKS, MOUNT_POOL, PLAN, S, SLOT_ORDER_UI, UI_LABEL, charOf, iconUrl, save, status } from "./state.mjs";
import { SKB, applyBuffs, bare, buffCols, ensureSkillBuild, pieceOf, skillLevels, skillNames, skillsBoxView, starPiece, statRows } from "./stat-view.mjs";
import { MOBPICK, MOB_PANEL, MODEL, POOL_PANEL, model, presetBar, sellOwned, snapshot, stateBody } from "./preset-view.mjs";
import { renderSlotDetail } from "./detail-view.mjs";
import { renderMarket } from "./market-view.mjs";

let planTimer = null;
let SPLIT_MSG = "", SPLIT_T = 0;   // the split button's answer, kept while the page redraws
export let rbFrame = 0, presetNote = "";
export function renderBuild() { if (rbFrame) return; rbFrame = 1; queueMicrotask(async () => { rbFrame = 0; if (!MODEL) fresh(skeletonTable({ rows: 8, cols: 4, label: "Working out your build" }), $("#view-build")); const M = await model("build").catch((e) => { status("The hub could not work out the build: " + e.message); if (!MODEL) fresh(errorBanner({ message: "The hub could not work out your build", error: e, onRetry: () => renderBuild() }), $("#view-build")); return null; }); if (M) keepPosition(document.body, renderBuildNow); }); }
function statInput(id, v) {
  const c = charOf(); const base = ["baseStr", "baseDex", "baseInt", "baseLuk"];
  if (base.includes(id)) { const total = c.startPoints + c.apPerLevel * (c.level - 1); const others = base.filter((k) => k !== id).reduce((a, k) => a + c[k], 0); v = Math.max(4, Math.min(v, total - others)); }   // you cannot spend more AP than you have
  S.character[id] = v; save();
  if (id === "level") renderBuild(); else renderStatsOnly();   // a level changes SP and which pieces can be worn: the whole view
}
export async function renderStatsOnly() { const M = await model("stats").catch((e) => { status("The hub could not work out the build: " + e.message); return null; }); if (M) return keepPosition(document.body, renderStatsOnlyNow); }
/** Builds the plan for the build as it is now. A failed or replaced run keeps no signature, so it can be built again. */
function runPlan() {
  const host = $("#planner");
  if (!host) return;
  const sig = planSig(S, getGender()), keep = () => { PLAN.nodes = [...($("#planner")?.childNodes || [])]; PLAN.onclick = $("#planner")?.onclick; };
  clearTimeout(planTimer);
  loading.start("Working out the plans"); loading.step("Comparing upgrades", 0.3);
  planTimer = setTimeout(() => renderPlanner(host, { kb: D.kb, S, char: charOf(), gender: getGender(), skillLevels: skillLevels(), askState: (want) => sinLatest("/api/sin/state", stateBody(want), { key: "points" }), itemById, iconUrl, save, after: keep, retry: runPlan })
    .then((ok) => { if (ok) { PLAN.sig = sig; keep(); } else PLAN.sig = ""; }).catch((e) => { PLAN.sig = ""; status("Could not build the plan: " + e.message); }).finally(() => loading.done()), 60);
}
function goPlan(e) { const b = e.currentTarget; b.disabled = true; b.textContent = "Building…"; runPlan(); }
function renderStatsOnlyNow() {
  const b = MODEL.build;
  if ($("#statw")) {
    renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
    // the redraw drops the − / + wrappers the first draw had, which made the boxes jump wider; put them back and keep focus
    const was = document.activeElement?.getAttribute?.("data-id") && $("#statw").contains(document.activeElement) ? document.activeElement.getAttribute("data-id") : null;
    enhanceInputs($("#statw"));
    if (was) /** @type {HTMLElement | null} */ ($(`#statw input[data-id="${was}"]`))?.focus({ preventScroll: true });
  }
  if ($("#slot-detail")) renderSlotDetail(b);
  // the plan is not redrawn: only its "out of date" notice follows the change
  const sig = planSig(S, getGender());
  const stale = $("#planner .plan-stale");
  if (PLAN.nodes && PLAN.sig !== sig && !stale && $("#planner")) { const n = document.createElement("div"); n.className = "plan-stale"; render(html`<span>You changed something since this plan was built: it is out of date.</span> <button type="button" class="btn btn--primary plan-go" id="plan-go">Build again</button>`, n); $("#planner").prepend(n); $("#plan-go")?.addEventListener("click", goPlan); }
  else if (stale && PLAN.sig === sig) stale.remove();
}
function renderBuildNow() {
  // keep the page the same size while the view is redrawn (a preset or a gear change no longer makes it jump)
  const pin = holdLayout(document.querySelector("#view-build"));
  const host = $("#view-build");
  const b = MODEL.build;
  const left = Math.max(0, S.budget + (S.credit || 0) - b.cost.total);
  const budgetK = Math.round(S.budget / 1000);
  const bc = buffCols();
  const budgetBody = html`<div class="ui-stack"><div class="kpis"><div class="kpi"><b>${meso(b.cost.total)}</b><small>spent</small></div><div class="kpi"><b>${meso(left)}</b><small>left</small></div>${S.credit ? html`<div class="kpi"><b>+${meso(S.credit)}</b><small>from selling old gear</small></div>` : nothing}</div>
        <label class="field"><span class="field__label">Budget in thousands (1K and up)</span><input id="budget" type="number" min="1" step="1" value=${budgetK}></label>
        <input id="budget-range" class="range" type="range" min="0" max="100" step="1" value=${Math.round(Math.log10(Math.max(1, budgetK)) / 5 * 100)} aria-label="Budget slider (1K to 100M)"><div class="small muted">Slide between 1K and 100M meso</div>
        <div class="cluster">${[1000, 5000, 10000, 25000, 50000, 100000].map((k) => html`<button type="button" class="btn btn--sm bud-q" data-k=${k}>${k >= 1000 ? k / 1000 + "M" : k + "K"}</button>`)}</div></div><div id="planner" class="planner"></div>`;
  fresh(html`<section class="tile-surface build-top" aria-label="Pieces, equipment, character and stats">
      <header class="tile__head"><h2 class="tile__title">Character builder</h2><p class="tile__sub">Equips, item stats, equip inventory and character</p></header>
      <div class="tile__body build-top__body">
      <div class="build-top__tools">${presetBar()}</div>

      <div class="build-top__grid">
        <div id="eq" class="bt bt--eq"></div>
        <div id="slot-detail" class="bt bt--edit"></div>
        <div class="bt bt--char"><header class="pp__head"><span>Character</span></header><section class="tile-surface avatar-tile"><div class="avatar-row"><img id="avatar" class="character-view" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="Your character wearing the equipment" width="192" height="192"></div><p id="avatar-note" class="small muted" role="status" hidden></p><details class="citizen-details" id="stats-details" open><summary>Stats</summary><div id="statw"></div></details><details class="citizen-details" open><summary>Citizenship and crafting</summary><div id="citizen-host"></div></details></section></div>
      </div>
      <div class="build-top__skills" aria-label="Skills and buffs">
        <header class="pp__head"><span>Skills</span><span class="small muted">SP per job at your level · skills from the game files, through the hub</span></header>
        <div id="skill-build">${skillsBoxView()}</div>
        <header class="pp__head"><span>Buffs</span><span class="small muted">Click a buff's icon to use it; one per kind</span></header>
        <div class="cols-4 cols-4--buffs"><div id="buff-col-a" class="buff-col">${bc.a}</div><div id="buff-col-b" class="buff-col">${bc.b}</div></div>
        <div id="buff-clash" class="small text-warn">${bc.clash}</div>
        <button id="auto-split" class="btn btn--sm" type="button" title="Advice only, nothing is changed: the DEX needed to wear the claw and clothes, every other point in LUK, and how many AP Resets moving there takes">Best LUK / DEX split (advice)</button><span id="split-msg" class="small" role="status" aria-live="polite"></span>
      </div></div></section>
    <section class="tile-surface" id="bargains-tile" aria-labelledby="bargains-h"><header class="tile__head"><h2 class="tile__title" id="bargains-h">Bargain finder</h2><p class="tile__sub">The cheapest thief gear by one stat in the hub's saved listings, with what each would do to your damage</p></header><div id="bargains" class="tile__body"></div></section>
    ${tileView("Budget and builder", budgetBody, { sub: `items ${meso(b.cost.items)} · scrolls ${meso(b.cost.scrolls)} · stars ${meso(b.cost.stars)}. The plan below spends it.` })}

    <details id="ways-box" class="more tile-surface pad" data-title="Every way to add damage" data-sub="Slot by slot, at market prices" ?open=${!!S.waysOpen}><summary><h2 class="tile__title" ${sty("display:inline;font:inherit")}>Every way to add damage</h2></summary><div id="ways"></div></details>
`, host);
  { const m = $("#split-msg"); if (m) m.textContent = SPLIT_MSG; }   // set by hand later: a plain text box, not a lit part
  host.querySelector(".build-top")?.after(POOL_PANEL); POOL_PANEL.after(MOB_PANEL); MOBPICK.refresh();
  pin();
  const ch = $("#citizen-host"); if (ch) { fresh(citizenBoxView(), ch); bindCitizenBox(ch, async () => { await repriceScrolls(D); kbChanged(D.kb); PLAN.sig = ""; renderBuild(); }); }
  renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
  host.querySelectorAll("[data-c]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.c] = Number(i.value) || 0; save(); renderStatsOnly(); }));
  host.querySelectorAll(".icon-toggle[data-buff]").forEach((bt) => bt.addEventListener("click", () => { const k = bt.dataset.buff; S.buffs = { ...(S.buffs || {}), [k]: String((S.buffs || {})[k]) === bt.dataset.id ? null : bt.dataset.id }; applyBuffs(); save(); renderBuild(); }));
  if (SKB) bindSkillBuild($("#skill-build"), SKB, skillNames, (lv) => { S.character.skillNames = lv; applyBuffs(); save(); renderBuild(); });   // never more than the job's SP
  ensureSkillBuild().then((got) => { if (got) { if (S.character.skillNames) S.character.skillNames = fitLevels(SKB, skillNames()); renderBuild(); } });
  host.querySelectorAll("[data-cb]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.cb] = i.checked; save(); renderBuild(); }));
  const refreshAvatar = async () => {
    const worn = wornPieces(Object.fromEntries(Object.entries(S.equips).map(([slot, e]) => { const it = itemById(D.kb, e.item); return [slot, { name: it?.name, gameId: it?.game_id }]; })));
    // a piece without a game id of its own is looked up by name in the hub's game items
    const unknown = worn.some((p) => !p.gameId) ? await hubGameItems({ kind: "Eqp" }).catch(() => []) : [];
    const ids = worn.map((p) => p.gameId ?? gameIdFor(p.name, p.slot, unknown));
    const img = $("#avatar"), note = $("#avatar-note");
    if (!img || !note) return;
    const show = (text) => { note.textContent = text; note.hidden = !text; img.hidden = !!text; };
    if (!LOOKS?.available) return show(D.hub.online ? "No character pictures yet: run the hub's game extract, then reload." : "The hub is off: start it to see your character.");
    img.onload = () => show("");
    img.onerror = () => show("The hub could not draw this character: run the hub's game extract, then reload.");
    img.src = avatarSrc(S.look, ids.filter(Boolean));
  };
  $("#statw")?.addEventListener("click", (e) => { if (!/** @type {any} */ (e.target).closest("#gender-toggle")) return; setGender(getGender() === "female" ? "male" : "female"); renderBuild(); MOUNT_POOL?.(); });

  refreshAvatar();
  $("#auto-split").addEventListener("click", () => {
    const c = charOf(); const auto = MODEL.build;   // the DEX the gear needs does not depend on manual or auto stats
    const total = c.startPoints + c.apPerLevel * (c.level - 1), baseDex = Math.max(4, auto.autoBaseDex);
    const luk = Math.max(4, total - baseDex - c.baseStr - c.baseInt), was = { dex: c.baseDex, luk: c.baseLuk };
    /* advice only: your stats stay as they are (moving points needs AP Resets, one per point) */
    const moved = Math.abs(was.dex - baseDex);
    const msg = was.dex === baseDex && was.luk === luk ? `Already the best: ${baseDex} base DEX (what the claw and clothes need), ${luk} base LUK.` : `Advice: base DEX ${was.dex} → ${baseDex}, base LUK ${was.luk} → ${luk} (DEX kept at what the claw and clothes need). That is ${moved} point${moved === 1 ? "" : "s"} to move, one AP Reset each; your stats were not changed.`;
    SPLIT_MSG = msg; renderBuild();
    SPLIT_MSG = msg; const m = $("#split-msg"); if (m) m.textContent = msg; clearTimeout(SPLIT_T); SPLIT_T = /** @type {any} */ (setTimeout)(() => { SPLIT_MSG = ""; const x = $("#split-msg"); if (x) x.textContent = ""; }, 15000);
  });
  $("#budget-range")?.addEventListener("input", (e) => { const k = Math.round(Math.pow(10, Number(/** @type {any} */ (e.target).value) / 100 * 5)); $("#budget").value = k; }); $("#budget-range")?.addEventListener("change", (e) => { S.budget = Math.round(Math.pow(10, Number(/** @type {any} */ (e.target).value) / 100 * 5)) * 1000; save(); renderBuild(); });
  { const box = $("#ways-box"), draw = () => renderWays($("#ways"), { budgetLeft: left, ask: (want) => sinCall("/api/sin/state", stateBody(want), { key: "ways", memo: false }) }); box?.addEventListener("toggle", () => { if (!!S.waysOpen !== box.open) { S.waysOpen = box.open; save(); } if (box.open) draw(); }); }   // an open box fires toggle when drawn: the only draw
  $("#budget").addEventListener("change", (e) => { S.budget = Math.max(1, Number(/** @type {any} */ (e.target).value) || 1) * 1000; save(); renderBuild(); });
  host.querySelectorAll(".bud-q").forEach((bt) => bt.addEventListener("click", () => { S.budget = Number(bt.dataset.k) * 1000; save(); renderBuild(); }));

  // Equipment: every piece on the left, what you wear on the right (Overall and Top+Bottom exclude each other)
  $("#preset")?.addEventListener("click", async () => {
    const find = (slot, ...names) => D.kb.items.find((i) => i.slot === slot && !i.variantOf && genderOk(i.gender) && names.some((n) => i.name.toLowerCase().includes(n)));
    /** @type {[string, string[], ({ base: Record<string, number>, slots?: number } | null)][]} */
    const want = [
      ["hat", ["dark pilfer"], { base: { luk: 4, wdef: 34, acc: 7 }, slots: 0 }],
      ["top", ["marine shadow"], { base: { dex: 4 } }],
      ["bottom", ["marine shadow"], { base: { dex: 4 } }],
      ["cape", ["black justice"], { base: { luk: 2 }, slots: 4 }],
      ["gloves", ["dark cleave"], null],
      ["shoes", ["black green-lined"], { base: { dex: 4 }, slots: 0 }],
      ["earring", ["emerald"], { base: { luk: 2, critDmg: 0.02 }, slots: 2 }],
      ["claw", ["steel avarice"], { base: { watk: 35 }, slots: 0 }],
    ];
    const missing = [];
    if (Object.keys(S.equips || {}).length && !(await ask({ title: "Replace your equipment?", text: "Every piece you have chosen is replaced by the level 47 set. Save it as a preset first to keep it.", ok: "Replace" }))) return;
    S.equips = {};
    for (const [slot, names, ov] of want) { const it = find(slot, ...names); if (it) S.equips[slot] = ov ? { item: it.id, scrolls: {}, override: ov } : { item: it.id, scrolls: {} }; else missing.push(names[0]); }
    S.character = { ...S.character, level: 47, baseStr: 4, baseDex: 28, baseInt: 4, baseLuk: 219 };
    for (const e of Object.values(S.equips)) { e.owned = true; e.ownedScrolls = JSON.stringify(e.scrolls || {}); }
    S.credit = 0; S.hideSeed = false; S.presets = { ...(S.presets || {}), "My level 47 Sin": snapshot() }; S.activePreset = "My level 47 Sin";
    save(); renderBuild();
    presetNote = missing.length ? `Not in the hub yet: ${missing.join(", ")}.` : "";
  });
  $("#preset-save")?.addEventListener("click", () => { const n = $("#preset-name").value.trim(); if (!n) { presetNote = "Give the preset a name first."; renderBuild(); return; } for (const e of Object.values(S.equips)) if (e.owned === undefined) { e.owned = true; e.ownedScrolls = JSON.stringify(e.scrolls || {}); } S.presets = { ...(S.presets || {}), [n]: snapshot() }; S.activePreset = n; save(); renderBuild(); });
  host.querySelector(".preset-bar")?.addEventListener("click", (e) => {
    const d = /** @type {any} */ (e.target).closest("[data-preset-del]"); if (d) { const name = d.dataset.presetDel, kept = S.presets[name]; toast(`Preset "${name}" deleted.`, { action: { label: "Undo", run: () => { S.presets = { ...(S.presets || {}), [name]: kept }; if (name === "My level 47 Sin") S.hideSeed = false; save(); renderBuild(); } } }); delete S.presets[name]; if (d.dataset.presetDel === "My level 47 Sin") S.hideSeed = true; if (S.activePreset === d.dataset.presetDel) S.activePreset = null; save(); renderBuild(); return; }
    const b = /** @type {any} */ (e.target).closest("[data-preset]"); if (!b) return; const p = S.presets?.[b.dataset.preset]; if (!p) return;
    Object.assign(S, JSON.parse(JSON.stringify(p))); S.activePreset = b.dataset.preset; save(); renderBuild();
  });
  const hasOverall = !!S.equips.overall;
  const slotsList = SLOT_ORDER_UI.map((k) => ({ key: k, label: UI_LABEL[k], disabled: hasOverall && (k === "top" || k === "bottom") ? "Overall worn (click to use top and bottom)" : "" }));
  const wornMap = {};
  for (const [slot, e] of Object.entries(S.equips)) {
    const it = itemById(D.kb, e.item); if (!it) continue;
    // what the piece has right now: its base (and your edits), the stat the planned scrolls add, the slots left and how many scrolls are on it
    const fx = MODEL.slots[slot].fx, left = MODEL.slots[slot].left, base = { ...(it.base || {}), ...(e.override?.base || {}) };
    if (fx.stat) base[fx.stat] = (Number(base[fx.stat]) || 0) + fx.gain;
    const w = pieceOf(it, e.override);
    w.stats = [...statChips(base, { slots: left ?? undefined }), ...(fx.count ? [{ label: "Scrolls", value: "+" + fx.count, tone: "good" }] : [])];
    wornMap[slot] = w;
  }
  const star = D.kb.stars.find((s) => s.id === S.stars?.id);
  if (star) wornMap.stars = { ...starPiece(star), name: `${star.name} × ${S.stars.sets || 0} sets` };
  // pieces you can choose: never the market's pre-scrolled "listed" variants (you set your own base piece and adjust its stats)
  const seenPiece = new Set();
  const clean = D.kb.items.filter((i) => SLOT_ORDER_UI.includes(i.slot) && !i.variantOf && !/pre-scrolled|roll[)]/i.test(i.name)).filter((i) => { const k = i.slot + "|" + (i.hubId || i.live?.hubId || i.name.toLowerCase()) + "|" + (i.gender || ""); if (seenPiece.has(k)) return false; seenPiece.add(k); return true; });   // the catalogue: each clean item once; your own stats never change it
  const equipPieces = [...clean.map(pieceOf), ...D.kb.stars.map(starPiece)];
  wornMap.hair = { id: String(hairBase(S.look?.hairId ?? DEFAULT_LOOK.hair)) }; wornMap.face = { id: String(faceBase(S.look?.faceId ?? DEFAULT_LOOK.face)) }; wornMap.skin = { id: String(skinOf(S.look)) };
  const filters = { job: S.pieceJob || "usable", lvMin: S.pieceLvMin || 0, lvMax: S.pieceLvMax || 0, gender: getGender(), sort: S.pieceSort || "level" };
  const draw = (keepFocus = false) => renderPiecePicker($("#eq"), {
    slots: slotsList, worn: wornMap, pieces: [...equipPieces, ...lookPieces(LOOKS, { gender: getGender(), catalog: CATALOG })], category: S.pieceCat || S.selected || "all", query: S.pieceQ || "", keepFocus, filters, allFirst: true, look: [["skin", "Skin", skinOf(S.look)], ["hair", "Hair", S.look?.hairId ?? DEFAULT_LOOK.hair], ["face", "Face", S.look?.faceId ?? DEFAULT_LOOK.face]].map(([key, label, id]) => ({ key, label, icon: lookIcon(id) })), wornTitle: "Equip inventory", allTitle: "Equips", extraCats: [{ key: "skin", label: "Skin" }, { key: "hair", label: "Hair" }, { key: "face", label: "Face" }],
    onWear: (slot, id) => {
      if (slot === "skin" || slot === "hair" || slot === "face") { S.look = { ...(S.look || {}) }; if (slot === "skin") S.look.skin = Number(id); else if (slot === "hair") S.look.hairId = Number(id) + hairColor(S.look.hairId ?? 0); else S.look.faceId = Number(id) + faceColor(S.look.faceId ?? DEFAULT_LOOK.face) * 100; S.selected = slot; save(); renderBuild(); return; }
      if (slot === "stars") S.stars = { id, sets: S.stars?.sets || 3 };
      else if (isWorn(S.equips, slot, id)) { S.selected = slot; save(); renderBuild(); return; }   // already worn: nothing is sold or reset
      else {
        S.stash = S.stash || {};
        sellOwned(slot);
        S.equips[slot] = { item: id, scrolls: {} };
        // an overall and top+bottom exclude each other, but what you wore is kept and comes back
        if (slot === "overall") { for (const k of ["top", "bottom"]) if (S.equips[k]) { S.stash[k] = S.equips[k]; delete S.equips[k]; } }
        if (slot === "top" || slot === "bottom") { if (S.equips.overall) { S.stash.overall = S.equips.overall; delete S.equips.overall; } for (const k of ["top", "bottom"]) if (!S.equips[k] && S.stash[k]) { S.equips[k] = S.stash[k]; delete S.stash[k]; } }
      }
      S.selected = slot; save(); renderBuild();
    },
    onClear: (slot) => { if (slot === "stars") S.stars = { id: null, sets: 0 }; else { sellOwned(slot); delete S.equips[slot]; if (slot === "overall" && S.stash) for (const k of ["top", "bottom"]) if (S.stash[k] && !S.equips[k]) { S.equips[k] = S.stash[k]; delete S.stash[k]; } } save(); renderBuild(); },
    onCategory: (c) => { S.pieceCat = c; if (c !== "all") S.selected = c; save(); draw(); renderSlotDetail(MODEL.build); },
    onQuery: (t) => { S.pieceQ = t; draw(true); },
    onFilter: (f) => { S.pieceJob = f.job; S.pieceSort = f.sort; S.pieceLvMin = f.lvMin; S.pieceLvMax = f.lvMax; setGender(f.gender); save(); },
    onSelect: (slot) => { S.selected = slot; save(); renderSlotDetail(MODEL.build); },
    onEnable: () => { S.stash = S.stash || {}; if (S.equips.overall) { S.stash.overall = S.equips.overall; delete S.equips.overall; } for (const k of ["top", "bottom"]) if (S.stash[k] && !S.equips[k]) { S.equips[k] = S.stash[k]; delete S.stash[k]; } save(); renderBuild(); },
  });
  draw();
  renderSlotDetail(b);
  enhanceInputs($("#view-build"));
  // The plans are only worked out when what they depend on changed (gear, stars, character stats, buffs, budget), never for a new look, selection or filter,
  // and only while the builder is on screen. A finished plan is kept and shown again as it was.
  const sig = planSig(S, getGender());
  const pl = $("#planner");
  if (pl) {
    if (PLAN.sig === sig && PLAN.nodes) { pl.replaceChildren(...PLAN.nodes); pl.onclick = PLAN.onclick || null; }
    else {
      // an out-of-date plan stays on screen under a short notice, so the page keeps its height (swapping it for the small Build box made the whole page shrink and grow on every click)
      if (PLAN.nodes) {
        pl.replaceChildren(...PLAN.nodes); pl.onclick = PLAN.onclick || null;
        const old = document.createElement("div"); old.className = "plan-stale"; render(html`<span>You changed something since this plan was built: it is out of date.</span> <button type="button" class="btn btn--primary plan-go" id="plan-go">Build again</button>`, old);
        pl.prepend(old);
      } else
      fresh(bare("", html`<div class="plan-start"><p><strong>The plan is not worked out while you change things.</strong> Set your character, gear, stars and budget first; changing a stat or a piece does nothing slow. When you are ready, press Build: it compares every upgrade, every piece on the market and every scroll mix for this exact character, which takes a few seconds.</p><p class="small muted">${PLAN.nodes ? "You changed something since the last plan: the plan below is out of date until you build again." : "Nothing is built yet."}</p><button type="button" class="btn btn--primary plan-go" id="plan-go">Build</button></div>`), pl);
      clearTimeout(planTimer); PLAN.io?.disconnect();
      $("#plan-go")?.addEventListener("click", goPlan);
    }
  }
  renderMarket();
}
