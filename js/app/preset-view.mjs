// Sin Builder page: presets, scan panels, model and odds (split from main.mjs).
import { sinLatest } from "./sin-api.mjs";
import { afterTax } from "/shared/js/market-tax.mjs";
import { cached } from "../../../../../shared/js/data-cache.mjs";
import { hub } from "../../../../../shared/js/hub.mjs";
import { lazySection } from "../../../../../shared/js/lazy-section.mjs";
import { pagePrefetch } from "../../../../../shared/js/prefetch-queue.mjs";
import { mountMapMobPicker } from "../../../../../shared/js/map-mob-picker.mjs";
import { fmt } from "./ui.mjs";
import { html, nothing, render } from "/shared/js/view.mjs";
import { itemById } from "./data.mjs";
import { getGender } from "../../../../../shared/js/gender.mjs";
import { CHAR0, D, S, applyStarsCustom, charOf, save } from "./state.mjs";
import { applyBuffs, buffVal, skillLevels } from "./stat-view.mjs";
import { presetNote, renderBuild } from "./build-view.mjs";

export function sellOwned(slot) { const e = S.equips[slot]; if (!e?.owned) return; const it = itemById(D.kb, e.item); if (it?.price) S.credit = (S.credit || 0) + Math.round(afterTax(it.price)); }

// ---- presets: named sets of equipment, stars, character and look. The selected one is outlined and follows every change ----
export const snapshot = () => JSON.parse(JSON.stringify({ equips: S.equips, stash: S.stash || {}, stars: S.stars, character: S.character, look: S.look || {}, buffs: S.buffs || {}, credit: S.credit || 0 }));
export const syncPreset = () => { if (S.activePreset && S.presets?.[S.activePreset]) S.presets[S.activePreset] = snapshot(); };
export function presetBar() {
  const names = Object.keys(S.presets || {});
  return html`<div class="cluster" role="group" aria-label="Presets">${names.map((n) => html`<span class=${"preset-chip" + (S.activePreset === n ? " is-on" : "")}><button type="button" class=${"chip-btn" + (S.activePreset === n ? " is-on" : "")} data-preset=${n} aria-pressed=${String(S.activePreset === n)}>${n}</button><button type="button" class="preset-x" data-preset-del=${n} aria-label=${"Delete preset " + n} title="Delete this preset">×</button></span>`)}${names.includes("My level 47 Sin") || S.hideSeed ? nothing : html`<button type="button" id="preset" class="chip-btn" title="Fills the equipment with the gear you listed (level 47 Assassin)">My level 47 Sin</button>`}<span class="preset-new"><input id="preset-name" type="text" placeholder="Name this set…" aria-label="Preset name" maxlength="40"><button type="button" id="preset-save" class="btn btn--sm">Save as preset</button></span><span id="preset-msg" class="small muted" role="status">${presetNote}</span></div>`;
}
// Lucky Seven against the monster you train on (the suite's damage model, /formulas/damage.mjs): per hit, per cast and casts to kill.
// Monster level, W.DEF and HP are typed in (0 = no monster: no defence, no level gap).
export function damageTiles(b, c) {
  const t = MODEL.tiles;
  return [
    { kind: "pink", label: "LUCKY SEVEN", value: `${fmt(t.hitMin, 0)} – ${fmt(t.critMax, 0)}`, note: `${fmt(t.perCastAvg, 0)} a cast (2 stars)`, title: `Per star at Lucky Seven ${t.l7Pct}%: multiplier 3.0, mastery 0.5, then the monster's W.DEF and level and your crits` },
    { kind: "pink", label: "MOB LV", input: { id: "mobLevel", value: c.mobLevel, min: 0, max: 200 }, note: !c.mobLevel ? "0 = none" : t.levelLessPct != null ? `${t.levelLessPct}% less: ${c.mobLevel - c.level} levels above you` : "no level penalty" },
    { kind: "pink", label: "MOB W.DEF", input: { id: "mobDef", value: c.mobDef, min: 0, max: 9999 }, note: t.defMult != null ? `x ${fmt(t.defMult, 2)}` : "" },
    { kind: "pink", label: "MOB HP", input: { id: "mobHp", value: c.mobHp, min: 0, max: 99999999 }, note: t.kill ? `${t.kill.average} casts (${t.kill.best}–${t.kill.worst})` : "for casts to kill" },
  ];
}

