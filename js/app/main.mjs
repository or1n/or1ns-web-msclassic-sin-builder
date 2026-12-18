// Sin Builder: one app. Sections: Build, Budget plan, Items & prices, Scroll routes, Stars, Market, Sources & data.
import { keepPosition } from "/shared/js/keep-position.mjs";
import { initShell } from "../../../../../shared/js/shell.mjs";
import { addMathPanel } from "/shared/js/math-logic.mjs";
import { skeletonTable, emptyState, errorBanner } from "/shared/js/data-states.mjs";
import { sinMath } from "/formulas/math/sin.mjs";
import { mountSourceBar } from "../../../../../shared/js/source-bar.mjs";
import { mountItemPool } from "../../../../../shared/js/item-pool.mjs";
import { renderPiecePicker } from "../../../../../shared/js/piece-picker.mjs";
import { statFilterView, loadStatFilter, storeStatFilter } from "../../../../../shared/js/stat-filter-view.mjs";
import { normalizeFilter, toHubRules, STATS as FILTER_STATS } from "../../../../../shared/js/stat-filter.mjs";
import { renderStatWindow } from "../../../../../shared/js/stat-window.mjs";
import { hub, hubAll, hubUrl, getNewData, GAME_SOURCE } from "../../../../../shared/js/hub.mjs";
import { STAT_LABEL, FAMILY, TIERS as CAT_TIERS, norm } from "../../../../../shared/js/scrolls-catalog.mjs";
import { computeBuild, scrollEffect, suggestUpgrades, slotsLeft, itemById, scrollFor, TIERS, pricePerStar, setsFor } from "/formulas/sin/build.mjs";
import { comparePaths } from "/formulas/sin/math.mjs";
import { mountVariantPanel } from "/shared/js/variant-panel.mjs";
import { weaponHit, againstMob, hitsToKill, levelScale } from "/formulas/damage.mjs";
import { playerHitChance, killOdds } from "/formulas/kill-odds.mjs";
import { mountMapMobPicker } from "../../../../../shared/js/map-mob-picker.mjs";
import { parseMarketExport } from "/formulas/sin/math.mjs";
import { renderPlanner } from "./planner-view.mjs";
import { renderWays } from "./ways.mjs";
import { SKILLS, skillEffects } from "/formulas/sin/skills.mjs";
import { loadForecast, forecastCell, forecastView, forecastSortValue, FORECAST_TITLE } from "/shared/js/forecast.mjs";
import { loadSkillBuild, skillBuildView, bindSkillBuild, fitLevels } from "/shared/js/skill-build.mjs";
import { avoidFromStats } from "/formulas/game-formulas.mjs";
import { hubPost } from "../../../../../shared/js/hub.mjs";
import { wornPieces } from "./wear.mjs";
import { avatarSrc,suggestNames, SKINS, lookPieces, fetchLookNames, lookColor, lookName, lookIcon, hairBase, hairColor, faceBase, faceColor } from "./avatar.mjs";
import { fmt, meso, pct, ago, bindSort, statChips } from "./ui.mjs";
import { html, nothing, draw, fresh, render } from "/shared/js/view.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { appPrefs } from "/shared/js/app-prefs.mjs";
import { loadAll, equipChoices, repriceScrolls } from "./data.mjs";
import { loadCraft } from "./craft.mjs";
import { bindCitizenBox } from "../../../hub/formulas/npc.mjs";
import { citizenBoxView } from "/shared/js/citizen-box.mjs";
import { enhanceInputs } from "../../../../../shared/js/inputs.mjs";
import { holdLayout } from "../../../../../shared/js/hold-layout.mjs";
import { listingInfoView } from "../../../../../shared/js/listing-info.mjs";
import { loading } from "../../../../../shared/js/loading.mjs";
import { startLoad } from "../../../../../shared/js/loader.mjs";
import { totalAccuracy } from "../../../hub/formulas/game-formulas.mjs";
import { getGender, setGender, genderOk, genderOf } from "../../../../../shared/js/gender.mjs";

/** @param {string} s @param {ParentNode} [r] @returns {any} */
const $ = (s, r = document) => r.querySelector(s);
const KEY = "sin-builder.state.v3";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
let planTimer = null;
const prefs = appPrefs({ app: "sin-builder", onStatus: (_s, t) => { try { status(t); } catch { /* page not ready */ } }, readLocal: load, writeLocal: (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked */ } } });
addEventListener("pagehide", () => { prefs.flush(); });
const PLAN = { sig: "", nodes: null, io: null };
// Everything is kept in this browser AND in the local hub (so it survives clearing the browser and follows you between browsers).
const save = () => {
  try { syncPreset(); } catch { /* presets are optional */ }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ }
  prefs.save(S);   // hub copy per profile, 700 ms after the last change
};

const S = Object.assign({ character: {}, equips: {}, stars: { id: "wolbi", sets: 5 }, starsCustom: {}, budget: 10000000, selected: "claw", planBudget: 10 }, load() || {});
let MOUNT_POOL = null, BUFFS = [], SKB = null, HFC = new Map();   // HFC: look-alike forecast per item id for the bargain hunt   // SKB: the character's skill build from the hub (/api/skill-build), shared with the Maple Watch       // potions, food and blessings with effect, duration, conflicts, shops and drops (hub /api/buffs, from meowdb + cozy.markets)
let CATALOG = null;     // faces and hairs of the appearance catalogue (msclassicfashion.com, via the hub)
let LOOKS = null;      // every skin, hair and face id the msclassicfashion.com index can draw (data/knowledge/looks.json)
let D = null;          // everything loaded (knowledge, workbook, hub)
/** @type {any} */ (window).__sin = { S, get D() { return D; } };
const sorts = { items: { key: "slot", dir: 1 }, plan: { key: "A", dir: 1 }, hunt: { key: "price", dir: 1 } };
let imported = null;

const status = (t) => { $("#status").textContent = t; };

// ---------- Build ----------
const CHAR0 = { level: 47, baseStr: 4, baseDex: 28, baseLuk: 219, baseInt: 4, apPerLevel: 5, startPoints: 25, manual: true, mastery: 20, warriorPot: true, cider: false, critSkill: true, mobLevel: 0, mobDef: 0, mobHp: 0 };
const charOf = () => ({ ...CHAR0, ...S.character });
const SLOT_ORDER_UI = ["hat", "earring", "overall", "top", "bottom", "cape", "gloves", "shoes", "claw", "stars", "pet"];
const UI_LABEL = { hat: "Hat", earring: "Earring", overall: "Overall", top: "Top", bottom: "Bottom", cape: "Cape", gloves: "Gloves", shoes: "Shoes", claw: "Weapon (claw)", stars: "Stars", pet: "Pet equip" };
const HUB = "";
const iconUrl = (u) => (u ? (u.startsWith("http") ? u : HUB + u) : null);

function applyStarsCustom() {
  D.kb.stars = D.starsBase.map((s) => ({ ...s }));   // market data only: no hand-edited stars
}
const starPrice = (s) => s.live_price ?? s.price_per_set;


const buffVal = (k) => { const bf = BUFFS.find((x) => String(x.id) === String((S.buffs || {})[k])); return bf ? Number(buffEffect(bf, k)?.value) || 0 : 0; };
const bare = (_title, body, o = {}) => html`${o.sub ? html`<p class="small muted">${o.sub}</p>` : nothing}${body}`;   // inside the "Budget and builder" tile: no tile of its own
function statRows(b) {
  const c = charOf();
  const totalAp = c.startPoints + c.apPerLevel * (c.level - 1);          // every character starts with 25 points and gets 5 per level
  const spent = c.baseStr + c.baseDex + c.baseInt + c.baseLuk;
  const left = totalAp - spent;
  const g = b.gear;
  // where each gear bonus comes from, so the numbers can be checked piece by piece
  const src = (k) => b.parts.filter((p) => p[k]).map((p) => `${p.item.name} ${p[k] > 0 ? "+" : ""}${Math.round(p[k] * 100) / 100}`).join(", ") || "no gear gives this";
  return [
    { kind: "pink", label: "GENDER", view: html`<button type="button" class="gender-btn" id="gender-toggle" aria-pressed=${String(getGender() === "female")} title="Click to switch between male and female">${getGender() === "female" ? "♀ Female" : "♂ Male"}</button>` },
    { kind: "pink", label: "LEVEL", input: { id: "level", value: c.level, min: 1, max: 200 } },
    { kind: "pink", label: "JOB", value: D.kb.character.job },
    { kind: "pink", label: "AP LEFT", value: String(left), note: left < 0 ? "over by " + -left : `of ${totalAp} points` },
    { kind: "sep" },
    { kind: "green", label: "BASE STR", input: { id: "baseStr", value: c.baseStr, min: 4, max: 999 }, note: `+${g.str} gear`, title: "Gear STR: " + src("str") },
    { kind: "green", label: "BASE DEX", input: { id: "baseDex", value: c.baseDex, min: 4, max: 999 }, note: `+${g.dex} gear`, title: "Gear DEX: " + src("dex") },
    { kind: "green", label: "BASE INT", input: { id: "baseInt", value: c.baseInt, min: 4, max: 999 }, note: `+${g.int} gear`, title: "Gear INT: " + src("int") },
    { kind: "green", label: "BASE LUK", input: { id: "baseLuk", value: c.baseLuk, min: 4, max: 999 }, note: `+${g.luk} gear`, title: "Gear LUK: " + src("luk") },
    { kind: "sep" },
    { kind: "blue", label: "STR", value: fmt(b.str), note: "total" },
    { kind: "blue", label: "DEX", value: fmt(b.dex), note: "total" },
    { kind: "blue", label: "INT", value: fmt(c.baseInt + g.int), note: "total" },
    { kind: "blue", label: "LUK", value: fmt(b.luk, 1), note: "total" },
    { kind: "blue", label: "ACC", value: fmt(LAST.acc = totalAccuracy({ dex: b.dex, level: c.level, luk: b.luk, direct: (g.acc || 0) + buffVal("acc"), nimbleBody: c.skillFx?.acc ?? 0 })), note: `Nimble Body +${c.skillFx?.acc ?? 0}${buffVal("acc") ? `, buff +${buffVal("acc")}` : ""}` },
    { kind: "blue", label: "AVOID", value: fmt(avoidFromStats(b.luk, b.dex) + (c.skillFx?.avoid ?? 0) + buffVal("avoid")), note: "stats, Nimble Body and buff" },
    { kind: "blue", label: "SPEED / JUMP", value: `+${(c.skillFx?.hasteSpeed ?? 0) + buffVal("speed")} / +${(c.skillFx?.hasteJump ?? 0) + buffVal("jump")}`, note: "Haste and buffs" },
    { kind: "pink", label: "AVG / THROW", value: fmt(b.avg, 1), note: `${fmt(b.min, 0)} – ${fmt(b.max, 0)}, crit-weighted` },
    ...damageTiles(b, c),
    { kind: "blue", label: "W.ATK", value: fmt(b.watk, 1), note: b.starWatk ? `${b.starWatk} from stars` : "" },
    { kind: "blue", label: "ATK POWER", value: fmt(b.attackPower) },
    { kind: "blue", label: "CRIT RATE", value: pct(b.critRate, 0) },
    { kind: "blue", label: "CRIT DMG", value: pct(b.critDmg, 0) },
  ];
}

