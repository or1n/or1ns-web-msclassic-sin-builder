
import { loadSkillBuild, skillBuildView } from "/shared/js/skill-build.mjs";
import { fmt, meso, pct, statChips } from "./ui.mjs";
import { html, nothing } from "/shared/js/view.mjs";
import { itemIcon } from "/shared/js/item-icon.mjs";
import { getGender } from "../../../../../shared/js/gender.mjs";
import { BUFFS, D, S, SKILLS, charOf, iconUrl, starPrice } from "./state.mjs";
import { MODEL, damageTiles } from "./preset-view.mjs";

export let SKB = null;
export const buffVal = (k) => { const bf = BUFFS.find((x) => String(x.id) === String((S.buffs || {})[k])); return bf ? Number(buffEffect(bf, k)?.value) || 0 : 0; };
export const bare = (_title, body, o = {}) => html`${o.sub ? html`<p class="small muted">${o.sub}</p>` : nothing}${body}`;   // inside the "Budget and builder" tile: no tile of its own
export function statRows(b) {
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
    { kind: "blue", label: "INT", value: fmt(MODEL.stats.int), note: "total" },
    { kind: "blue", label: "LUK", value: fmt(b.luk, 1), note: "total" },
    { kind: "blue", label: "ACC", value: fmt(MODEL.stats.acc), note: `Nimble Body +${MODEL.skillFx?.acc ?? 0}${buffVal("acc") ? `, buff +${buffVal("acc")}` : ""}` },
    { kind: "blue", label: "AVOID", value: fmt(MODEL.stats.avoid), note: "stats, Nimble Body and buff" },
    { kind: "blue", label: "SPEED / JUMP", value: `+${MODEL.stats.speed} / +${MODEL.stats.jump}`, note: "Haste and buffs" },
    { kind: "pink", label: "AVG / THROW", value: fmt(b.avg, 1), note: `${fmt(b.min, 0)} – ${fmt(b.max, 0)}, crit-weighted` },
    ...damageTiles(b, c),
    { kind: "blue", label: "W.ATK", value: fmt(b.watk, 1), note: b.starWatk ? `${b.starWatk} from stars` : "" },
    { kind: "blue", label: "ATK POWER", value: fmt(b.attackPower) },
    { kind: "blue", label: "CRIT RATE", value: pct(b.critRate, 0) },
    { kind: "blue", label: "CRIT DMG", value: pct(b.critDmg, 0) },
  ];
}

export function pieceOf(it, ov = null) {
  const c = charOf();
  const tooHigh = it.level != null && it.level > c.level;
  return { id: it.id, slot: it.slot, name: it.name, level: it.level, job: it.job ?? null, gender: it.gender ?? null, always: it.slot === "pet", price: it.crafted ? it.price : (it.live?.usual ?? it.price), crafted: !!it.crafted, icon: iconUrl(it.icon_url), stats: statChips({ ...(it.base || {}), ...(ov?.base || {}) }, { slots: ov?.slots ?? it.slots }), dim: tooHigh };
}

// Can this piece be worn? Level, and the stat it needs (and every other worn piece still needs) must be met by base + the other gear.
// What it takes to wear a piece: level, STR, DEX, INT, LUK and fame, 0 when the hub says none; "?" when the hub has not read it
export function reqLine(it) {
  const r = it.req || {}, known = Object.values(r).some((v) => v != null);
  const cell = (k, l) => `${l} ${r[k] ?? (known ? 0 : "?")}`;
  return html`<p class=${"small " + (known ? "muted" : "neg")} title=${known ? "Requirements from the hub (meowdb card / cozy.markets)" : "The hub has not read this item's requirements yet: scan its card from the Wiki Data page"}>Needs: ${[cell("level", "Lv"), cell("str", "STR"), cell("dex", "DEX"), cell("int", "INT"), cell("luk", "LUK"), cell("fame", "Fame")].join(" · ")}</p>`;
}
export function starPiece(s) {
  return { id: s.id, slot: "stars", name: s.name + " stars", level: null, job: "Any", always: true, pin: true, rank: s.watk ?? 0, price: starPrice(s), icon: iconUrl(s.icon_url), stats: [s.watk != null ? { label: "W.ATK", value: "+" + s.watk, tone: "good" } : { label: "W.ATK", value: "?" }, ...(s.per_set ? [{ label: "per set", value: String(s.per_set) }] : []), ...(s.per_set && starPrice(s) ? [{ label: "meso per star", value: meso(Math.round(starPrice(s) / s.per_set)) }] : []), ...(starPrice(s) ? [{ label: "per set price", value: meso(starPrice(s)) }] : [])] };
}