// Many handlers call save(); renderBuild() in one go: draw once per frame instead of once per call.
// "Items to scan": its own block, kept across redraws and placed right under the Character builder (movable like every block)
export const POOL_PANEL = Object.assign(document.createElement("details"), { id: "scan-pool-panel", className: "tile-surface", open: true });   // open natively always: the shared chevron (collapse.mjs) owns open/closed and remembers it
render(html`<summary class="tile__head"><div><h2 class="tile__title">Items to scan</h2><p class="tile__sub" id="scan-pool-sum">pick the items "Get new prices" reads</p></div></summary><div class="tile__body"><div id="scan-pool-status" class="ui-lazy-status"></div><div id="scan-pool"></div></div>`, POOL_PANEL);
export const poolEl = (sel) => POOL_PANEL.querySelector(sel);
// "Where you train": pick the map, then the monster; its level, W.DEF, HP and avoid fill the damage tiles, and every monster on the map shows your hit chance and how many casts it takes
export const MOB_PANEL = Object.assign(document.createElement("details"), { id: "mob-panel", className: "tile-surface", open: true });
MOB_PANEL.setAttribute("data-closed", "");   // closed until the user opens it (the shared chevron keeps the choice); natively open so the content is never stuck hidden
render(html`<summary class="tile__head"><div><h2 class="tile__title">Where you train</h2><p class="tile__sub" id="mob-sum">choose the map and the monster: hit chance, defence and casts to kill</p></div></summary><div class="tile__body"><div id="mob-status" class="ui-lazy-status"></div><div id="mob-pick"></div></div>`, MOB_PANEL);
/** The newest answer of POST /api/sin/state: every number the build view draws (the maths runs on the hub). */
export let MODEL = /** @type {any} */ (null);
/** The state the hub works from (declared parts only); want asks for the extra parts of the answer. */
export function stateBody(want) {
  const { equips, stars, character, budget } = S;
  return { kbHash: "", state: { equips, stars, character, budget }, char: charOf(), gender: getGender(), pieceJob: S.pieceJob || "usable", skillLevels: skillLevels(), buffs: { acc: buffVal("acc"), avoid: buffVal("avoid"), speed: buffVal("speed"), jump: buffVal("jump") }, ...(want ? { want } : {}) };
}
/** Settle the state the way the page always did, then ask the hub for the numbers. null: a newer call replaced this one. */
export async function model(key) {
  applyBuffs(); applyStarsCustom();
  S.character = { ...CHAR0, ...S.character };
  const M = await sinLatest("/api/sin/state", stateBody(), { key });
  if (!M) return null;
  MODEL = M;
  oddsSig = JSON.stringify([M.stats.acc, M.build.avg, M.build.critRate, M.build.critDmg, S.character.level]);
  return M;
}
// Hit chance and casts to kill for the monsters the picker lists: asked of the hub in one batch, shown when they arrive (the hub remembers each answer)
const ODDS = new Map();
let oddsSig = "", oddsWant = new Map(), oddsTimer = 0;
function mobMath(mob) {
  if (!MODEL) return null;
  const v = ODDS.get(oddsSig + "|" + mob.id); if (v) return v;
  oddsWant.set(mob.id, mob);
  if (!oddsTimer) oddsTimer = /** @type {any} */ (setTimeout)(fetchOdds, 30);
  return null;
}
async function fetchOdds() {
  oddsTimer = 0;
  const mobs = [...oddsWant.values()]; oddsWant = new Map();
  if (!mobs.length || !MODEL) return;
  const sig = oddsSig;
  const M = await sinLatest("/api/sin/state", stateBody({ mobs: mobs.slice(0, 200).map((m) => ({ id: m.id, level: m.level || 0, defense: m.defense || 0, avoid: m.avoid || 0, hp: m.hp || 0 })) }), { key: "odds" }).catch(() => null);
  if (!M?.mobs || sig !== oddsSig) return;
  if (ODDS.size > 600) ODDS.clear();
  for (const o of M.mobs) ODDS.set(sig + "|" + o.id, o);
  MOBPICK.refresh();
}
const oddsPct = (x) => (x >= 0.995 ? "100%" : x < 0.005 ? "0%" : Math.round(x * 100) + "%");
// Game maps and monsters are static: read through the shared stale-while-revalidate cache (data-cache.mjs; a new game-N version drops old shapes), kept in memory for the picker
const GAME = new Map();
const gameRead = (path) => GAME.has(path) ? Promise.resolve(GAME.get(path)) : cached("game:" + path, () => hub(path, { ttl: 0 }), { version: "game-1", ttl: 24 * 3600e3, onFresh: (d) => GAME.set(path, d) }).then((v) => { GAME.set(path, v); return v; });
let picker = /** @type {any} */ (null);
/** Redraws the monster picker once it exists (the section loads lazily); safe to call before. */
export const MOBPICK = { refresh: () => picker?.refresh() };
const mountMobPicker = (host) => { picker = mountMapMobPicker(host, {
  read: gameRead,
  storeKey: "sin-builder.mobPick",
  selectedId: () => S.character?.mobId ?? null,
  onPick: (mob) => { S.character = { ...S.character, mobId: mob.id, mobLevel: mob.level, mobDef: mob.defense || 0, mobHp: mob.hp, mobAvoid: mob.avoid || 0 }; save(); renderBuild(); },
  columns: (mob) => {
    const m = mobMath(mob);
    if (!m) return [{ label: "Hit chance", cell: "–" }, { label: "Damage a hit", cell: "–" }, { label: "Casts to kill", cell: "–" }, { label: "1 / 2 / 3 / 4+ casts", cell: "–" }];
    return [
      { label: "Hit chance", cell: html`<span title="Estimate from your ACC against the monster's avoid">${oddsPct(m.hc)}</span>` },
      { label: "Damage a hit", cell: `${fmt(m.hitMin, 0)} – ${fmt(m.critMax, 0)}` },
      { label: "Casts to kill", cell: Number.isFinite(m.avg) ? m.avg.toFixed(1) : "never" },
      { label: "1 / 2 / 3 / 4+ casts", cell: m.casts.map(oddsPct).join(" · ") },
    ];
  },
}); };
// "Where you train" is closed at the start: its data (map list, your saved map and its monsters) is read in idle time after the first paint, with a percentage on its loading line
lazySection({ section: MOB_PANEL, status: /** @type {HTMLElement} */ (MOB_PANEL.querySelector("#mob-status")), host: /** @type {HTMLElement} */ (MOB_PANEL.querySelector("#mob-pick")), id: "mob-picker", prefetch: "idle", queue: pagePrefetch(),
  load: async ({ progress }) => {
    progress(0.05, "Reading the map list"); await gameRead("/api/game/maps?limit=1000");
    let saved = 0; try { saved = JSON.parse(localStorage.getItem("sin-builder.mobPick") || "{}").mapId || 0; } catch { /* none */ }
    if (saved) { progress(0.4, "Reading your map"); const m = await gameRead(`/api/game/maps/${saved}`).catch(() => null), mobs = m?.mobs || []; let n = 0;
      await Promise.all(mobs.map((x) => gameRead(`/api/game/mobs/${x.id}`).catch(() => null).then(() => progress(0.4 + 0.6 * (++n / mobs.length), `Reading monsters (${n} of ${mobs.length})`)))); }
    return true;
  },
  render: (_, host) => { mountMobPicker(host); MOBPICK.refresh(); } });
// A stat typed in the character's stat window: only the stat window, the item stats and the plan's "out of date" note are redrawn, never the whole view.