function pieceOf(it, ov = null) {
  const c = charOf();
  const tooHigh = it.level != null && it.level > c.level;
  return { id: it.id, slot: it.slot, name: it.name, level: it.level, job: it.job ?? null, gender: it.gender ?? null, always: it.slot === "pet", price: it.crafted ? it.price : (it.live?.usual ?? it.price), crafted: !!it.crafted, icon: iconUrl(it.icon_url), stats: statChips({ ...(it.base || {}), ...(ov?.base || {}) }, { slots: ov?.slots ?? it.slots }), dim: tooHigh };
}

// Can this piece be worn? Level, and the stat it needs (and every other worn piece still needs) must be met by base + the other gear.
// What it takes to wear a piece: level, STR, DEX, INT, LUK and fame, 0 when the hub says none; "?" when the hub has not read it
function reqLine(it) {
  const r = it.req || {}, known = Object.values(r).some((v) => v != null);
  const cell = (k, l) => `${l} ${r[k] ?? (known ? 0 : "?")}`;
  return html`<p class=${"small " + (known ? "muted" : "neg")} title=${known ? "Requirements from the hub (meowdb card / cozy.markets)" : "The hub has not read this item's requirements yet: scan its card from the Wiki Data page"}>Needs: ${[cell("level", "Lv"), cell("str", "STR"), cell("dex", "DEX"), cell("int", "INT"), cell("luk", "LUK"), cell("fame", "Fame")].join(" · ")}</p>`;
}
let SPLIT_MSG = "", SPLIT_T = 0;   // the split button's answer, kept while the page redraws
function makeCanWear() {
  const c = charOf();
  const cache = new WeakMap();    // totals of one state (the planner asks about hundreds of pieces for the same state)
  const totalsOf = (st) => { let t = cache.get(st); if (!t) { const b = computeBuild(D.kb, st); t = { str: b.str, dex: b.dex, luk: b.luk, int: c.baseInt + b.gear.int }; cache.set(st, t); } return t; };
  return (it, slot, st = S) => {
    if (it.level != null && it.level > c.level) return false;
    // class: gear for your own class or for any class (a hat, a work glove); never another class's (a Warrior's gloves)
    { const j = String(it.job ?? "").toLowerCase(), pj = S.pieceJob || "usable"; if (j && pj !== "all") { const mine = String(D.kb.character.job || "Thief").toLowerCase(), ok = pj === "usable" ? (j === "any" || j === "all" || j.includes(mine)) : (j === "any" || j.includes(String(pj).toLowerCase())); if (!ok) return false; } }
    if (!genderOk(it.gender)) return false;          // a female-only top is never suggested to a male character
    const totals = totalsOf(st), eq = st.equips || {};
    const baseOf = (sl, k) => { const w = itemById(D.kb, eq[sl]?.item); return eq[sl]?.item ? (eq[sl].override?.base?.[k] ?? w?.base?.[k] ?? 0) : 0; };
    // pieces that come off when this one goes on: an overall replaces top and bottom, a top or bottom replaces the overall
    const off = slot === "overall" ? ["top", "bottom"] : slot === "top" || slot === "bottom" ? ["overall"] : [];
    const t = Object.fromEntries(Object.keys(totals).map((k) => [k, totals[k] - baseOf(slot, k) - off.reduce((a, o) => a + baseOf(o, k), 0)]));   // gear without this slot and what it replaces
    const need = it.req || {};
    for (const k of ["str", "dex", "luk", "int"]) if ((need[k] || 0) > t[k]) return false;
    const after = Object.fromEntries(Object.keys(t).map((k) => [k, t[k] + (it.base?.[k] || 0)]));
    for (const [sl, e] of Object.entries(eq)) { if (sl === slot || off.includes(sl)) continue; const w = itemById(D.kb, e.item); const r = w?.req || {}; for (const k of ["str", "dex", "luk", "int"]) if ((r[k] || 0) > after[k] - baseOf(sl, k)) return false; }
    return true;
  };
}
function starPiece(s) {
  return { id: s.id, slot: "stars", name: s.name + " stars", level: null, job: "Any", always: true, pin: true, rank: s.watk ?? 0, price: starPrice(s), icon: iconUrl(s.icon_url), stats: [s.watk != null ? { label: "W.ATK", value: "+" + s.watk, tone: "good" } : { label: "W.ATK", value: "?" }, ...(s.per_set ? [{ label: "per set", value: String(s.per_set) }] : []), ...(s.per_set && starPrice(s) ? [{ label: "meso per star", value: meso(Math.round(starPrice(s) / s.per_set)) }] : []), ...(starPrice(s) ? [{ label: "per set price", value: meso(starPrice(s)) }] : [])] };
}

// ---------- buffs: one dropdown per effect; buffs that share a slot cannot be used together ----------
const BUFF_GROUPS = [["ap", "Attack"], ["critRate", "Crit rate"], ["critDmg", "Crit damage"], ["acc", "Accuracy"], ["avoid", "Avoid"], ["speed", "Speed"], ["jump", "Jump"], ["wdef", "Defense"]];   // magic attack is in the data, not here: a Sin does not use it
const buffEffect = (bf, stat) => bf.effects.find((e) => e.stat === stat);
const SKILL_DEFAULT = { nimbleBody: 0, keenEyes: 0, luckySeven: 0, clawMastery: 20, criticalThrow: 30, haste: 0 };
const idOfName = (name) => Object.entries(SKILLS).find(([, k]) => k.name === name)?.[0];
// levels by name; an old save (levels by id) is read once into names
function skillNames() {
  const c = (S.character = S.character || {});
  if (!c.skillNames) { const old = { ...SKILL_DEFAULT, ...(c.skills || {}) }; c.skillNames = Object.fromEntries(Object.entries(old).filter(([id, v]) => SKILLS[id] && v).map(([id, v]) => [SKILLS[id].name, v])); }
  return c.skillNames;
}
const skillLevels = () => { const n = skillNames(), out = { ...SKILL_DEFAULT }; for (const id of Object.keys(SKILLS)) out[id] = Number(n[SKILLS[id].name]) || 0; return out; };
function applyBuffs() {
  const c = (S.character = S.character || {}), sel = S.buffs || {};
  const val = (stat) => { const bf = BUFFS.find((x) => String(x.id) === String(sel[stat])); return bf ? buffEffect(bf, stat)?.value ?? 0 : null; };
  c.apBuff = val("ap") ?? 0;
  c.buffCritRate = (val("critRate") ?? 0) / 100; c.buffCritDmg = (val("critDmg") ?? 0) / 100;
  // skills: Claw Mastery gives the attack power and the mastery, Critical Throw the crit; the rest is shown with the stats
  const fx = skillEffects(skillLevels());
  c.mastery = fx.attackPower; c.clawMasteryFactor = fx.masteryFactor; c.critSkill = true; c.critRate = fx.critRate; c.critDmg = fx.critDmg;
  c.apPerLevel = 5; c.skillFx = fx;
}
// What a skill does to this build (the six the damage maths knows); the shared table shows it under the skill's name.
function skillEffectText(s, v) {
  const id = idOfName(s.name); if (!id) return "";
  const fx = skillEffects({ [id]: v });
  return { nimbleBody: `ACC +${fx.acc}, avoid +${fx.avoid}`, keenEyes: `range +${fx.range} px`, luckySeven: `${fx.luckySevenPct}% a star`, clawMastery: `attack +${fx.attackPower}, mastery ${fx.masteryLevel}, retrieve ${Math.round(fx.retrieval * 100)}%`, criticalThrow: `crit ${Math.round(fx.critRate * 100)}%, +${Math.round(fx.critDmg * 100)}% damage`, haste: `speed +${fx.hasteSpeed}, jump +${fx.hasteJump}` }[id] || "";
}
// the build for the character's job and level; a new level means new SP, so it is fetched again (cached by the shared module)
async function ensureSkillBuild() {
  const job = charOf().job || "Assassin", lvl = charOf().level;
  if (SKB && SKB.job === job && SKB.level === Number(lvl)) return false;
  try { SKB = await loadSkillBuild(job, lvl); return true; } catch { return false; }
}
function skillsBoxView() {
  if (!SKB) return html`<p class="small muted">Skills load from the hub…</p>`;
  return skillBuildView(SKB, skillNames(), { effect: skillEffectText });
}
function buffCols() {
  const sel = S.buffs || {};
  const chosen = BUFF_GROUPS.map(([k]) => BUFFS.find((x) => String(x.id) === String(sel[k]))).filter(Boolean);
  const clash = []; for (const a of chosen) for (const b of chosen) if (a.id < b.id && (a.conflicts_with || []).some((n) => n.toLowerCase() === b.name.toLowerCase())) clash.push(`${a.name} and ${b.name}`);
  const groups = BUFF_GROUPS.map(([k, label]) => { const opts = BUFFS.filter((x) => buffEffect(x, k)); if (!opts.length) return null; return html`<div class="field"><span class="field__label">${label}</span><div class="icon-toggles">${opts.map((x) => html`<button type="button" class="icon-toggle" data-buff=${k} data-id=${x.id} aria-pressed=${String(String(sel[k]) === String(x.id))} title=${`${x.name}: ${k === "wdef" ? "DEF" : label} +${buffEffect(x, k).value}${k === "critRate" || k === "critDmg" ? "%" : ""}${x.duration_min ? `, ${x.duration_min} min` : ""}`}>${x.icon_url ? html`<img src=${x.icon_url} alt=${x.name}>` : x.name.slice(0, 2)}</button>`)}</div></div>`; }).filter(Boolean);
  const half = Math.ceil(groups.length / 2);
  return { a: groups.slice(0, half), b: groups.slice(half), clash: clash.length ? `Cannot be used together: ${clash.join("; ")}.` : "" };
}
/** Gear you already own is not paid for again; selling it when you replace it adds its price to the budget. */
function sellOwned(slot) { const e = S.equips[slot]; if (!e?.owned) return; const it = itemById(D.kb, e.item); if (it?.price) S.credit = (S.credit || 0) + it.price; }