// ---------- buffs: one dropdown per effect; buffs that share a slot cannot be used together ----------
const BUFF_GROUPS = [["ap", "Attack"], ["critRate", "Crit rate"], ["critDmg", "Crit damage"], ["acc", "Accuracy"], ["avoid", "Avoid"], ["speed", "Speed"], ["jump", "Jump"], ["wdef", "Defense"]];   // magic attack is in the data, not here: a Sin does not use it
const buffEffect = (bf, stat) => bf.effects.find((e) => e.stat === stat);
const SKILL_DEFAULT = { nimbleBody: 0, keenEyes: 0, luckySeven: 0, clawMastery: 20, criticalThrow: 30, haste: 0 };
const idOfName = (name) => Object.entries(SKILLS).find(([, k]) => k.name === name)?.[0];
// levels by name; an old save (levels by id) is read once into names
export function skillNames() {
  const c = (S.character = S.character || {});
  if (!c.skillNames) { if (!Object.keys(SKILLS).length) return {};   // the table did not load: keep nothing, the saved levels stay
    const old = { ...SKILL_DEFAULT, ...(c.skills || {}) }; c.skillNames = Object.fromEntries(Object.entries(old).filter(([id, v]) => SKILLS[id] && v).map(([id, v]) => [SKILLS[id].name, v])); }
  return c.skillNames;
}
export const skillLevels = () => { const n = skillNames(), out = { ...SKILL_DEFAULT }; for (const id of Object.keys(SKILLS)) out[id] = Number(n[SKILLS[id].name]) || 0; return out; };
export function applyBuffs() {
  const c = (S.character = S.character || {}), sel = S.buffs || {};
  const val = (stat) => { const bf = BUFFS.find((x) => String(x.id) === String(sel[stat])); return bf ? buffEffect(bf, stat)?.value ?? 0 : null; };
  c.apBuff = val("ap") ?? 0;
  c.buffCritRate = (val("critRate") ?? 0) / 100; c.buffCritDmg = (val("critDmg") ?? 0) / 100;
  // skills: Claw Mastery gives the attack power and the mastery, Critical Throw the crit; the rest is shown with the stats
  c.apPerLevel = 5;   // the skills' own effects are worked out on the hub (POST /api/sin/state, skillLevels)
}
// What a skill does to this build (the six the damage maths knows); the shared table shows it under the skill's name.
function skillEffectText(s, v) {
  const id = idOfName(s.name); if (!id) return "";
  return SKILLS[id].text[Math.max(0, Math.min(SKILLS[id].max, Number(v) || 0))] || "";
}
// the build for the character's job and level; a new level means new SP, so it is fetched again (cached by the shared module)
export async function ensureSkillBuild() {
  const job = charOf().job || "Assassin", lvl = charOf().level;
  if (SKB && SKB.job === job && SKB.level === Number(lvl)) return false;
  try { SKB = await loadSkillBuild(job, lvl); return true; } catch { return false; }
}
export function skillsBoxView() {
  if (!SKB) return html`<p class="small muted">Skills load from the hub…</p>`;
  return skillBuildView(SKB, skillNames(), { effect: skillEffectText });
}
export function buffCols() {
  const sel = S.buffs || {};
  const chosen = BUFF_GROUPS.map(([k]) => BUFFS.find((x) => String(x.id) === String(sel[k]))).filter(Boolean);
  const clash = []; for (const a of chosen) for (const b of chosen) if (a.id < b.id && (a.conflicts_with || []).some((n) => n.toLowerCase() === b.name.toLowerCase())) clash.push(`${a.name} and ${b.name}`);
  const groups = BUFF_GROUPS.map(([k, label]) => { const opts = BUFFS.filter((x) => buffEffect(x, k)); if (!opts.length) return null; return html`<div class="field"><span class="field__label">${label}</span><div class="icon-toggles">${opts.map((x) => html`<button type="button" class="icon-toggle" data-buff=${k} data-id=${x.id} aria-pressed=${String(String(sel[k]) === String(x.id))} title=${`${x.name}: ${k === "wdef" ? "DEF" : label} +${buffEffect(x, k).value}${k === "critRate" || k === "critDmg" ? "%" : ""}${x.duration_min ? `, ${x.duration_min} min` : ""}`}>${x.icon_url ? itemIcon(x, { size: 28, alt: x.name }) : x.name.slice(0, 2)}</button>`)}</div></div>`; }).filter(Boolean);
  const half = Math.ceil(groups.length / 2);
  return { a: groups.slice(0, half), b: groups.slice(half), clash: clash.length ? `Cannot be used together: ${clash.join("; ")}.` : "" };
}
/** Gear you already own is not paid for again; selling it when you replace it adds its price to the budget. */
