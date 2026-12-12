// Sin Builder: one app. Sections: Build, Budget plan, Items & prices, Scroll routes, Stars, Market, Sources & data.
import "/shared/js/central-store.mjs";   // settings follow the hub (before anything reads them)
import { initShell } from "../../../../../shared/js/shell.mjs";
import { addMathPanel } from "/shared/js/math-logic.mjs";
import { sinMath } from "/formulas/math/sin.mjs";
import { mountSourceBar } from "../../../../../shared/js/source-bar.mjs";
import { mountItemPool } from "../../../../../shared/js/item-pool.mjs";
import { renderPiecePicker } from "../../../../../shared/js/piece-picker.mjs";
import { renderStatWindow } from "../../../../../shared/js/stat-window.mjs";
import { hub, hubUrl, getNewData } from "../../../../../shared/js/hub.mjs";
import { STAT_LABEL, FAMILY, TIERS as CAT_TIERS, norm } from "../../../../../shared/js/scrolls-catalog.mjs";
import { computeBuild, scrollEffect, suggestUpgrades, slotsLeft, itemById, scrollFor, TIERS, pricePerStar, setsFor } from "/formulas/sin/build.mjs";
import { comparePaths } from "/formulas/sin/math.mjs";
import { mountVariantPanel } from "/shared/js/variant-panel.mjs";
import { weaponHit, againstMob, hitsToKill, levelScale } from "/formulas/damage.mjs";
import { parseMarketExport } from "/formulas/sin/math.mjs";
import { renderPlanner } from "./planner-view.mjs";
import { renderWays } from "./ways.mjs";
import { SKILLS, skillEffects } from "/formulas/sin/skills.mjs";
import { loadForecast, forecastCell, forecastSortValue, FORECAST_TITLE } from "/shared/js/forecast.mjs";
import { loadSkillBuild, skillBuildHtml, bindSkillBuild, fitLevels } from "/shared/js/skill-build.mjs";
import { avoidFromStats } from "/formulas/game-formulas.mjs";
import { hubPost } from "../../../../../shared/js/hub.mjs";
import { avatarSrc, suggestNames, SKINS, lookPieces, fetchLookNames, lookColor, lookName, lookIcon, hairBase, hairColor, faceBase, faceColor } from "./avatar.mjs";
import { esc, fmt, meso, pct, signed, ago, ageClass, tile, chip, statusChip, table, bindSort, statChips } from "./ui.mjs";
import { loadAll, equipChoices, repriceScrolls } from "./data.mjs";
import { loadCraft } from "./craft.mjs";
import { citizenBoxHtml, bindCitizenBox } from "../../../../../formulas/npc.mjs";
import { enhanceInputs } from "../../../../../shared/js/inputs.mjs";
import { holdLayout } from "../../../../../shared/js/hold-layout.mjs";
import { listingInfo } from "../../../../../shared/js/listing-info.mjs";
import { loading } from "../../../../../shared/js/loading.mjs";
import { totalAccuracy } from "../../../../../formulas/game-formulas.mjs";
import { getGender, setGender, genderOk, genderOf } from "../../../../../shared/js/gender.mjs";