// ---- presets: named sets of equipment, stars, character and look. The selected one is outlined and follows every change ----
const snapshot = () => JSON.parse(JSON.stringify({ equips: S.equips, stash: S.stash || {}, stars: S.stars, character: S.character, look: S.look || {}, buffs: S.buffs || {}, credit: S.credit || 0 }));
const syncPreset = () => { if (S.activePreset && S.presets?.[S.activePreset]) S.presets[S.activePreset] = snapshot(); };
function presetBar() {
  const names = Object.keys(S.presets || {});
  return html`<div class="preset-bar" role="group" aria-label="Presets">${names.map((n) => html`<span class=${"preset-chip" + (S.activePreset === n ? " is-on" : "")}><button type="button" class=${"chip-btn" + (S.activePreset === n ? " is-on" : "")} data-preset=${n} aria-pressed=${String(S.activePreset === n)}>${n}</button><button type="button" class="preset-x" data-preset-del=${n} aria-label=${"Delete preset " + n} title="Delete this preset">×</button></span>`)}${names.includes("My level 47 Sin") || S.hideSeed ? nothing : html`<button type="button" id="preset" class="chip-btn" title="Fills the equipment with the gear you listed (level 47 Assassin)">My level 47 Sin</button>`}<span class="preset-new"><input id="preset-name" type="text" placeholder="Name this set…" aria-label="Preset name" maxlength="40"><button type="button" id="preset-save" class="btn btn--sm">Save as preset</button></span><span id="preset-msg" class="small muted" role="status">${presetNote}</span></div>`;
}
// Lucky Seven against the monster you train on (the suite's damage model, /formulas/damage.mjs): per hit, per cast and casts to kill.
// Monster level, W.DEF and HP are typed in (0 = no monster: no defence, no level gap).
/** The newest build numbers, kept so the monster picker can work out hit chance and casts to kill for every monster it lists. */
const LAST = { b: /** @type {any} */ (null), c: /** @type {any} */ (null), raw: /** @type {any} */ (null), acc: 0 };
function damageTiles(b, c) {
  const raw = weaponHit({ weapon: "claw", stats: { luk: b.luk, str: b.str, dex: b.dex }, watk: b.watk, attackPower: b.attackPower, skillPct: 150, attack: "luckySeven" });
  LAST.b = b; LAST.c = c; LAST.raw = raw;
  const r = againstMob(raw, { level: c.level, mob: { level: c.mobLevel, def: c.mobDef }, crit: { rate: b.critRate || 0, damage: b.critDmg || 0 } });
  const k = c.mobHp > 0 ? hitsToKill(c.mobHp, r) : null;
  return [
    { kind: "pink", label: "LUCKY SEVEN", value: `${fmt(r.hit.min, 0)} – ${fmt(r.crit.max, 0)}`, note: `${fmt(r.perCast.avg, 0)} a cast (2 stars)`, title: "Per star at Lv 20 (150%): multiplier 3.0, mastery 0.5, then the monster's W.DEF and level and your crits" },
    { kind: "pink", label: "MOB LV", input: { id: "mobLevel", value: c.mobLevel, min: 0, max: 200 }, note: !c.mobLevel ? "0 = none" : c.mobLevel > c.level ? `${Math.round((1 - levelScale(c.mobLevel, c.level)) * 100)}% less: ${c.mobLevel - c.level} levels above you` : "no level penalty" },
    { kind: "pink", label: "MOB W.DEF", input: { id: "mobDef", value: c.mobDef, min: 0, max: 9999 }, note: c.mobDef ? `x ${fmt(100 / (c.mobDef + 100), 2)}` : "" },
    { kind: "pink", label: "MOB HP", input: { id: "mobHp", value: c.mobHp, min: 0, max: 99999999 }, note: k ? `${k.average} casts (${k.best}–${k.worst})` : "for casts to kill" },
  ];
}