const $ = (s, r = document) => r.querySelector(s);
const CELL_SLOT = { weapon: "claw", ear: "earring", hat: "hat", top: "top", bottom: "bottom", gloves: "gloves", cape: "cape", shoes: "shoes", pet: "pet" };
const SLOT_CELL = Object.fromEntries(Object.entries(CELL_SLOT).map(([c, s]) => [s, c]));
const KEY = "sin-builder.state.v3";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
let pushTimer = null, planTimer = null;
const PLAN = { sig: "", nodes: null, io: null };
// Everything is kept in this browser AND in the local hub (so it survives clearing the browser and follows you between browsers).
const save = () => {
  try { syncPreset(); } catch { /* presets are optional */ }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ }
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { fetch("http://127.0.0.1:8770/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "sinState", value: JSON.stringify(S) }) }).catch(() => {}); }, 700);
};

const S = Object.assign({ character: {}, equips: {}, stars: { id: "wolbi", sets: 5 }, starsCustom: {}, budget: 10000000, selected: "claw", planBudget: 10 }, load() || {});
let MOUNT_POOL = null, BUFFS = [], SKB = null, HFC = new Map();   // HFC: look-alike forecast per item id for the bargain hunt   // SKB: the character's skill build from the hub (/api/skill-build), shared with the Buff Watch       // potions, food and blessings with effect, duration, conflicts, shops and drops (hub /api/buffs, from meowdb + cozy.markets)
let CATALOG = null;     // faces and hairs of the appearance catalogue (msclassicfashion.com, via the hub)
let AVAIL = null;      // hair and face styles you can get today (msclassicfashion.com, via the hub)
let LOOKS = null;      // every skin, hair and face id the msclassicfashion.com index can draw (data/knowledge/looks.json)
let D = null;          // everything loaded (knowledge, workbook, hub)
window.__sin = { S, get D() { return D; } };
const sorts = { items: { key: "slot", dir: 1 }, plan: { key: "A", dir: 1 }, hunt: { key: "price", dir: 1 } };
let hunt = { rows: [], note: "" };
let imported = null;

const status = (t) => { $("#status").textContent = t; };
const setStarsInPlan = () => D.kb.stars.find((s) => s.id === S.stars?.id);

// ---------- Build ----------
const CHAR0 = { level: 47, baseStr: 4, baseDex: 28, baseLuk: 219, baseInt: 4, apPerLevel: 5, startPoints: 25, manual: true, mastery: 20, warriorPot: true, cider: false, critSkill: true, mobLevel: 0, mobDef: 0, mobHp: 0 };
const charOf = () => ({ ...CHAR0, ...S.character });
const SLOT_ORDER_UI = ["hat", "earring", "overall", "top", "bottom", "cape", "gloves", "shoes", "claw", "stars", "pet"];
const UI_LABEL = { hat: "Hat", earring: "Earring", overall: "Overall", top: "Top", bottom: "Bottom", cape: "Cape", gloves: "Gloves", shoes: "Shoes", claw: "Weapon (claw)", stars: "Stars", pet: "Pet equip" };
const HUB = "http://127.0.0.1:8770";
const iconUrl = (u) => (u ? (u.startsWith("http") ? u : HUB + u) : null);

function applyStarsCustom() {
  D.kb.stars = D.starsBase.map((s) => ({ ...s }));   // market data only: no hand-edited stars
}
const starPrice = (s) => s.live_price ?? s.price_per_set;

function avatarUrl() {
  const look = { skin: 2000, hair: 30000, face: 20000, ...(S.look || {}) };
  const ids = [look.skin, look.skin + 10000, look.hair, look.face];
  for (const slot of Object.keys(S.equips)) { const it = itemById(D.kb, S.equips[slot].item); const g = it?.game_id; if (g) ids.push(g); }
  const parts = ids.map((itemId) => ({ itemId, version: "83", region: "GMS" }));
  return "https://maplestory.io/api/character/" + encodeURIComponent(parts.map((p) => JSON.stringify(p)).join(",")) + "/stand1/0?showears=false&resize=2";
}

const buffVal = (k) => { const bf = BUFFS.find((x) => String(x.id) === String((S.buffs || {})[k])); return bf ? Number(buffEffect(bf, k)?.value) || 0 : 0; };
const bare = (_title, body, o = {}) => `${o.sub ? `<p class="small muted">${o.sub}</p>` : ""}${body}`;   // inside the "Budget and builder" tile: no tile of its own
function statRows(b) {
  const c = charOf();
  const totalAp = c.startPoints + c.apPerLevel * (c.level - 1);          // every character starts with 25 points and gets 5 per level
  const spent = c.baseStr + c.baseDex + c.baseInt + c.baseLuk;
  const left = totalAp - spent;
  const g = b.gear;
  // where each gear bonus comes from, so the numbers can be checked piece by piece
  const src = (k) => b.parts.filter((p) => p[k]).map((p) => `${p.item.name} ${p[k] > 0 ? "+" : ""}${Math.round(p[k] * 100) / 100}`).join(", ") || "no gear gives this";
  return [
    { kind: "pink", label: "GENDER", html: `<button type="button" class="gender-btn" id="gender-toggle" aria-pressed="${getGender() === "female"}" title="Click to switch between male and female">${getGender() === "female" ? "♀ Female" : "♂ Male"}</button>` },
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
    { kind: "blue", label: "ACC", value: fmt(totalAccuracy({ dex: b.dex, level: c.level, luk: b.luk, direct: (g.acc || 0) + buffVal("acc"), nimbleBody: c.skillFx?.acc ?? 0 })), note: `Nimble Body +${c.skillFx?.acc ?? 0}${buffVal("acc") ? `, buff +${buffVal("acc")}` : ""}` },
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
  return `<p class="small ${known ? "muted" : "neg"}" title="${known ? "Requirements from the hub (meowdb card / cozy.markets)" : "The hub has not read this item's requirements yet: scan its card from the Wiki Data page"}">Needs: ${[cell("level", "Lv"), cell("str", "STR"), cell("dex", "DEX"), cell("int", "INT"), cell("luk", "LUK"), cell("fame", "Fame")].join(" · ")}</p>`;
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
const BUFF_GROUPS = [["ap", "Attack"], ["critRate", "Crit rate"], ["critDmg", "Crit damage"], ["acc", "Accuracy"], ["avoid", "Avoid"], ["speed", "Speed"], ["jump", "Jump"], ["wdef", "Defense (pies)"]];   // magic attack is in the data, not here: a Sin does not use it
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
function skillsBoxHtml() {
  if (!SKB) return `<p class="small muted">Skills load from the hub…</p>`;
  return skillBuildHtml(SKB, skillNames(), { effect: skillEffectText });
}
function buffColsHtml() {
  const sel = S.buffs || {};
  const chosen = BUFF_GROUPS.map(([k]) => BUFFS.find((x) => String(x.id) === String(sel[k]))).filter(Boolean);
  const clash = []; for (const a of chosen) for (const b of chosen) if (a.id < b.id && (a.conflicts_with || []).some((n) => n.toLowerCase() === b.name.toLowerCase())) clash.push(`${a.name} and ${b.name}`);
  const groups = BUFF_GROUPS.map(([k, label]) => { const opts = BUFFS.filter((x) => buffEffect(x, k)); if (!opts.length) return ""; return `<div class="field"><span class="field__label">${label}</span><div class="icon-toggles">${opts.map((x) => `<button type="button" class="icon-toggle" data-buff="${k}" data-id="${x.id}" aria-pressed="${String(sel[k]) === String(x.id)}" title="${esc(x.name)}: ${k === "wdef" ? "DEF" : label} +${buffEffect(x, k).value}${k === "critRate" || k === "critDmg" ? "%" : ""}${x.duration_min ? `, ${x.duration_min} min` : ""}">${x.icon_url ? `<img src="${esc(x.icon_url)}" alt="${esc(x.name)}">` : esc(x.name.slice(0, 2))}</button>`).join("")}</div></div>`; }).filter(Boolean);
  const half = Math.ceil(groups.length / 2);
  return { a: groups.slice(0, half).join(""), b: groups.slice(half).join(""), clash: clash.length ? `Cannot be used together: ${clash.join("; ")}.` : "" };
}
/** Gear you already own is not paid for again; selling it when you replace it adds its price to the budget. */
function sellOwned(slot) { const e = S.equips[slot]; if (!e?.owned) return; const it = itemById(D.kb, e.item); if (it?.price) S.credit = (S.credit || 0) + it.price; }

// ---- presets: named sets of equipment, stars, character and look. The selected one is outlined and follows every change ----
const snapshot = () => JSON.parse(JSON.stringify({ equips: S.equips, stash: S.stash || {}, stars: S.stars, character: S.character, look: S.look || {}, buffs: S.buffs || {}, credit: S.credit || 0 }));
const syncPreset = () => { if (S.activePreset && S.presets?.[S.activePreset]) S.presets[S.activePreset] = snapshot(); };
function presetBar() {
  const names = Object.keys(S.presets || {});
  return `<div class="preset-bar" role="group" aria-label="Presets">${names.map((n) => `<span class="preset-chip${S.activePreset === n ? " is-on" : ""}"><button type="button" class="chip-btn${S.activePreset === n ? " is-on" : ""}" data-preset="${esc(n)}" aria-pressed="${S.activePreset === n}">${esc(n)}</button><button type="button" class="preset-x" data-preset-del="${esc(n)}" aria-label="Delete preset ${esc(n)}" title="Delete this preset">×</button></span>`).join("")}${names.includes("My level 47 Sin") || S.hideSeed ? "" : `<button type="button" id="preset" class="chip-btn" title="Fills the equipment with the gear you listed (level 47 Assassin)">My level 47 Sin</button>`}<span class="preset-new"><input id="preset-name" type="text" placeholder="Name this set…" aria-label="Preset name" maxlength="40"><button type="button" id="preset-save" class="btn btn--sm">Save as preset</button></span><span id="preset-msg" class="small muted" role="status">${esc(presetNote)}</span></div>`;
}
// Lucky Seven against the monster you train on (the suite's damage model, /formulas/damage.mjs): per hit, per cast and casts to kill.
// Monster level, W.DEF and HP are typed in (0 = no monster: no defence, no level gap).
function damageTiles(b, c) {
  const raw = weaponHit({ weapon: "claw", stats: { luk: b.luk, str: b.str, dex: b.dex }, watk: b.watk, attackPower: b.attackPower, skillPct: 150, attack: "luckySeven" });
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
const POOL_PANEL = Object.assign(document.createElement("details"), { id: "scan-pool-panel", className: "tile-surface", open: true,
  innerHTML: `<summary class="tile__head"><div><h2 class="tile__title">Items to scan</h2><p class="tile__sub" id="scan-pool-sum">pick the items "Get new prices" reads</p></div></summary><div class="tile__body" id="scan-pool"></div>` });
const poolEl = (sel) => POOL_PANEL.querySelector(sel);
function renderBuild() { if (rbFrame) return; rbFrame = 1; queueMicrotask(() => { rbFrame = 0; renderBuildNow(); }); }
// A stat typed in the character's stat window: only the stat window, the item stats and the plan's "out of date" note are redrawn, never the whole view.
function statInput(id, v) {
  const c = charOf(); const base = ["baseStr", "baseDex", "baseInt", "baseLuk"];
  if (base.includes(id)) { const total = c.startPoints + c.apPerLevel * (c.level - 1); const others = base.filter((k) => k !== id).reduce((a, k) => a + c[k], 0); v = Math.max(4, Math.min(v, total - others)); }   // you cannot spend more AP than you have
  S.character[id] = v; save(); renderStatsOnly();
}
function renderStatsOnly() {
  applyBuffs(); applyStarsCustom();
  S.character = { ...CHAR0, ...S.character };
  const b = computeBuild(D.kb, S);
  if ($("#statw")) renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
  if ($("#slot-detail")) renderSlotDetail(b);
  // the plan is not redrawn: only its "out of date" notice follows the change
  const sig = JSON.stringify([S.equips, S.stars, S.character, S.buffs, S.budget, S.credit, S.planBudget, S.starsCustom]);
  const stale = $("#planner .plan-stale");
  if (PLAN.nodes && PLAN.sig !== sig && !stale && $("#planner")) { const n = document.createElement("div"); n.className = "plan-stale"; n.innerHTML = `<span>You changed something since this plan was built: it is out of date.</span> <button type="button" class="btn btn--primary plan-go" id="plan-go">Build again</button>`; $("#planner").prepend(n); $("#plan-go")?.addEventListener("click", () => renderBuild()); }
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
  host.innerHTML = `<section class="tile-surface build-top" aria-label="Pieces, equipment, character and stats">
      <header class="tile__head"><h2 class="tile__title">Character builder</h2><p class="tile__sub">Equips, item stats, equip inventory and character</p></header>
      <div class="build-top__tools">${presetBar()}</div>

      <div class="build-top__grid">
        <div id="eq" class="bt bt--eq"></div>
        <div id="slot-detail" class="bt bt--edit"></div>
        <div class="bt bt--char"><header class="pp__head"><span>Character</span></header><section class="tile-surface avatar-tile"><div class="avatar-row"><img id="avatar" class="character-view" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="Your character wearing the equipment" width="162" height="162"></div><datalist id="dl-hair"></datalist><datalist id="dl-face"></datalist><details class="citizen-details" id="stats-details" open><summary>Stats</summary><div id="statw"></div></details><details class="citizen-details" open><summary>Citizenship and crafting</summary><div id="citizen-host"></div></details></section></div>
      </div>
      <div class="build-top__skills" aria-label="Skills and buffs">
        <header class="pp__head"><span>Skills</span><span class="small muted">SP per job at your level · meowdb.com skill pages, through the hub</span></header>
        <div id="skill-build">${skillsBoxHtml()}</div>
        <header class="pp__head"><span>Buffs</span><span class="small muted">Click a buff's icon to use it; one per kind</span></header>
        <div class="cols-4 cols-4--buffs"><div id="buff-col-a" class="buff-col"></div><div id="buff-col-b" class="buff-col"></div></div>
        <div id="buff-clash" class="small text-warn"></div>
        <button id="auto-split" class="btn btn--sm" type="button" title="Advice only, nothing is changed: the DEX needed to wear the claw and clothes, every other point in LUK, and how many AP Resets moving there takes">Best LUK / DEX split (advice)</button><span id="split-msg" class="small" role="status" aria-live="polite">${esc(SPLIT_MSG)}</span>
      </div></section>
    <section class="tile-surface" id="bargains-tile" aria-labelledby="bargains-h"><header class="tile__head"><h2 class="tile__title" id="bargains-h">Bargain finder</h2><p class="tile__sub">The cheapest thief gear by one stat in the hub's saved listings, with what each would do to your damage</p></header><div id="bargains" class="tile__body"></div></section>
    ${tile("Budget and builder", `<div class="budget-row"><div class="kpis"><div class="kpi"><b>${meso(b.cost.total)}</b><small>spent</small></div><div class="kpi"><b>${meso(left)}</b><small>left</small></div>${S.credit ? `<div class="kpi"><b>+${meso(S.credit)}</b><small>from selling old gear</small></div>` : ""}</div>
        <label class="field"><span class="field__label">Budget in thousands (1K and up)</span><input id="budget" type="number" min="1" step="1" value="${budgetK}"></label>
        <input id="budget-range" class="range" type="range" min="0" max="100" step="1" value="${Math.round(Math.log10(Math.max(1, budgetK)) / 5 * 100)}" aria-label="Budget slider (1K to 100M)"><div class="small muted">Slide between 1K and 100M meso</div>
        <div class="cluster">${[1000, 5000, 10000, 25000, 50000, 100000].map((k) => `<button type="button" class="btn btn--sm bud-q" data-k="${k}">${k >= 1000 ? k / 1000 + "M" : k + "K"}</button>`).join("")}</div></div><div id="planner" class="planner"></div>`, { sub: `items ${meso(b.cost.items)} · scrolls ${meso(b.cost.scrolls)} · stars ${meso(b.cost.stars)}. The plan below spends it.` })}
    
    <details id="ways-box" class="more tile-surface pad"${S.waysOpen ? " open" : ""}><summary><h2 class="tile__title" style="display:inline;font:inherit">Every way to add damage, slot by slot (market prices)</h2></summary><div id="ways"></div></details>
`;
  host.querySelector(".build-top")?.after(POOL_PANEL);
  pin();
  const ch = $("#citizen-host"); if (ch) { ch.innerHTML = citizenBoxHtml(); bindCitizenBox(ch, () => { repriceScrolls(D); PLAN.sig = ""; renderBuild(); }); }
  renderStatWindow($("#statw"), { title: "", rows: statRows(b), onInput: statInput });
  host.querySelectorAll("[data-c]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.c] = Number(i.value) || 0; save(); renderStatsOnly(); }));
  { const bc = buffColsHtml(); $("#buff-col-a").innerHTML = bc.a; $("#buff-col-b").innerHTML = bc.b; $("#buff-clash").textContent = bc.clash; }
  host.querySelectorAll(".icon-toggle[data-buff]").forEach((bt) => bt.addEventListener("click", () => { const k = bt.dataset.buff; S.buffs = { ...(S.buffs || {}), [k]: String((S.buffs || {})[k]) === bt.dataset.id ? null : bt.dataset.id }; applyBuffs(); save(); renderBuild(); }));
  if (SKB) bindSkillBuild($("#skill-build"), SKB, skillNames, (lv) => { S.character.skillNames = lv; applyBuffs(); save(); renderBuild(); });   // never more than the job's SP
  ensureSkillBuild().then((got) => { if (got) { S.character.skillNames = fitLevels(SKB, skillNames()); renderBuild(); } });
  host.querySelectorAll("[data-cb]").forEach((i) => i.addEventListener("change", () => { S.character[i.dataset.cb] = i.checked; save(); renderBuild(); }));
  const refreshAvatar = async () => {
    const look = S.look || {};
    const worn = Object.values(S.equips).map((e) => itemById(D.kb, e.item)?.name).filter(Boolean);
    const r = await avatarSrc({ skinId: look.skinId ?? 2000, hairName: look.hairName, faceName: look.faceName, hairId: look.hairId ?? (look.hairName ? null : 30130), faceId: look.faceId ?? (look.faceName ? null : 20021), wornNames: worn });
    const img = $("#avatar"); if (img) { img.src = r.src; img.style.opacity = "1"; }
    const note = $("#avatar-note"); if (note) note.textContent = `Drawn from maplestory.io by item name (GMS v83). ${r.resolved.worn} of ${r.resolved.total} worn pieces found${look.hairName && !r.resolved.hair ? "; hair name not found" : ""}${look.faceName && !r.resolved.face ? "; face name not found" : ""}.`;
  };
  $("#statw")?.addEventListener("click", (e) => { if (!e.target.closest("#gender-toggle")) return; setGender(getGender() === "female" ? "male" : "female"); renderBuild(); MOUNT_POOL?.(); });
  false && $("#gender-toggle")?.addEventListener("click", () => { setGender(getGender() === "female" ? "male" : "female"); renderBuild(); });
  host.querySelectorAll("[data-look]").forEach((i) => i.addEventListener("change", () => { S.look = { ...(S.look || {}), [i.dataset.look]: i.tagName === "SELECT" ? Number(i.value) : i.value }; save(); refreshAvatar(); }));
  [["hairName", "dl-hair", "Hair"], ["faceName", "dl-face", "Face"]].forEach(([k, dl, cat]) => { const inp = host.querySelector('[data-look="' + k + '"]'); inp?.addEventListener("input", async () => { const names = await suggestNames(inp.value, cat); $("#" + dl).innerHTML = names.map((n) => '<option value="' + esc(n) + '">').join(""); }); });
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
    SPLIT_MSG = msg; const m = $("#split-msg"); if (m) m.textContent = msg; clearTimeout(SPLIT_T); SPLIT_T = setTimeout(() => { SPLIT_MSG = ""; const x = $("#split-msg"); if (x) x.textContent = ""; }, 15000);
  });
  $("#budget-range")?.addEventListener("input", (e) => { const k = Math.round(Math.pow(10, Number(e.target.value) / 100 * 5)); $("#budget").value = k; }); $("#budget-range")?.addEventListener("change", (e) => { S.budget = Math.round(Math.pow(10, Number(e.target.value) / 100 * 5)) * 1000; save(); renderBuild(); });
  { const box = $("#ways-box"), draw = () => renderWays($("#ways"), { kb: D.kb, S, canWear, budgetLeft: left }); box?.addEventListener("toggle", () => { S.waysOpen = box.open; save(); if (box.open) draw(); }); if (box?.open) draw(); }
  $("#budget").addEventListener("change", (e) => { S.budget = Math.max(1, Number(e.target.value) || 1) * 1000; save(); renderBuild(); });
  host.querySelectorAll(".bud-q").forEach((bt) => bt.addEventListener("click", () => { S.budget = Number(bt.dataset.k) * 1000; save(); renderBuild(); }));

  // Equipment: every piece on the left, what you wear on the right (Overall and Top+Bottom exclude each other)
  $("#preset")?.addEventListener("click", () => {
    const find = (slot, ...names) => D.kb.items.find((i) => i.slot === slot && !i.variantOf && genderOk(i.gender) && names.some((n) => i.name.toLowerCase().includes(n)));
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
    const d = e.target.closest("[data-preset-del]"); if (d) { delete S.presets[d.dataset.presetDel]; if (d.dataset.presetDel === "My level 47 Sin") S.hideSeed = true; if (S.activePreset === d.dataset.presetDel) S.activePreset = null; save(); renderBuild(); return; }
    const b = e.target.closest("[data-preset]"); if (!b) return; const p = S.presets?.[b.dataset.preset]; if (!p) return;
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
        const old = document.createElement("div"); old.className = "plan-stale"; old.innerHTML = `<span>You changed something since this plan was built: it is out of date.</span> <button type="button" class="btn btn--primary plan-go" id="plan-go">Build again</button>`;
        pl.prepend(old);
      } else
      pl.innerHTML = bare("", `<div class="plan-start"><p><strong>The plan is not worked out while you change things.</strong> Set your character, gear, stars and budget first; changing a stat or a piece does nothing slow. When you are ready, press Build: it compares every upgrade, every piece on the market and every scroll mix for this exact character, which takes a few seconds.</p><p class="small muted">${PLAN.nodes ? "You changed something since the last plan: the plan below is out of date until you build again." : "Nothing is built yet."}</p><button type="button" class="btn btn--primary plan-go" id="plan-go">Build</button></div>`);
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
const c0 = () => charOf();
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
  if (!star) { host.innerHTML = tile("Stars", `<p class="empty">No stars chosen. Pick a star in the equipment list.</p>`); return; }
  const price = starPrice(star), sets = S.stars?.sets || 0;
  const want = S.starsTarget || 2000, need = star.per_set > 0 ? Math.ceil(want / star.per_set) : null;
  host.innerHTML = tile(esc(star.name), `<label class="field"><span class="field__label" title="The total stars you want on the gear (the plan picks sets to reach it)">Stars wanted in total</span><input id="st-target" type="number" min="0" step="100" value="${want}"></label>
    <p class="small muted">${need != null ? `${need} set${need === 1 ? "" : "s"} of ${star.per_set} stars reach ${want}. ` : "Stars per set are not known for this star, so set the sets yourself. "}<button type="button" class="btn btn--sm" id="st-use"${need != null ? "" : " disabled"}>Use ${need ?? "—"} sets</button></p>
    <label class="field"><span class="field__label">Sets</span><input id="st-sets" type="number" min="0" max="50" value="${sets}"></label>
    <div class="table-wrap st-compact"><table class="sort-table"><tbody>
      <tr><th>W.ATK per star</th><td class="num">${star.watk ?? "?"}</td></tr>
      <tr><th>Stars per set</th><td class="num">${star.per_set ?? "?"}</td></tr>
      <tr><th>Price per set</th><td class="num">${price != null ? meso(price) : "—"}</td></tr>
      <tr><th>Price per star</th><td class="num">${star.per_set && price ? meso(Math.round(price / star.per_set)) : "—"}</td></tr>
      <tr><th>Total (${sets} sets)</th><td class="num">${price != null ? meso(price * sets) : "—"}</td></tr></tbody></table></div>`, { sub: "The star itself is chosen in the equipment list." });
  $("#st-sets").addEventListener("change", (e) => { S.stars = { ...S.stars, sets: Math.max(0, Number(e.target.value) || 0) }; save(); renderBuild(); });
  $("#st-target").addEventListener("change", (e) => { S.starsTarget = Math.max(0, Number(e.target.value) || 0); save(); renderBuild(); });
  $("#st-use")?.addEventListener("click", () => { S.stars = { ...S.stars, sets: need }; save(); renderBuild(); });
}

const catName = (id) => (CATALOG?.rows || []).find((r) => r.id === Number(id))?.name?.replace(/ Hair$/, "") || null;   // the name msclassicfashion gives the style
function renderLookEditor(host, kind) {
  const L = S.look || {}, id = kind === "hair" ? L.hairId ?? 30130 : kind === "face" ? L.faceId ?? 20021 : L.skinId ?? 2000;
  const base = kind === "hair" ? hairBase(id) : kind === "face" ? faceBase(id) : id, n = kind === "skin" ? 0 : 8;
  const colorId = (c) => (kind === "hair" ? base + c : base + c * 100);
  if (kind !== "skin") fetchLookNames(Array.from({ length: 8 }, (_, c) => colorId(c)), () => { if (S.selected === kind) renderLookEditor(host, kind); });
  const have = new Set((kind === "hair" ? LOOKS?.hair : LOOKS?.face) || []);
  host.innerHTML = `<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${kind[0].toUpperCase() + kind.slice(1)}</span></header><div class="item-stats"><div class="slot-hero"><img class="item-icon item-icon--lg" src="${lookIcon(id, kind)}" alt=""><div><b>${esc(kind === "skin" ? (SKINS.find(([, s]) => s === id) || ["Skin"])[0] : (catName(base) || lookName(base) || "Style " + (kind === "hair" ? Math.floor(base / 10) : base - 20000)))}</b><div class="muted small">${kind === "skin" ? "Skin tone" : "Colour: " + esc(lookColor(id) || "…")}</div></div></div></div>${n ? `<div class="color-row" role="group" aria-label="Colour">${Array.from({ length: n }, (_, c) => c).filter((c) => have.has(colorId(c))).map((c) => `<button type="button" class="color-btn${colorId(c) === id ? " is-on" : ""}" data-color="${colorId(c)}" title="${esc(lookColor(colorId(c)) || "Colour " + (c + 1))}"><img src="${lookIcon(colorId(c), kind)}" alt="" width="48" height="48"><small>${esc(lookColor(colorId(c)) || "")}</small></button>`).join("")}</div>` : ""}</div></section>`;
  host.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { S.look = { ...(S.look || {}), [kind === "hair" ? "hairId" : "faceId"]: Number(b.dataset.color) }; save(); renderBuild(); }));
}
/** Clean stats against what the slots can make: planned scrolls, and the maximum with Lesser (100%), Intermediate (60%) and Greater (10%) scrolls on every slot. */
function scrollRangeTable(stats, it, base, e) {
  const n = Number(it.slots) || 0;
  if (!stats.length || !n) return "";
  const fx = scrollEffect(D.kb, S.selected, e);
  const pctStat = (k) => k === "critDmg" || k === "critRate";
  const f = (k, v) => (pctStat(k) ? pct(v, 0) : fmt(v, 0));
  const gain = (k, tier) => { const hp = k === "hp" || k === "mp"; const g = hp ? { lesser: 10, intermediate: 15, greater: 20 }[tier] : { lesser: 1, intermediate: 2, greater: 3 }[tier]; return pctStat(k) ? g / 100 : g; };
  const rows = stats.map((k) => {
    const clean = Number(it.base?.[k]) || 0, planned = (Number(base[k]) || 0) + (fx?.stat === k ? fx.gain : 0);
    return `<tr><th>${esc(STAT_LABEL[k] || k)}</th><td class="num">${f(k, clean)}</td><td class="num">${f(k, planned)}${planned !== clean ? ` <small class="muted">(+${f(k, planned - clean)})</small>` : ""}</td><td class="num">${f(k, clean + n * gain(k, "lesser"))}</td><td class="num">${f(k, clean + n * gain(k, "intermediate"))}</td><td class="num">${f(k, clean + n * gain(k, "greater"))}</td></tr>`;
  }).join("");
  return `<div class="table-wrap st-compact"><table class="sort-table"><thead><tr><th>Stat</th><th class="num">Clean</th><th class="num" title="What this piece has now: your edits and planned scrolls">Now</th><th class="num" title="${n} slots of 100% scrolls">100%ed</th><th class="num" title="${n} slots of 60% scrolls, if all succeed">60%ed</th><th class="num" title="${n} slots of 10% scrolls, if all succeed">10%ed</th></tr></thead><tbody>${rows}</tbody></table></div><p class="small muted">Maximums assume every one of the ${n} slots succeeds.</p>`;
}
function renderSlotDetail(b) {
  const host = $("#slot-detail");
  const slot = S.selected;
  if (slot === "hair" || slot === "face" || slot === "skin") return renderLookEditor(host, slot);
  if (slot === "stars") return renderStarsEditor(host);
  const e = S.equips[slot];
  const it = itemById(D.kb, e?.item);
  if (!it) { host.innerHTML = tile(UI_LABEL[slot] || slot, `<p class="empty">${slot === "pet" ? "No pet equip worn. The hub has few pet items so far: scan them from cozy.markets to see their stats and scroll options." : "Nothing worn here. Pick a piece from All pieces."}</p>`); return; }
  const stats = D.kb.scroll_stats[slot] || [];
  const left = slotsLeft(D.kb, slot, e);
  const stat = e.scrollStat || stats[0];
  const price = it.live?.usual ?? it.price;
  const base = { ...(it.base || {}), ...(e.override?.base || {}) };
  const slots = e.override?.slots != null ? e.override.slots : it.slots;
  host.innerHTML = `<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${esc(UI_LABEL[slot] || slot)}</span></header>
    <div class="item-stats">
      <div class="slot-hero">${it.icon_url ? `<img class="item-icon item-icon--lg" src="${esc(iconUrl(it.icon_url))}" alt="">` : ""}<div><b>${esc(it.name)}</b><div class="muted small">${it.level != null ? "Lv " + esc(it.level) : ""}${it.level != null && price != null ? " · " : ""}${price != null ? meso(price) : ""}</div></div></div>
      ${it.listing ? listingInfo(it.listing) + (it.listing.sig && it.listing.hubId ? `<button type="button" class="btn btn--sm btn--ghost" id="gone-listing" title="Sold or gone: leave this listing out of the plan for good">Unavailable</button>` : "") : ""}
      ${reqLine(it)}
      ${scrollRangeTable(stats, it, base, e)}
      <div class="ov-grid" data-stepper="fill">${ovFields(it, slot, base).map(([k, l, lo, hi]) => `<label class="field"><span class="field__label">${l}${hi != null ? ` <small class="muted">(${lo}–${hi})</small>` : ""}</span><input class="ov" data-k="${k}" type="number" step="1" ${lo != null ? `min="${lo}"` : ""} value="${k === "critDmg" || k === "critRate" ? Math.round((base[k] ?? 0) * 100) : base[k] ?? 0}"></label>`).join("")}<label class="field"><span class="field__label">Upgrade slots</span><input id="ov-slots" type="number" min="0" max="12" value="${slots ?? ""}" placeholder="?"></label></div>
    </div></section>`;
  // clean variants of this piece (below average, base, above average), each bought, scrolled and resold from real market data
  const hubId = it.hubId || it.live?.hubId;
  if (hubId) { host.insertAdjacentHTML("beforeend", `<section class="pp__col"><header class="pp__head"><span>Clean variants: buy, scroll, flip</span></header><div id="sin-variants"></div></section>`); mountVariantPanel($("#sin-variants"), { itemId: Number(hubId), slot, target: null, stats: stats.map((k) => (k === "critDmg" ? "critDamage" : k)) }); }
  $("#sc-stat")?.addEventListener("change", (ev) => { e.scrollStat = ev.target.value; e.scrolls = {}; save(); renderStatsOnly(); });
  host.querySelectorAll(".sc-n").forEach((i) => i.addEventListener("change", () => { e.scrolls = e.scrolls || {}; e.scrolls[i.dataset.t] = Math.max(0, Number(i.value) || 0); e.scrollStat = $("#sc-stat")?.value || stat; save(); renderStatsOnly(); }));
  host.querySelectorAll(".ov").forEach((i) => i.addEventListener("change", () => { e.override = e.override || { base: {} }; e.override.base = { ...(e.override.base || {}), [i.dataset.k]: (Number(i.value) || 0) / (i.dataset.k === "critDmg" || i.dataset.k === "critRate" ? 100 : 1) }; save(); renderStatsOnly(); }));
  $("#ov-slots")?.addEventListener("change", (ev) => { e.override = e.override || { base: {} }; e.override.slots = ev.target.value === "" ? null : Math.max(0, Number(ev.target.value)); save(); renderStatsOnly(); });
  $("#gone-listing")?.addEventListener("click", async () => { const l = it.listing; await hubPost("/api/listing-flags", { item_id: Number(l.hubId), sig: l.sig, price: l.price, reason: "unavailable" }); location.reload(); });   // the plan is rebuilt from the remaining listings
  $("#ov-reset")?.addEventListener("click", () => { delete e.override; save(); renderStatsOnly(); });
  enhanceInputs(host);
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
  const host = $("#bargains");
  host.innerHTML = bare("", `<div class="form-row">
      <label class="field"><span class="field__label">Category</span><select id="h-cat">${["Earring", "Cape", "Gloves", "Claw", "Hat", "Top", "Bottom", "Overall", "Shoes"].map((c) => `<option${c === (S.hunt?.category || "Earring") ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">Stat</span><select id="h-stat">${["luk", "dex", "watk", "str", "critDamage", "critRate"].map((c) => `<option${c === (S.hunt?.stat || "luk") ? " selected" : ""}>${c}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">At least</span><input id="h-min" type="number" min="0" value="${S.hunt?.min ?? 1}"></label>
      <label class="field"><span class="field__label" title="Listings with at least this many upgrade slots left">Slots left (at least)</span><input id="h-slots" type="number" min="0" max="10" value="${S.hunt?.slots ?? 0}"></label>
      <label class="view-menu__check" title="Only listings with every slot of the item still free"><input type="checkbox" id="h-clean"${S.hunt?.clean ? " checked" : ""}> Clean only</label>
      <label class="field"><span class="field__label">Max level</span><input id="h-lvl" type="number" min="0" value="${S.hunt?.maxLevel ?? 50}"></label>
      <label class="field"><span class="field__label">Listed within (h)</span><input id="h-win" type="number" min="0" value="${S.hunt?.within ?? 1}"></label>
      <button id="h-go" class="btn btn--primary" type="button">Filter</button></div><div id="hunt-out"><p class="empty">Loading…</p></div>`,
    { sub: "Re-filters the scan already saved in the hub: no new page loads. To refresh the scan, use “Get new prices” in the bar above, or the scan buttons in Scroll Lab." });
  const run = async () => {
    S.hunt = { slots: Number($("#h-slots").value) || 0, clean: $("#h-clean").checked, category: $("#h-cat").value, stat: $("#h-stat").value, min: Number($("#h-min").value), maxLevel: Number($("#h-lvl").value), within: Number($("#h-win").value) }; save();
    const q = (within) => new URLSearchParams({ ...(S.hunt.slots ? { slots: S.hunt.slots } : {}), ...(S.hunt.clean ? { clean: 1 } : {}), category: S.hunt.category, stat: S.hunt.stat, min: S.hunt.min, ...(within ? { within } : {}), maxLevel: S.hunt.maxLevel, job: "Thief", limit: 5000 });   // thief and all-class gear only
    try {
      let r = await hub(`/api/hunt?${q(S.hunt.within * 60)}`, { ttl: 0 });   // the hub counts minutes; the box says hours
      let note = "";
      // Only what was listed inside the window: older saved listings are not shown as bargains.
      // nothing inside the window: show the newest older listings (marked by age) instead of an empty table
      if (!(r.rows || []).length && S.hunt.within) { const old = await hub(`/api/hunt?${q(0)}`, { ttl: 0 }); if ((old.rows || []).length) { r = old; note = `<p class="small text-warn">Nothing matching was listed in the last ${S.hunt.within} h. Showing the newest older listings instead (see “Listed”); “Get new prices” scans again.</p>`; } }
      if (!(r.rows || []).length) note = `<p class="small neg">No saved listing matches at all. Scan the category first (“Get new prices”).</p>`;
      const NOT_THIEF = { claw: /^reef claw$/i };   // Reef Claw is not a thief claw: never a claw bargain
      const rows = (r.rows || r.items || []).map((x) => ({ ...x, price: x.price ?? x.unit_price })).filter((x) => !NOT_THIEF[S.hunt.category.toLowerCase()]?.test(String(x.name).trim()));
      const slotKey = S.hunt.category.toLowerCase();
      const cur = computeBuild(D.kb, S).avg;
      const dmgDelta = (x) => {
        const it = D.kb.items.find((i) => i.slot === slotKey && (i.hubId === x.item_id || i.live?.hubId === x.item_id));
        if (!it) return null;
        const key = S.hunt.stat === "critDamage" ? "critDmg" : S.hunt.stat, val = key === "critDmg" ? x.value / 100 : x.value;
        const next = JSON.parse(JSON.stringify(S));
        next.equips[slotKey] = { item: it.id, scrolls: {}, override: { base: { ...(it.base || {}), [key]: val } } };
        return computeBuild(D.kb, next).avg - cur;      // every stat counts: a +LUK piece can lose crit damage or accuracy and end up worse
      };
      rows.forEach((x) => { x.delta = dmgDelta(x); });
      { const ids = [...new Set(rows.map((x) => Number(x.item_id)).filter((id) => id && !HFC.has(id)))]; if (ids.length) loadForecast({ ids }).then((m) => { for (const [k, v] of m) if (typeof k === "number") HFC.set(k, v); if ($("#hunt-out")) draw(); }); }
      const draw = () => { $("#hunt-out").innerHTML = rows.length ? table({ columns: [
        { key: "name", label: "Item", cell: (x) => `<span class="tt-row-icon">${x.icon_url ? `<img class="item-icon" src="${esc(hubUrl(x.icon_url))}" alt="">` : ""}<b>${esc(x.name)}</b></span>`, value: (x) => x.name },
        { key: "level", label: "Lv", num: true }, { key: "value", label: S.hunt.stat.toUpperCase(), num: true, cell: (x) => fmt(x.value ?? x.stat_value) },
        { key: "stats", label: "Stats", title: "Every stat of this listing: slots left, attack, magic attack, accuracy, crit rate and damage", cell: (x) => { const L = { str: "STR", dex: "DEX", int: "INT", luk: "LUK", watk: "W.ATK", matk: "M.ATK", acc: "ACC", avoid: "AVOID", critRate: "Crit rate", critDamage: "Crit DMG", wdef: "W.DEF", mdef: "M.DEF", speed: "Speed", jump: "Jump" }, st = x.stats || {}; const s = Object.keys(L).filter((k) => Number.isFinite(st[k]) && st[k] !== 0).map((k) => `${L[k]} ${st[k]}`); if (x.slots != null) s.unshift(`Slots ${x.slots}`); if (!s.length) return "—"; const h = Math.ceil(s.length / 2); return `<small>${esc(s.slice(0, h).join(" · "))}</small>${s.length > 1 ? `<br><small>${esc(s.slice(h).join(" · "))}</small>` : ""}`; }, value: () => 0 },
        { key: "delta", label: "DMG +", num: true, title: "Average damage change if you swapped it in, counting every stat you would gain or lose", cell: (x) => (x.delta == null ? "—" : `<b class="${x.delta >= 0 ? "pos" : "neg"}">${x.delta >= 0 ? "+" : ""}${fmt(x.delta, 1)}</b>`) },
        { key: "price", label: "Price", num: true, cell: (x) => meso(x.price) },
        { key: "fc", label: "In 30 days", num: true, title: FORECAST_TITLE, cell: (x) => forecastCell(HFC.get(Number(x.item_id))), value: (x) => forecastSortValue(HFC.get(Number(x.item_id))) },
        { key: "shop", label: "Seller / shop", cell: (x) => `${x.shop ? "🏪 " + esc(x.shop) : '<span class="muted">unknown</span>'}${x.shop_title ? `<br><small class="muted">“${esc(x.shop_title)}”</small>` : ""}` },
        { key: "channel", label: "Where", cell: (x) => (x.channel != null ? "Ch " + x.channel : "—") + (x.room != null ? " · Room " + x.room : "") + (x.map_name && !/^free market\s*<\d+>$/i.test(String(x.map_name).trim()) ? "<br><small class=\"muted\">" + esc(x.map_name) + "</small>" : "") },
        { key: "listed_at", label: "Listed", cell: (x) => (x.listed_at ? `<small>${esc(ago(x.listed_at))}</small>` : "—") },
        { key: "act", label: "Gone?", title: "Mark a listing that is sold, gone or fake: it is left out for good", cell: (x, i) => `<button type="button" class="btn btn--sm btn--ghost" data-gone="${esc(x.sig)}" data-item="${x.item_id}" data-price="${x.price}" title="Gone, sold or fake: remove it for good" aria-label="Unavailable">✕</button>`, value: () => 0 },
      ], rows, sort: sorts.hunt }) : `<p class="empty">No saved listing has that stat at all. Scan this category first (Scroll Lab: “Scan the shown …”).</p>`; };
      draw(); bindSort($("#hunt-out"), sorts.hunt, draw);
      if (note) $("#hunt-out").insertAdjacentHTML("afterbegin", note);
    } catch (e) { $("#hunt-out").innerHTML = `<p class="empty">Could not read the hunt from the hub: ${esc(e.message)}</p>`; }
  };
  $("#hunt-out").addEventListener("click", async (e) => { const b = e.target.closest("[data-gone]"); if (!b) return; await hubPost("/api/listing-flags", { item_id: Number(b.dataset.item), sig: b.dataset.gone, price: Number(b.dataset.price), reason: "unavailable" }); run(); });
  $("#h-go").addEventListener("click", run);
  ["#h-cat", "#h-stat", "#h-min", "#h-lvl", "#h-win"].forEach((id) => $(id).addEventListener("change", run));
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
const renderers = { build: renderBuild, market: renderMarket };
function switchView(v) {
  document.querySelectorAll(".tab").forEach((t) => { const on = t.dataset.view === v; t.classList.toggle("is-active", on); t.setAttribute("aria-selected", String(on)); });
  document.querySelectorAll(".view").forEach((s) => s.classList.toggle("is-active", s.id === "view-" + v));
  try { history.replaceState(null, "", "#" + v); } catch { /* ignore */ }
  renderers[v]?.();
}

async function main() {
  window.__appLoading = true;
  await initShell({ appId: "sin-builder", arrange: [{ at: "#view-build", flatten: [".build-mid", "#planner"], block: ".tile-surface" }], liveInputs: true, defaultNav: "left", defaultShape: "soft", footer: { about: "Plans gear, scrolls and stars for a level 50 Assassin. Your data stays on your computer.", sources: [
    { name: "cozy.markets", url: "https://cozy.markets/", used: "Item prices and listings", ageFrom: "cozy" },
    { name: "meso.watch", url: "https://meso.watch/", used: "Typical sale prices (workbook, 26 Nov 2026)" },
    { name: "meowdb", url: "https://meowdb.com/msclassic", used: "Item stats", ageFrom: "meowdb" },
  ] } });
  status("Loading…"); loading.step("Reading your saved build", 0.45);
  // first visit in this browser: bring back what the hub kept
  if (!load()) { try { const p = await (await fetch("http://127.0.0.1:8770/api/prefs?keys=sinState")).json(); if (p.prefs?.sinState?.value) Object.assign(S, JSON.parse(p.prefs.sinState.value)); } catch { /* hub off */ } }
  // presets and characters the hub kept are never lost: any preset or character this browser does not have yet is added back
  try { const p = await (await fetch("http://127.0.0.1:8770/api/prefs?keys=sinState")).json(); const h = p.prefs?.sinState?.value ? JSON.parse(p.prefs.sinState.value) : null;
    if (h?.presets) { S.presets = { ...h.presets, ...(S.presets || {}) }; }
    if (h?.chars?.length) { const have = new Set((S.chars || []).map((c) => c.name)); S.chars = [...(S.chars || []), ...h.chars.filter((c) => !have.has(c.name))]; }
  } catch { /* hub off */ }
  try { BUFFS = (await hub("/api/buffs", { ttl: 60000 })).buffs || []; } catch { /* hub older than the buff data */ }
  await ensureSkillBuild();
  try { CATALOG = await hub("/api/looks-catalog", { ttl: 300000 }); } catch { /* no catalogue yet */ }
  try { AVAIL = await hub("/api/looks-available", { ttl: 300000 }); } catch { /* no list yet: every look is shown */ }
  try { LOOKS = await (await fetch("/data/knowledge/looks.json", { cache: "no-store" })).json(); } catch { /* optional */ }
  loading.step("Loading buffs and looks", 0.6);
  D = await loading.track(loadAll(), "Reading items and prices");
  // an earlier version of the preset gave Dark Cleave a DEX +4 it does not have (its bonus is LUK): drop that leftover
  if (S.equips.gloves?.override?.base?.dex === 4) { delete S.equips.gloves.override; save(); }
  if (!D.kb) { $("#view-build").innerHTML = tile("Cannot start", `<p class="empty">The knowledge file is missing: ${esc(D.notes.join("; "))}</p>`); return; }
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
  const equipList = async () => EQ || (EQ = await (async () => { const eq = (await hub("/api/equip", { ttl: 0 })).items || [], have = new Set(eq.map((h) => h.id));
    let stars = []; try { stars = ((await hub("/api/items?limit=20000", { ttl: 60000 })).items || []).filter((h) => h.site_sub === "Throwing Star" && !have.has(h.id)); } catch { /* hub older */ }
    return [...eq.map((h) => (h.site_sub === "Throwing Star" ? { ...h, category: "Throwing Star" } : h)), ...stars.map((h) => ({ ...h, category: "Throwing Star" }))]; })());
  const poolSum = (ids) => { const el = poolEl("#scan-pool-sum"); if (el) el.textContent = ids.length ? `${ids.length} picked: "Get new prices" reads these and their scrolls` : `nothing picked: click items below, "Get new prices" reads only those`; };
  const panel = POOL_PANEL;
  try { if (localStorage.getItem("sin-builder.scanPoolOpen") === "0") panel?.removeAttribute("open"); } catch { /* blocked */ }
  panel?.addEventListener("toggle", () => { try { localStorage.setItem("sin-builder.scanPoolOpen", panel.open ? "1" : "0"); } catch { /* blocked */ } });
  // the item's default stats in one line (cozy.markets' numbers first, else meowdb's): "7 slots · W.ATK 29 · Crit 1"
  const STAT_KEYS = [["Slots", "slots", "upgrade_slots"], ["W.ATK", "watk", "w_atk"], ["M.ATK", "matk", "m_atk"], ["STR", "str"], ["DEX", "dex"], ["INT", "int"], ["LUK", "luk"],
    ["Crit", "critRate", "crit"], ["Crit dmg", "critDamage", "cdmg"], ["ACC", "acc"], ["AVOID", "avoid"], ["Speed", "speed"], ["Jump", "jump"], ["HP", "hp"], ["MP", "mp"], ["W.DEF", "wdef", "w_def"], ["M.DEF", "mdef", "m_def"]];
  const statLine = (st = {}) => STAT_KEYS.map(([label, ...keys]) => { const v = keys.map((k) => st[k]?.value).find((x) => Number.isFinite(x) && x !== 0); return v == null ? null : `${label} ${v}`; }).filter(Boolean).join(" · ");
  const mountPool = () => equipList().then((all) => {
    const eq = all.filter(canWear);
    pool = mountItemPool(poolEl("#scan-pool"), { storeKey: "sin-builder.scanPool", onChange: (ids) => { poolSum(ids); bar?.refresh?.(); },
      items: eq.map((h) => ({ id: h.id, name: h.name, icon: h.icon_url, category: h.site_sub || h.category, job: h.job, level: h.level, stats: statLine(h.stats), scannedAt: h.last_scanned })),
      groups: [{ label: "Weapon", types: ["Claw", "Throwing Star"] }, { label: "Face, eyes and ears", types: ["Face Accessory", "Eye Accessory", "Earring"] }, { label: "Clothes and shoes", types: ["Top", "Bottom", "Overall", "Shoes"] }, { label: "Cape, gloves and hat", types: ["Cape", "Gloves", "Hat"] }],
      presets: [{ label: "My worn items", title: "Pick the items you wear in the builder", test: (h) => Object.values(S.equips || {}).some((e) => e?.item === "hub-" + h.id || itemById(D.kb, e?.item)?.name === h.name) }] });
    poolSum(scanIdsNow(all)); bar?.refresh?.();   /* the bar counted before the picker was there */
  }).catch(() => { poolEl("#scan-pool").innerHTML = '<p class="small muted">The hub is not running: the item list could not be read.</p>'; });
  mountPool(); MOUNT_POOL = mountPool;   /* drawn again when the gender or the level changes */
  document.addEventListener("change", (e) => { if (e.target.id === "level") setTimeout(() => MOUNT_POOL?.(), 0); });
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
  $("#tabs")?.addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) switchView(b.dataset.view); });
  $("#import-file").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = parseMarketExport(JSON.parse(await f.text())); imported = { name: f.name, count: j.listings?.length ?? j.rows?.length ?? 0 }; status(`Imported ${f.name}.`); switchView("market"); }
    catch (err) { status("Import failed: " + err.message); }
  });
  const start = (location.hash || "").slice(1);
  loading.step("Drawing the builder", 0.9);
  switchView(renderers[start] ? start : "build");
  addMathPanel({ render: sinMath });
  setTimeout(() => loading.done(), 80);
}
main().catch((e) => { loading.done(); console.error(e); status("Error: " + e.message); });