// Many handlers call save(); renderBuild() in one go: draw once per frame instead of once per call.
let rbFrame = 0, presetNote = "";
// "Items to scan": its own block, kept across redraws and placed right under the Character builder (movable like every block)
const POOL_PANEL = Object.assign(document.createElement("details"), { id: "scan-pool-panel", className: "tile-surface", open: true });
render(html`<summary class="tile__head"><div><h2 class="tile__title">Items to scan</h2><p class="tile__sub" id="scan-pool-sum">pick the items "Get new prices" reads</p></div></summary><div class="tile__body" id="scan-pool"></div>`, POOL_PANEL);
const poolEl = (sel) => POOL_PANEL.querySelector(sel);
// "Where you train": pick the map, then the monster; its level, W.DEF, HP and avoid fill the damage tiles, and every monster on the map shows your hit chance and how many casts it takes
const MOB_PANEL = Object.assign(document.createElement("details"), { id: "mob-panel", className: "tile-surface", open: false });
render(html`<summary class="tile__head"><div><h2 class="tile__title">Where you train</h2><p class="tile__sub" id="mob-sum">choose the map and the monster: hit chance, defence and casts to kill</p></div></summary><div class="tile__body" id="mob-pick"></div>`, MOB_PANEL);
const oddsMemo = new Map();
/** Hit chance and casts-to-kill for one monster against the current build (estimate: the hit chance rule is the common MapleStory one, see formulas/kill-odds.mjs). */
function mobMath(mob) {
  const { b, c, raw } = LAST; if (!b || !c || !raw) return null;
  const key = [mob.id, c.level, LAST.acc, raw.avg, raw.min, raw.max, b.critRate, b.critDmg].join("|");
  let v = oddsMemo.get(key); if (v) return v;
  const r = againstMob(raw, { level: c.level, mob: { level: mob.level, def: mob.defense }, crit: { rate: b.critRate || 0, damage: b.critDmg || 0 } });
  const hc = playerHitChance({ accuracy: LAST.acc, level: c.level, mobLevel: mob.level, mobAvoid: mob.avoid || 0 });
  const odds = killOdds({ hit: { min: r.hit.min, max: r.hit.max }, critMult: r.hit.max ? r.crit.max / r.hit.max : 1, critRate: b.critRate || 0, hits: r.hits || 1, hitChance: hc, hp: mob.hp });
  v = { r, hc, odds }; if (oddsMemo.size > 400) oddsMemo.clear(); oddsMemo.set(key, v); return v;
}
const oddsPct = (x) => (x >= 0.995 ? "100%" : x < 0.005 ? "0%" : Math.round(x * 100) + "%");
const MOBPICK = mountMapMobPicker(MOB_PANEL.querySelector("#mob-pick"), {
  storeKey: "sin-builder.mobPick",
  selectedId: () => S.character?.mobId ?? null,
  onPick: (mob) => { S.character = { ...S.character, mobId: mob.id, mobLevel: mob.level, mobDef: mob.defense || 0, mobHp: mob.hp, mobAvoid: mob.avoid || 0 }; save(); renderBuild(); },
  columns: (mob) => {
    const m = mobMath(mob);
    if (!m) return [{ label: "Hit chance", cell: "–" }, { label: "Damage a hit", cell: "–" }, { label: "Casts to kill", cell: "–" }, { label: "1 / 2 / 3 / 4+ casts", cell: "–" }];
    const o = m.odds;
    return [
      { label: "Hit chance", cell: html`<span title="Estimate from your ACC against the monster's avoid">${oddsPct(m.hc)}</span>` },
      { label: "Damage a hit", cell: `${fmt(m.r.hit.min, 0)} – ${fmt(m.r.crit.max, 0)}` },
      { label: "Casts to kill", cell: Number.isFinite(o.average) ? o.average.toFixed(1) : "never" },
      { label: "1 / 2 / 3 / 4+ casts", cell: o.casts.map(oddsPct).join(" · ") },
    ];
  },
});
function renderBuild() { if (rbFrame) return; rbFrame = 1; queueMicrotask(() => { rbFrame = 0; keepPosition(document.body, renderBuildNow); }); }
// A stat typed in the character's stat window: only the stat window, the item stats and the plan's "out of date" note are redrawn, never the whole view.
function statInput(id, v) {
  const c = charOf(); const base = ["baseStr", "baseDex", "baseInt", "baseLuk"];
  if (base.includes(id)) { const total = c.startPoints + c.apPerLevel * (c.level - 1); const others = base.filter((k) => k !== id).reduce((a, k) => a + c[k], 0); v = Math.max(4, Math.min(v, total - others)); }   // you cannot spend more AP than you have
  S.character[id] = v; save(); renderStatsOnly();
}
function renderStatsOnly() { return keepPosition(document.body, renderStatsOnlyNow); }
function renderStatsOnlyNow() {
  applyBuffs(); applyStarsCustom();
  S.character = { ...CHAR0, ...S.character };
  const b = computeBuild(D.kb, S);
  if ($("#statw")) {
    renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
    // the redraw drops the − / + wrappers the first draw had, which made the boxes jump wider; put them back and keep focus
    const was = document.activeElement?.getAttribute?.("data-id") && $("#statw").contains(document.activeElement) ? document.activeElement.getAttribute("data-id") : null;
    enhanceInputs($("#statw"));
    if (was) /** @type {HTMLElement | null} */ ($(`#statw input[data-id="${was}"]`))?.focus({ preventScroll: true });
  }
  if ($("#slot-detail")) renderSlotDetail(b);
  // the plan is not redrawn: only its "out of date" notice follows the change
  const sig = JSON.stringify([S.equips, S.stars, S.character, S.buffs, S.budget, S.credit, S.planBudget, S.starsCustom]);
  const stale = $("#planner .plan-stale");
  if (PLAN.nodes && PLAN.sig !== sig && !stale && $("#planner")) { const n = document.createElement("div"); n.className = "plan-stale"; render(html`<span>You changed something since this plan was built: it is out of date.</span> <button type="button" class="btn btn--primary plan-go" id="plan-go">Build again</button>`, n); $("#planner").prepend(n); $("#plan-go")?.addEventListener("click", () => renderBuild()); }
  else if (stale && PLAN.sig === sig) stale.remove();
}
function renderBuildNow() {
  // keep the page the same size while the view is redrawn (a preset or a gear change no longer makes it jump)
  const pin = holdLayout(document.querySelector("#view-build"));
  applyBuffs();
  applyStarsCustom();
  const host = $("#view-build");
  S.character = { ...CHAR0, ...S.character };
  const b = computeBuild(D.kb, S);
  const left = Math.max(0, S.budget + (S.credit || 0) - b.cost.total);
  const canWear = makeCanWear();
  const budgetK = Math.round(S.budget / 1000);
  const bc = buffCols();
  const budgetBody = html`<div class="budget-row"><div class="kpis"><div class="kpi"><b>${meso(b.cost.total)}</b><small>spent</small></div><div class="kpi"><b>${meso(left)}</b><small>left</small></div>${S.credit ? html`<div class="kpi"><b>+${meso(S.credit)}</b><small>from selling old gear</small></div>` : nothing}</div>
        <label class="field"><span class="field__label">Budget in thousands (1K and up)</span><input id="budget" type="number" min="1" step="1" value=${budgetK}></label>
        <input id="budget-range" class="range" type="range" min="0" max="100" step="1" value=${Math.round(Math.log10(Math.max(1, budgetK)) / 5 * 100)} aria-label="Budget slider (1K to 100M)"><div class="small muted">Slide between 1K and 100M meso</div>
        <div class="cluster">${[1000, 5000, 10000, 25000, 50000, 100000].map((k) => html`<button type="button" class="btn btn--sm bud-q" data-k=${k}>${k >= 1000 ? k / 1000 + "M" : k + "K"}</button>`)}</div></div><div id="planner" class="planner"></div>`;
  fresh(html`<section class="tile-surface build-top" aria-label="Pieces, equipment, character and stats">
      <header class="tile__head"><h2 class="tile__title">Character builder</h2><p class="tile__sub">Equips, item stats, equip inventory and character</p></header>
      <div class="build-top__tools">${presetBar()}</div>

      <div class="build-top__grid">
        <div id="eq" class="bt bt--eq"></div>
        <div id="slot-detail" class="bt bt--edit"></div>
        <div class="bt bt--char"><header class="pp__head"><span>Character</span></header><section class="tile-surface avatar-tile"><div class="avatar-row"><img id="avatar" class="character-view" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="Your character wearing the equipment" width="162" height="162"></div><datalist id="dl-hair"></datalist><datalist id="dl-face"></datalist><details class="citizen-details" id="stats-details" open><summary>Stats</summary><div id="statw"></div></details><details class="citizen-details" open><summary>Citizenship and crafting</summary><div id="citizen-host"></div></details></section></div>
      </div>
      <div class="build-top__skills" aria-label="Skills and buffs">
        <header class="pp__head"><span>Skills</span><span class="small muted">SP per job at your level · meowdb.com skill pages, through the hub</span></header>
        <div id="skill-build">${skillsBoxView()}</div>
        <header class="pp__head"><span>Buffs</span><span class="small muted">Click a buff's icon to use it; one per kind</span></header>
        <div class="cols-4 cols-4--buffs"><div id="buff-col-a" class="buff-col">${bc.a}</div><div id="buff-col-b" class="buff-col">${bc.b}</div></div>
        <div id="buff-clash" class="small text-warn">${bc.clash}</div>
        <button id="auto-split" class="btn btn--sm" type="button" title="Advice only, nothing is changed: the DEX needed to wear the claw and clothes, every other point in LUK, and how many AP Resets moving there takes">Best LUK / DEX split (advice)</button><span id="split-msg" class="small" role="status" aria-live="polite"></span>
      </div></section>
    <section class="tile-surface" id="bargains-tile" aria-labelledby="bargains-h"><header class="tile__head"><h2 class="tile__title" id="bargains-h">Bargain finder</h2><p class="tile__sub">The cheapest thief gear by one stat in the hub's saved listings, with what each would do to your damage</p></header><div id="bargains" class="tile__body"></div></section>
    ${tileView("Budget and builder", budgetBody, { sub: `items ${meso(b.cost.items)} · scrolls ${meso(b.cost.scrolls)} · stars ${meso(b.cost.stars)}. The plan below spends it.` })}

    <details id="ways-box" class="more tile-surface pad" ?open=${!!S.waysOpen}><summary><h2 class="tile__title" style="display:inline;font:inherit">Every way to add damage, slot by slot (market prices)</h2></summary><div id="ways"></div></details>
`, host);
  { const m = $("#split-msg"); if (m) m.textContent = SPLIT_MSG; }   // set by hand later: a plain text box, not a lit part
  host.querySelector(".build-top")?.after(POOL_PANEL); POOL_PANEL.after(MOB_PANEL); MOBPICK.refresh();
  pin();
  const ch = $("#citizen-host"); if (ch) { fresh(citizenBoxView(), ch); bindCitizenBox(ch, () => { repriceScrolls(D); PLAN.sig = ""; renderBuild(); }); }
  renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
  host.querySelectorAll("[data-c]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.c] = Number(i.value) || 0; save(); renderStatsOnly(); }));
  host.querySelectorAll(".icon-toggle[data-buff]").forEach((bt) => bt.addEventListener("click", () => { const k = bt.dataset.buff; S.buffs = { ...(S.buffs || {}), [k]: String((S.buffs || {})[k]) === bt.dataset.id ? null : bt.dataset.id }; applyBuffs(); save(); renderBuild(); }));
  if (SKB) bindSkillBuild($("#skill-build"), SKB, skillNames, (lv) => { S.character.skillNames = lv; applyBuffs(); save(); renderBuild(); });   // never more than the job's SP
  ensureSkillBuild().then((got) => { if (got) { S.character.skillNames = fitLevels(SKB, skillNames()); renderBuild(); } });
  host.querySelectorAll("[data-cb]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.cb] = i.checked; save(); renderBuild(); }));
  const refreshAvatar = async () => {
    const look = S.look || {};
    const worn = wornPieces(Object.fromEntries(Object.entries(S.equips).map(([slot, e]) => [slot, { name: itemById(D.kb, e.item)?.name }])));
    const r = await avatarSrc({ skinId: look.skinId ?? 2000, hairName: look.hairName, faceName: look.faceName, hairId: look.hairId ?? (look.hairName ? null : 30130), faceId: look.faceId ?? (look.faceName ? null : 20021), wornNames: worn });
    const img = $("#avatar"); if (img) { img.src = r.src; img.style.opacity = "1"; }
    const note = $("#avatar-note"); if (note) note.textContent = `Character art by Nexon (originally Wizet), matched by item name (GMS v83 sprites). ${r.resolved.worn} of ${r.resolved.total} worn pieces found${look.hairName && !r.resolved.hair ? "; hair name not found" : ""}${look.faceName && !r.resolved.face ? "; face name not found" : ""}.`;
  };
  $("#statw")?.addEventListener("click", (e) => { if (!/** @type {any} */ (e.target).closest("#gender-toggle")) return; setGender(getGender() === "female" ? "male" : "female"); renderBuild(); MOUNT_POOL?.(); });
  false && $("#gender-toggle")?.addEventListener("click", () => { setGender(getGender() === "female" ? "male" : "female"); renderBuild(); });
  host.querySelectorAll("[data-look]").forEach((i) => i.addEventListener("change", () => { S.look = { ...(S.look || {}), [i.dataset.look]: i.tagName === "SELECT" ? Number(i.value) : i.value }; save(); refreshAvatar(); }));
  [["hairName", "dl-hair", "Hair"], ["faceName", "dl-face", "Face"]].forEach(([k, dl, cat]) => { const inp = host.querySelector('[data-look="' + k + '"]'); inp?.addEventListener("input", async () => { const names = await suggestNames(inp.value, cat); render(names.map((n) => html`<option value=${n}>`), $("#" + dl)); }); });
  host.querySelectorAll("[data-look-cat]").forEach((b) => b.addEventListener("click", () => { S.pieceCat = b.dataset.lookCat; S.selected = b.dataset.lookCat; save(); renderBuild(); }));
  refreshAvatar();
  $("#avatar").addEventListener("error", (e) => { e.target.style.opacity = ".25"; });
  $("#auto-split").addEventListener("click", () => {
    const c = charOf(); const auto = computeBuild(D.kb, { ...S, character: { ...c, manual: false } });
    const total = c.startPoints + c.apPerLevel * (c.level - 1), baseDex = Math.max(4, auto.autoBaseDex);
    const luk = Math.max(4, total - baseDex - c.baseStr - c.baseInt), was = { dex: c.baseDex, luk: c.baseLuk };
    /* advice only: your stats stay as they are (moving points needs AP Resets, one per point) */
    const moved = Math.abs(was.dex - baseDex);
    const msg = was.dex === baseDex && was.luk === luk ? `Already the best: ${baseDex} base DEX (what the claw and clothes need), ${luk} base LUK.` : `Advice: base DEX ${was.dex} → ${baseDex}, base LUK ${was.luk} → ${luk} (DEX kept at what the claw and clothes need). That is ${moved} point${moved === 1 ? "" : "s"} to move, one AP Reset each; your stats were not changed.`;
    SPLIT_MSG = msg; renderBuild();
    SPLIT_MSG = msg; const m = $("#split-msg"); if (m) m.textContent = msg; clearTimeout(SPLIT_T); SPLIT_T = /** @type {any} */ (setTimeout)(() => { SPLIT_MSG = ""; const x = $("#split-msg"); if (x) x.textContent = ""; }, 15000);
  });
  $("#budget-range")?.addEventListener("input", (e) => { const k = Math.round(Math.pow(10, Number(/** @type {any} */ (e.target).value) / 100 * 5)); $("#budget").value = k; }); $("#budget-range")?.addEventListener("change", (e) => { S.budget = Math.round(Math.pow(10, Number(/** @type {any} */ (e.target).value) / 100 * 5)) * 1000; save(); renderBuild(); });
  { const box = $("#ways-box"), draw = () => renderWays($("#ways"), { kb: D.kb, S, canWear, budgetLeft: left }); box?.addEventListener("toggle", () => { S.waysOpen = box.open; save(); if (box.open) draw(); }); if (box?.open) draw(); }
  $("#budget").addEventListener("change", (e) => { S.budget = Math.max(1, Number(/** @type {any} */ (e.target).value) || 1) * 1000; save(); renderBuild(); });
  host.querySelectorAll(".bud-q").forEach((bt) => bt.addEventListener("click", () => { S.budget = Number(bt.dataset.k) * 1000; save(); renderBuild(); }));

  // Equipment: every piece on the left, what you wear on the right (Overall and Top+Bottom exclude each other)
  $("#preset")?.addEventListener("click", () => {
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
    const d = /** @type {any} */ (e.target).closest("[data-preset-del]"); if (d) { delete S.presets[d.dataset.presetDel]; if (d.dataset.presetDel === "My level 47 Sin") S.hideSeed = true; if (S.activePreset === d.dataset.presetDel) S.activePreset = null; save(); renderBuild(); return; }
    const b = /** @type {any} */ (e.target).closest("[data-preset]"); if (!b) return; const p = S.presets?.[b.dataset.preset]; if (!p) return;
    Object.assign(S, JSON.parse(JSON.stringify(p))); S.activePreset = b.dataset.preset; save(); renderBuild();
  });
  const hasOverall = !!S.equips.overall;
  const slotsList = SLOT_ORDER_UI.map((k) => ({ key: k, label: UI_LABEL[k], disabled: hasOverall && (k === "top" || k === "bottom") ? "Overall worn (click to use top and bottom)" : "" }));
  const wornMap = {};
  for (const [slot, e] of Object.entries(S.equips)) {
    const it = itemById(D.kb, e.item); if (!it) continue;
    // what the piece has right now: its base (and your edits), the stat the planned scrolls add, the slots left and how many scrolls are on it
    const fx = scrollEffect(D.kb, slot, e), left = slotsLeft(D.kb, slot, e), base = { ...(it.base || {}), ...(e.override?.base || {}) };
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
  wornMap.hair = { id: String(hairBase(S.look?.hairId ?? 30130)) }; wornMap.face = { id: String(faceBase(S.look?.faceId ?? 20021)) }; wornMap.skin = { id: String(S.look?.skinId ?? 2000) };
  const filters = { job: S.pieceJob || "usable", lvMin: S.pieceLvMin || 0, lvMax: S.pieceLvMax || 0, gender: getGender(), sort: S.pieceSort || "level" };
  const draw = (keepFocus = false) => renderPiecePicker($("#eq"), {
    slots: slotsList, worn: wornMap, pieces: [...equipPieces, ...lookPieces(LOOKS, { gender: getGender(), catalog: CATALOG })], category: S.pieceCat || S.selected || "all", query: S.pieceQ || "", keepFocus, filters, allFirst: true, look: [["skin", "Skin", S.look?.skinId ?? 2000], ["hair", "Hair", S.look?.hairId ?? 30130], ["face", "Face", S.look?.faceId ?? 20021]].map(([key, label, id]) => ({ key, label, icon: lookIcon(id, key) })), wornTitle: "Equip inventory", allTitle: "Equips", extraCats: [{ key: "skin", label: "Skin" }, { key: "hair", label: "Hair" }, { key: "face", label: "Face" }],
    onWear: (slot, id) => {
      if (slot === "skin" || slot === "hair" || slot === "face") { S.look = { ...(S.look || {}) }; if (slot === "skin") S.look.skinId = Number(id); else if (slot === "hair") S.look.hairId = Number(id) + hairColor(S.look.hairId ?? 0); else S.look.faceId = Number(id) + faceColor(S.look.faceId ?? 20021) * 100; S.selected = slot; save(); renderBuild(); return; }
      if (slot === "stars") S.stars = { id, sets: S.stars?.sets || 3 };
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
    onCategory: (c) => { if (c === "hair" || c === "face") fetchLookNames([...new Set((LOOKS?.[c] || []).map(c === "hair" ? hairBase : faceBase))], () => draw()); S.pieceCat = c; if (c !== "all") S.selected = c; save(); draw(); renderSlotDetail(computeBuild(D.kb, S)); },
    onQuery: (t) => { S.pieceQ = t; draw(true); },
    onFilter: (f) => { S.pieceJob = f.job; S.pieceSort = f.sort; S.pieceLvMin = f.lvMin; S.pieceLvMax = f.lvMax; setGender(f.gender); save(); },
    onSelect: (slot) => { S.selected = slot; save(); renderSlotDetail(computeBuild(D.kb, S)); },
    onEnable: () => { S.stash = S.stash || {}; if (S.equips.overall) { S.stash.overall = S.equips.overall; delete S.equips.overall; } for (const k of ["top", "bottom"]) if (S.stash[k] && !S.equips[k]) { S.equips[k] = S.stash[k]; delete S.stash[k]; } save(); renderBuild(); },
  });
  draw();
  renderSlotDetail(b);
  enhanceInputs($("#view-build"));
  // The plans are only worked out when what they depend on changed (gear, stars, character stats, buffs, budget), never for a new look, selection or filter,
  // and only while the builder is on screen. A finished plan is kept and shown again as it was.
  const sig = JSON.stringify([S.equips, S.stars, S.character, S.buffs, S.budget, S.credit, S.planBudget, S.starsCustom]);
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
      const run = () => {
        if (!$("#planner")) return;
        loading.start("Working out the plans"); loading.step("Comparing upgrades", 0.3);
        planTimer = setTimeout(() => renderPlanner($("#planner"), { kb: D.kb, S, suggestUpgrades, computeBuild, canWear, itemById, iconUrl, save, after: () => { PLAN.nodes = [...($("#planner")?.childNodes || [])]; PLAN.onclick = $("#planner")?.onclick; } })
          .then(() => { PLAN.sig = sig; PLAN.nodes = [...($("#planner")?.childNodes || [])]; PLAN.onclick = $("#planner")?.onclick; }).catch((e) => console.error(e)).finally(() => loading.done()), 60);
      };
      $("#plan-go")?.addEventListener("click", () => { $("#plan-go").disabled = true; $("#plan-go").textContent = "Building…"; run(); });
    }
  }
  renderMarket();
}
const setStars = () => D.kb.stars.find((s) => s.id === S.stars?.id) || null;

// Only stats the item itself has, or that a scroll for this slot can add; the clean roll range is the item's own value ±10% (rounded outward).
const SCROLL_STATS = { claw: ["watk"], gloves: ["watk", "acc", "critRate"], cape: ["luk", "dex", "acc"], earring: ["luk", "dex", "critDmg"], hat: ["acc"], top: [], bottom: [], overall: ["luk", "dex"], shoes: ["jump", "speed", "avoid"], pet: ["jump", "speed"] };
function ovFields(it, slot, cur) {
  const label = Object.fromEntries(OV_FIELDS);
  const keys = new Set([...Object.keys(it.base || {}).filter((k) => it.base[k]), ...(SCROLL_STATS[slot] || []), ...(D.kb.scroll_stats?.[slot] || [])]);
  return [...keys].filter((k) => label[k]).map((k) => { const v = it.base?.[k]; const rolls = v > 0 && k !== "critDmg" && k !== "critRate"; return [k, label[k], rolls ? Math.floor(v * 0.9) : null, rolls ? Math.ceil(v * 1.1) : null]; });
}
const OV_FIELDS = [["watk", "W.ATK"], ["critDmg", "Crit DMG %"], ["str", "STR"], ["dex", "DEX"], ["int", "INT"], ["luk", "LUK"], ["wdef", "W.DEF"], ["mdef", "M.DEF"], ["acc", "ACC"], ["avoid", "AVOID"], ["critRate", "Crit rate %"], ["hp", "HP"], ["mp", "MP"], ["jump", "Jump"], ["speed", "Speed"]];
function renderStarsEditor(host) {
  const star = setStars();
  if (!star) { fresh(tileView("Stars", html`<p class="empty">No stars chosen. Pick a star in the equipment list.</p>`), host); return; }
  const price = starPrice(star), sets = S.stars?.sets || 0;
  const want = S.starsTarget || 2000, need = star.per_set > 0 ? Math.ceil(want / star.per_set) : null;
  fresh(tileView(star.name, html`<label class="field"><span class="field__label" title="The total stars you want on the gear (the plan picks sets to reach it)">Stars wanted in total</span><input id="st-target" type="number" min="0" step="100" value=${want}></label>
    <p class="small muted">${need != null ? `${need} set${need === 1 ? "" : "s"} of ${star.per_set} stars reach ${want}. ` : "Stars per set are not known for this star, so set the sets yourself. "}<button type="button" class="btn btn--sm" id="st-use" ?disabled=${need == null}>Use ${need ?? "—"} sets</button></p>
    <label class="field"><span class="field__label">Sets</span><input id="st-sets" type="number" min="0" max="50" value=${sets}></label>
    <div class="table-wrap st-compact"><table class="sort-table"><tbody>
      <tr><th>W.ATK per star</th><td class="num">${star.watk ?? "?"}</td></tr>
      <tr><th>Stars per set</th><td class="num">${star.per_set ?? "?"}</td></tr>
      <tr><th>Price per set</th><td class="num">${price != null ? meso(price) : "—"}</td></tr>
      <tr><th>Price per star</th><td class="num">${star.per_set && price ? meso(Math.round(price / star.per_set)) : "—"}</td></tr>
      <tr><th>Total (${sets} sets)</th><td class="num">${price != null ? meso(price * sets) : "—"}</td></tr></tbody></table></div>`, { sub: "The star itself is chosen in the equipment list." }), host);
  $("#st-sets").addEventListener("change", (e) => { S.stars = { ...S.stars, sets: Math.max(0, Number(/** @type {any} */ (e.target).value) || 0) }; save(); renderBuild(); });
  $("#st-target").addEventListener("change", (e) => { S.starsTarget = Math.max(0, Number(/** @type {any} */ (e.target).value) || 0); save(); renderBuild(); });
  $("#st-use")?.addEventListener("click", () => { S.stars = { ...S.stars, sets: need }; save(); renderBuild(); });
}

const catName = (id) => (CATALOG?.rows || []).find((r) => r.id === Number(id))?.name?.replace(/ Hair$/, "") || null;   // the name msclassicfashion gives the style
function renderLookEditor(host, kind) {
  const L = S.look || {}, id = kind === "hair" ? L.hairId ?? 30130 : kind === "face" ? L.faceId ?? 20021 : L.skinId ?? 2000;
  const base = kind === "hair" ? hairBase(id) : kind === "face" ? faceBase(id) : id, n = kind === "skin" ? 0 : 8;
  const colorId = (c) => (kind === "hair" ? base + c : base + c * 100);
  if (kind !== "skin") fetchLookNames(Array.from({ length: 8 }, (_, c) => colorId(c)), () => { if (S.selected === kind) renderLookEditor(host, kind); });
  const have = new Set((kind === "hair" ? LOOKS?.hair : LOOKS?.face) || []);
  const lookTitle = kind === "skin" ? (SKINS.find(([, s]) => s === id) || ["Skin"])[0] : (catName(base) || lookName(base) || "Style " + (kind === "hair" ? Math.floor(base / 10) : base - 20000));
  const colors = Array.from({ length: n }, (_, c) => c).filter((c) => have.has(colorId(c)));
  fresh(html`<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${kind[0].toUpperCase() + kind.slice(1)}</span></header><div class="item-stats"><div class="slot-hero"><img class="item-icon item-icon--lg" src=${lookIcon(id, kind)} alt=""><div><b>${lookTitle}</b><div class="muted small">${kind === "skin" ? "Skin tone" : "Colour: " + (lookColor(id) || "…")}</div></div></div></div>${n ? html`<div class="color-row" role="group" aria-label="Colour">${colors.map((c) => html`<button type="button" class=${"color-btn" + (colorId(c) === id ? " is-on" : "")} data-color=${colorId(c)} title=${lookColor(colorId(c)) || "Colour " + (c + 1)}><img src=${lookIcon(colorId(c), kind)} alt="" width="48" height="48"><small>${lookColor(colorId(c)) || ""}</small></button>`)}</div>` : nothing}</div></section>`, host);
  host.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { S.look = { ...(S.look || {}), [kind === "hair" ? "hairId" : "faceId"]: Number(b.dataset.color) }; save(); renderBuild(); }));
}
/** Clean stats against what the slots can make: planned scrolls, and the maximum with Lesser (100%), Intermediate (60%) and Greater (10%) scrolls on every slot. */
function scrollRangeTable(stats, it, base, e) {
  const n = Number(it.slots) || 0;
  if (!stats.length || !n) return nothing;
  const fx = scrollEffect(D.kb, S.selected, e);
  const pctStat = (k) => k === "critDmg" || k === "critRate";
  const f = (k, v) => (pctStat(k) ? pct(v, 0) : fmt(v, 0));
  const gain = (k, tier) => { const hp = k === "hp" || k === "mp"; const g = hp ? { lesser: 10, intermediate: 15, greater: 20 }[tier] : { lesser: 1, intermediate: 2, greater: 3 }[tier]; return pctStat(k) ? g / 100 : g; };
  const rows = stats.map((k) => {
    const clean = Number(it.base?.[k]) || 0, planned = (Number(base[k]) || 0) + (fx?.stat === k ? fx.gain : 0);
    return html`<tr><th>${STAT_LABEL[k] || k}</th><td class="num">${f(k, clean)}</td><td class="num">${f(k, planned)}${planned !== clean ? html` <small class="muted">(+${f(k, planned - clean)})</small>` : nothing}</td><td class="num">${f(k, clean + n * gain(k, "lesser"))}</td><td class="num">${f(k, clean + n * gain(k, "intermediate"))}</td><td class="num">${f(k, clean + n * gain(k, "greater"))}</td></tr>`;
  });
  return html`<div class="table-wrap st-compact"><table class="sort-table"><thead><tr><th>Stat</th><th class="num">Clean</th><th class="num" title="What this piece has now: your edits and planned scrolls">Now</th><th class="num" title=${n + " slots of 100% scrolls"}>100%ed</th><th class="num" title=${n + " slots of 60% scrolls, if all succeed"}>60%ed</th><th class="num" title=${n + " slots of 10% scrolls, if all succeed"}>10%ed</th></tr></thead><tbody>${rows}</tbody></table></div><p class="small muted">Maximums assume every one of the ${n} slots succeeds.</p>`;
}
function renderSlotDetail(b) {
  const host = $("#slot-detail");
  const slot = S.selected;
  if (slot === "hair" || slot === "face" || slot === "skin") return renderLookEditor(host, slot);
  if (slot === "stars") return renderStarsEditor(host);
  const e = S.equips[slot];
  const it = itemById(D.kb, e?.item);
  if (!it) { fresh(tileView(UI_LABEL[slot] || slot, html`<p class="empty">${slot === "pet" ? "No pet equip worn. The hub has few pet items so far: scan them from cozy.markets to see their stats and scroll options." : "Nothing worn here. Pick a piece from All pieces."}</p>`), host); return; }
  const stats = D.kb.scroll_stats[slot] || [];
  const stat = e.scrollStat || stats[0];
  const price = it.live?.usual ?? it.price;
  const base = { ...(it.base || {}), ...(e.override?.base || {}) };
  const slots = e.override?.slots != null ? e.override.slots : it.slots;
  const hubId = it.hubId || it.live?.hubId;
  const pctK = (k) => k === "critDmg" || k === "critRate";
  fresh(html`<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${UI_LABEL[slot] || slot}</span></header>
    <div class="item-stats">
      <div class="slot-hero">${it.icon_url ? html`<img class="item-icon item-icon--lg" src=${iconUrl(it.icon_url)} alt="">` : nothing}<div><b>${it.name}</b><div class="muted small">${it.level != null ? "Lv " + it.level : ""}${it.level != null && price != null ? " · " : ""}${price != null ? meso(price) : ""}</div></div></div>
      ${it.listing ? html`${listingInfoView(it.listing)}${it.listing.sig && it.listing.hubId ? html`<button type="button" class="btn btn--sm btn--ghost" id="gone-listing" title="Sold or gone: leave this listing out of the plan for good">Unavailable</button>` : nothing}` : nothing}
      ${reqLine(it)}
      ${scrollRangeTable(stats, it, base, e)}
      <div class="ov-grid" data-stepper="fill">${ovFields(it, slot, base).map(([k, l, lo, hi]) => html`<label class="field"><span class="field__label">${l}${hi != null ? html` <small class="muted">(${lo}–${hi})</small>` : nothing}</span><input class="ov" data-k=${k} type="number" step="1" min=${lo ?? nothing} value=${pctK(k) ? Math.round((base[k] ?? 0) * 100) : base[k] ?? 0}></label>`)}<label class="field"><span class="field__label">Upgrade slots</span><input id="ov-slots" type="number" min="0" max="12" value=${slots ?? ""} placeholder="?"></label></div>
    </div></section>${hubId ? html`<section class="pp__col"><header class="pp__head"><span>Clean variants: buy, scroll, flip</span></header><div id="sin-variants"></div></section>` : nothing}`, host);
  // clean variants of this piece (below average, base, above average), each bought, scrolled and resold from real market data
  if (hubId) mountVariantPanel($("#sin-variants"), { itemId: Number(hubId), slot, target: null, stats: stats.map((k) => (k === "critDmg" ? "critDamage" : k)) });
  $("#sc-stat")?.addEventListener("change", (ev) => { e.scrollStat = /** @type {any} */ (ev.target).value; e.scrolls = {}; save(); renderStatsOnly(); });
  host.querySelectorAll(".sc-n").forEach((i) => i.addEventListener("change", () => { e.scrolls = e.scrolls || {}; e.scrolls[i.dataset.t] = Math.max(0, Number(i.value) || 0); e.scrollStat = $("#sc-stat")?.value || stat; save(); renderStatsOnly(); }));
  host.querySelectorAll(".ov").forEach((i) => i.addEventListener("change", () => { e.override = e.override || { base: {} }; e.override.base = { ...(e.override.base || {}), [i.dataset.k]: (Number(i.value) || 0) / (i.dataset.k === "critDmg" || i.dataset.k === "critRate" ? 100 : 1) }; save(); renderStatsOnly(); }));
  $("#ov-slots")?.addEventListener("change", (ev) => { e.override = e.override || { base: {} }; e.override.slots = /** @type {any} */ (ev.target).value === "" ? null : Math.max(0, Number(/** @type {any} */ (ev.target).value)); save(); renderStatsOnly(); });
  $("#gone-listing")?.addEventListener("click", async () => { const l = it.listing; await hubPost("/api/listing-flags", { item_id: Number(l.hubId), sig: l.sig, price: l.price, reason: "unavailable" }); location.reload(); });   // the plan is rebuilt from the remaining listings
  $("#ov-reset")?.addEventListener("click", () => { delete e.override; save(); renderStatsOnly(); });
  enhanceInputs(host);
}

// ---------- Market ----------
async function renderMarket() {
  const host = $("#bargains");
  if (!host) return;   // the Bargain finder lives in the builder view
  const opt = (list, cur) => list.map((c) => html`<option ?selected=${c === cur}>${c}</option>`);
  fresh(html`<p class="small muted">Re-filters the scan already saved in the hub: no new page loads. To refresh the scan, use “Get new prices” in the bar above, or the scan buttons in Scroll Lab.</p><div class="form-row">
      <label class="field"><span class="field__label">Category</span><select id="h-cat">${opt(["Earring", "Cape", "Gloves", "Claw", "Hat", "Top", "Bottom", "Overall", "Shoes"], S.hunt?.category || "Earring")}</select></label>
      <div id="h-sf" style="flex-basis:100%"></div>
      <label class="field"><span class="field__label" title="Listings with at least this many upgrade slots left">Slots left (at least)</span><input id="h-slots" type="number" min="0" max="10" .value=${String(S.hunt?.slots ?? 0)}></label>
      <label class="view-menu__check" title="Only listings with every slot of the item still free"><input type="checkbox" id="h-clean" .checked=${!!S.hunt?.clean}> Clean only</label>
      <label class="field"><span class="field__label">Max level</span><input id="h-lvl" type="number" min="0" .value=${String(S.hunt?.maxLevel ?? 50)}></label>
      <label class="field"><span class="field__label">Listed within (h)</span><input id="h-win" type="number" min="0" .value=${String(S.hunt?.within ?? 1)}></label>
      <button id="h-go" class="btn btn--primary" type="button">Filter</button></div><div id="hunt-out">${skeletonTable({ rows: 5, cols: 4 })}</div>
    ${imported ? tileView("Imported market export", html`<p class="small">${imported.name}: ${fmt(imported.count)} listings. Imported into this session; the hub keeps its own copy when the extension saves it.</p>`) : nothing}`, host);
  const L = { str: "STR", dex: "DEX", int: "INT", luk: "LUK", watk: "W.ATK", matk: "M.ATK", acc: "ACC", avoid: "AVOID", critRate: "Crit rate", critDamage: "Crit DMG", wdef: "W.DEF", mdef: "M.DEF", speed: "Speed", jump: "Jump" };
  const statsCell = (x) => { const st = x.stats || {}; const s = Object.keys(L).filter((k) => Number.isFinite(st[k]) && st[k] !== 0).map((k) => `${L[k]} ${st[k]}`); if (x.slots != null) s.unshift(`Slots ${x.slots}`); if (!s.length) return "—"; const h = Math.ceil(s.length / 2); return html`<small>${s.slice(0, h).join(" · ")}</small>${s.length > 1 ? html`<br><small>${s.slice(h).join(" · ")}</small>` : nothing}`; };
  const cols = () => [
    { key: "name", label: "Item", cell: (x) => html`<span class="tt-row-icon">${x.icon_url ? html`<img class="item-icon" src=${hubUrl(x.icon_url)} alt="">` : nothing}<b>${x.name}</b></span>`, value: (x) => x.name },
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
  const SK = "sin-builder.hunt.filter.v1", HF = loadStatFilter(SK);
  if (!HF.filter.rules.length && !localStorage.getItem(SK)) HF.filter = normalizeFilter({ join: "all", rules: [{ stat: S.hunt?.stat || "luk", op: ">=", value: S.hunt?.min ?? 1 }] });
  const drawSF = () => render(statFilterView({ filter: HF.filter, perPoint: HF.perPoint, saved: HF.saved, onFilter: (f) => { HF.filter = f; storeStatFilter(SK, HF); drawSF(); run(); }, onPerPoint: (s) => { HF.perPoint = s; storeStatFilter(SK, HF); drawSF(); }, onSaved: (l) => { HF.saved = l; storeStatFilter(SK, HF); drawSF(); } }), $("#h-sf"));
  const run = async () => {
    const first = HF.filter.rules[0];
    S.hunt = { slots: Number($("#h-slots").value) || 0, clean: $("#h-clean").checked, category: $("#h-cat").value, stat: first?.stat || "", min: first?.value ?? 0, maxLevel: Number($("#h-lvl").value), within: Number($("#h-win").value) }; save();
    const hubRules = toHubRules(HF.filter);
    const q = (within) => new URLSearchParams(Object.fromEntries(Object.entries({ ...(S.hunt.slots ? { slots: S.hunt.slots } : {}), ...(S.hunt.clean ? { clean: 1 } : {}), category: S.hunt.category, ...(hubRules.stats ? hubRules : {}), ...(within ? { within } : {}), maxLevel: S.hunt.maxLevel, job: "Thief", limit: 5000 }).map(([k, v]) => [k, String(v)])));   // thief and all-class gear only
    const out = $("#hunt-out");
    try {
      let r = await hub(`/api/hunt?${q(S.hunt.within * 60)}`, { ttl: 0 });   // the hub counts minutes; the box says hours
      /** @type {import("lit-html").TemplateResult | typeof nothing} */
      let note = nothing;
      // Only what was listed inside the window: older saved listings are not shown as bargains.
      // nothing inside the window: show the newest older listings (marked by age) instead of an empty table
      if (!(r.rows || []).length && S.hunt.within) { const old = await hub(`/api/hunt?${q(0)}`, { ttl: 0 }); if ((old.rows || []).length) { r = old; note = html`<p class="small text-warn">Nothing matching was listed in the last ${S.hunt.within} h. Showing the newest older listings instead (see “Listed”); “Get new prices” scans again.</p>`; } }
      if (!(r.rows || []).length) note = html`<p class="small neg">No saved listing matches at all. Scan the category first (“Get new prices”).</p>`;
      const NOT_THIEF = { claw: /^reef claw$/i };   // Reef Claw is not a thief claw: never a claw bargain
      const rows = (r.rows || r.items || []).map((x) => ({ ...x, price: x.price ?? x.unit_price })).filter((x) => !NOT_THIEF[S.hunt.category.toLowerCase()]?.test(String(x.name).trim()));
      const slotKey = S.hunt.category.toLowerCase();
      const cur = computeBuild(D.kb, S).avg;
      const dmgDelta = (x) => {
        const it = D.kb.items.find((i) => i.slot === slotKey && (i.hubId === x.item_id || i.live?.hubId === x.item_id));
        if (!it) return null;
        // every stat the listing shows counts (the hunted ones and the rest), not only the first rule's
        const over = {};
        for (const [k, v] of Object.entries(x.stats || {})) { if (!Number.isFinite(v) || k === "slots" || k === "level") continue; if (k === "critDamage") over.critDmg = v / 100; else if (k === "critRate") over.critRate = v / 100; else over[k] = v; }
        const next = JSON.parse(JSON.stringify(S));
        next.equips[slotKey] = { item: it.id, scrolls: {}, override: { base: { ...(it.base || {}), ...over } } };
        return computeBuild(D.kb, next).avg - cur;      // every stat counts: a +LUK piece can lose crit damage or accuracy and end up worse
      };
      rows.forEach((x) => { x.delta = dmgDelta(x); });
      const columns = cols();
      const drawT = () => draw(html`${note}${rows.length ? tableView({ columns, rows, sort: sorts.hunt, rowKey: (x) => x.sig || `${x.item_id}-${x.price}` }) : emptyState({ kind: "filtered", what: "saved listings with that stat", hint: "Scan this category first (Scroll Lab: “Scan the shown …”)." })}`, out);
      { const ids = [...new Set(rows.map((x) => Number(x.item_id)).filter((id) => id && !HFC.has(id)))]; if (ids.length) loadForecast({ ids }).then((m) => { for (const [k, v] of m) if (typeof k === "number") HFC.set(k, v); if (out.isConnected) drawT(); }); }
      out._redraw = drawT;   // the sort buttons redraw the latest result
      if (!out.dataset.sortBound) bindSort(out, sorts.hunt, () => out._redraw?.());
      drawT();
    } catch (e) { draw(errorBanner({ message: `Could not read the hunt from the hub: ${e.message}` }), out); }
  };
  $("#hunt-out").addEventListener("click", async (e) => { const b = /** @type {any} */ (e.target).closest("[data-gone]"); if (!b) return; await hubPost("/api/listing-flags", { item_id: Number(b.dataset.item), sig: b.dataset.gone, price: Number(b.dataset.price), reason: "unavailable" }); run(); });
  $("#h-go").addEventListener("click", run);
  ["#h-cat", "#h-lvl", "#h-win"].forEach((id) => $(id).addEventListener("change", run));
  drawSF();
  run();
}

// ---------- plumbing ----------
const renderers = { build: renderBuild, market: renderMarket };
function switchView(v) {
  document.querySelectorAll(".tab").forEach((t) => { const on = /** @type {any} */ (t).dataset.view === v; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", String(on)); });
  document.querySelectorAll(".view").forEach((s) => s.classList.toggle("is-active", s.id === "view-" + v));
  try { history.replaceState(null, "", "#" + v); } catch { /* ignore */ }
  renderers[v]?.();
}

async function main() {
  /** @type {any} */ (window).__appLoading = true;
  await initShell({ appId: "sin-builder", arrange: [{ at: "#view-build", flatten: [".build-mid", "#planner"], block: ".tile-surface" }], liveInputs: true, defaultNav: "left", defaultShape: "soft", footer: { about: "Plans gear, scrolls and stars for a level 50 Assassin. Your data stays on your computer.", sources: [
    { name: "cozy.markets", url: "https://cozy.markets/", used: "Item prices and listings", ageFrom: "cozy" },
    { name: "meso.watch", url: "https://meso.watch/", used: "Typical sale prices (workbook, 26 Nov 2026)" },
    { name: "meowdb", url: "https://meowdb.com/msclassic", used: "Damage formulas and price history", ageFrom: "meowdb" },
    { ...GAME_SOURCE, used: "Claw and star requirements, stats, stat ranges and icons. " + GAME_SOURCE.used },
  ] } });
  status("Loading…"); loading.step("Reading your saved build", 0.45);
  const load0 = startLoad({ label: "Starting Sin Builder" });
  let got = 0, total = 1;
  const track = (what, p) => { total++; return p.then((v) => { load0.step("Read " + what + " (" + (++got) + " of " + total + " requests)", got, total); return v; }); };
  load0.step("Asking the hub (0 of " + total + " requests)", 0, total);
  // one read of the hub's saved build serves both uses: first visit in this browser, and presets/characters this browser lacks
  let rec = { source: "offline" };
  try { rec = await track("saved build", prefs.reconcile()); } catch { /* hub off */ }
  const hubState = rec.source === "hub" ? rec.doc : null;   // the hub's copy was newer than this browser's: it is already in localStorage
  if (hubState) Object.assign(S, hubState);
  // presets and characters the hub kept are never lost: any preset or character this browser does not have yet is added back
  { const h = hubState;
    if (h?.presets) { S.presets = { ...h.presets, ...(S.presets || {}) }; }
    if (h?.chars?.length) { const have = new Set((S.chars || []).map((c) => c.name)); S.chars = [...(S.chars || []), ...h.chars.filter((c) => !have.has(c.name))]; }
  }
  loading.step("Loading buffs and looks", 0.6);
  // everything the first screen needs runs side by side
  const [buffs, , catalog, looks, loaded] = await Promise.all([
    track("buffs", hub("/api/buffs", { ttl: 60000 }).catch(() => null)),
    track("skill build", ensureSkillBuild()),
    track("looks catalogue", hub("/api/looks-catalog", { ttl: 300000 }).catch(() => null)),
    track("looks list", fetch("/data/knowledge/looks.json").then((r) => r.json()).catch(() => null)),
    track("items and prices", loading.track(loadAll(), "Reading items and prices").then((v) => ({ ok: v }), (e) => ({ err: e }))),
  ]);
  if (buffs) BUFFS = buffs.buffs || [];
  if (catalog) CATALOG = catalog;
  if (looks) LOOKS = looks;
  if (loaded.err) { load0.fail(loaded.err); throw loaded.err; }
  D = loaded.ok;
  // an earlier version of the preset gave Dark Cleave a DEX +4 it does not have (its bonus is LUK): drop that leftover
  if (S.equips.gloves?.override?.base?.dex === 4) { delete S.equips.gloves.override; save(); }
  if (!D.kb) { load0.done(); fresh(tileView("Cannot start", html`<p class="empty">The knowledge file is missing: ${D.notes.join("; ")}</p>`), $("#view-build")); return; }
  D.starsBase = JSON.parse(JSON.stringify(D.kb.stars));
  status(D.hub.online ? "Hub connected." : "Hub is off: showing workbook data only.");
  // "Items to scan" (under the builder, open unless you close it): only what this character can wear now (Thief or all-class, up to
  // its level, its gender or either, and on the market). "Get new prices" reads exactly the picked items, with their scrolls.
  const forSin = (h) => (!h.job || /thief|any|beginner|all/i.test(h.job)) && genderOk(genderOf(h.game_id));   /* Thief or all-class, your gender or either */
  const forThief = (h) => (h.level ?? 0) <= (charOf().level || 200) && forSin(h);
  const available = (h) => h.usual != null || h.lowest != null || h.listings > 0;   /* never seen on the market: not available */
  const OTHER_WEAPON = /^(Dagger|One-Handed .*|Two-Handed .*|Polearm|Spear|Wand|Staff|Bow|Crossbow|Knuckle|Gun|Cash Weapon)$/;   /* a Sin fights with a claw: no other weapon */
  const canWear = (h) => !/^(Equip|Monster Drop|Quest Item|Gem)$/.test(h.site_sub || "") && !OTHER_WEAPON.test(h.site_sub || h.category || "") && forThief(h) && available(h);
  let pool = null, EQ = null;   /* the equip list, read once for the picker and the bar */
  // the equip list plus every throwing star: stars are Use items on the site, so the equip list alone misses most of them
  const equipList = async () => EQ || (EQ = await (async () => { const eq = (await hubAll("/api/equip", { ttl: 0 })).items || [], have = new Set(eq.map((h) => h.id));
    let stars = []; try { stars = ((await hubAll("/api/items?limit=20000", { ttl: 60000 })).items || []).filter((h) => h.site_sub === "Throwing Star" && !have.has(h.id)); } catch { /* hub older */ }
    return [...eq.map((h) => (h.site_sub === "Throwing Star" ? { ...h, category: "Throwing Star" } : h)), ...stars.map((h) => ({ ...h, category: "Throwing Star" }))]; })());
  const poolSum = (ids) => { const el = poolEl("#scan-pool-sum"); if (el) el.textContent = ids.length ? `${ids.length} picked: "Get new prices" reads these and their scrolls` : `nothing picked: click items below, "Get new prices" reads only those`; };
  const panel = POOL_PANEL;
  try { if (localStorage.getItem("sin-builder.scanPoolOpen") === "0") panel?.removeAttribute("open"); } catch { /* blocked */ }
  panel?.addEventListener("toggle", () => { try { localStorage.setItem("sin-builder.scanPoolOpen", panel.open ? "1" : "0"); } catch { /* blocked */ } });
  // the item's default stats in one line (cozy.markets' numbers first, else meowdb's): "7 slots · W.ATK 29 · Crit 1"
  const STAT_KEYS = [["Slots", "slots", "upgrade_slots"], ["W.ATK", "watk", "w_atk"], ["M.ATK", "matk", "m_atk"], ["STR", "str"], ["DEX", "dex"], ["INT", "int"], ["LUK", "luk"],
    ["Crit", "critRate", "crit"], ["Crit dmg", "critDamage", "cdmg"], ["ACC", "acc"], ["AVOID", "avoid"], ["Speed", "speed"], ["Jump", "jump"], ["HP", "hp"], ["MP", "mp"], ["W.DEF", "wdef", "w_def"], ["M.DEF", "mdef", "m_def"]];
  const statLine = (st = {}) => STAT_KEYS.map(([label, ...keys]) => { const v = keys.map((k) => st[k]?.value).find((x) => Number.isFinite(x) && x !== 0); return v == null ? null : `${label} ${v}`; }).filter(Boolean).join(" · ");
  // the numbers behind statLine, under one name per stat (the hub may call W.ATK watk or w_atk), for the picker's stat filter (D1)
  const statValues = (st = {}) => { const o = {}; for (const [, key, ...alts] of STAT_KEYS) { const v = [key, ...alts].map((k) => st[k]?.value).find((x) => Number.isFinite(x)); if (v != null) o[key] = v; } return o; };
  const mountPool = () => equipList().then((all) => {
    const eq = all.filter(canWear);
    pool = mountItemPool(poolEl("#scan-pool"), { storeKey: "sin-builder.scanPool", onChange: (ids) => { poolSum(ids); bar?.refresh?.(); },
      items: eq.map((h) => ({ id: h.id, name: h.name, icon: h.icon_url, category: h.site_sub || h.category, job: h.job, level: h.level, stats: statLine(h.stats), statValues: statValues(h.stats), price: h.usual ?? h.lowest ?? null, scannedAt: h.last_scanned })),
      groups: [{ label: "Weapon", types: ["Claw", "Throwing Star"] }, { label: "Face, eyes and ears", types: ["Face Accessory", "Eye Accessory", "Earring"] }, { label: "Clothes and shoes", types: ["Top", "Bottom", "Overall", "Shoes"] }, { label: "Cape, gloves and hat", types: ["Cape", "Gloves", "Hat"] }],
      presets: [{ label: "My worn items", title: "Pick the items you wear in the builder", test: (h) => Object.values(S.equips || {}).some((e) => e?.item === "hub-" + h.id || itemById(D.kb, e?.item)?.name === h.name) }] });
    poolSum(scanIdsNow(all)); bar?.refresh?.();   /* the bar counted before the picker was there */
  }).catch(() => { fresh(html`<p class="small muted">The hub is not running: the item list could not be read.</p>`, poolEl("#scan-pool")); });
  mountPool(); MOUNT_POOL = mountPool;   /* drawn again when the gender or the level changes */
  document.addEventListener("change", (e) => { if (/** @type {any} */ (e.target).id === "level") setTimeout(() => MOUNT_POOL?.(), 0); });
  // only the picked items the character can wear now (a pick from a higher level or the other gender waits until it fits)
  const scanIdsNow = (all) => { const ok = new Set(all.filter(canWear).map((h) => h.id)); return (pool?.ids() || []).filter((id) => ok.has(id)); };
  const scanIds = async () => scanIdsNow(await equipList());
  // and with them, every scroll that adds Sin damage to those slots (W.ATK, LUK, DEX, crit rate, crit damage, accuracy; speed and jump on shoes), all tiers
  const SCROLL_STATS = ["watk", "luk", "dex", "critRate", "critDmg", "speed", "jump", "acc"];
  const scrollIdsFor = async (itemIds) => {
    const set = new Set(itemIds), slots = new Set((await equipList()).filter((h) => set.has(h.id)).map((h) => String(h.site_sub || h.category || "").toLowerCase()));
    const sc = (await hub("/api/items?category=Scrolls&limit=500", { ttl: 60000 })).items || [], byName = new Map(sc.map((h) => [norm(h.name), h.id])), out = Object.assign([], { names: [] });
    for (const slot of slots) for (const [stat, fam] of Object.entries(FAMILY[slot] || {})) if (SCROLL_STATS.includes(stat)) for (const t of CAT_TIERS) { const nm = `${fam} Scroll: ${t.label}`, id = byName.get(norm(nm)); if (id) out.push(id); else out.names.push(nm); }
    return out;
  };
  const bar = mountSourceBar($("#source-bar"), { label: "Prices", source: { name: "cozy.markets", url: "https://cozy.markets/items?cat=Equip" },
    job: async () => { const ids = await scanIds(); if (!ids.length) { POOL_PANEL.open = true; POOL_PANEL.scrollIntoView({ behavior: "smooth" }); throw new Error("Nothing picked: click the items to scan in \"Items to scan\" first."); } const sc = await scrollIdsFor(ids); return { kind: "items-scan", params: { ids: [...new Set([...ids, ...sc])], names: [...new Set(sc.names)], url: "https://cozy.markets/items?cat=Equip" } }; },   /* names: scrolls the hub does not know yet; the extension finds them with the site search */
    // the count and time: the items "Get new prices" will read (the picked ones, else the default set), their newest scan
    load: async () => { const ids = new Set(await scanIds()), eq = (await equipList()).filter((h) => ids.has(h.id));
      return { capturedAt: eq.map((h) => h.last_scanned).filter(Boolean).sort().pop() || null, count: eq.length }; }, getLabel: "Get new prices",
    onUpdated: () => { EQ = null; bar.refresh(); } });   /* after a scan: the new scan times */
  $("#tabs")?.addEventListener("click", (e) => { const b = /** @type {any} */ (e.target).closest(".tab"); if (b) switchView(b.dataset.view); });
  $("#import-file").addEventListener("change", async (e) => {
    const f = /** @type {any} */ (e.target).files[0]; if (!f) return;
    try { const j = parseMarketExport(JSON.parse(await f.text())); imported = { name: f.name, count: j.listings?.length ?? j.rows?.length ?? 0 }; status(`Imported ${f.name}.`); switchView("market"); }
    catch (err) { status("Import failed: " + err.message); }
  });
  const start = (location.hash || "").slice(1);
  loading.step("Drawing the builder", 0.9);
  switchView(renderers[start] ? start : "build");
  addMathPanel({ render: sinMath });
  setTimeout(() => loading.done(), 80);
  load0.done();
}
main().catch((e) => { loading.done(); console.error(e); status("Error: " + e.message); });
