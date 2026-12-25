// Sin Builder page: state, helpers and start (split from main.mjs).
import { initShell } from "../../../../../shared/js/shell.mjs";
import { addMathPanel, mathPanelView } from "/shared/js/math-logic.mjs";
import { mountSourceBar } from "../../../../../shared/js/source-bar.mjs";
import { lazySection } from "../../../../../shared/js/lazy-section.mjs";
import { pagePrefetch } from "../../../../../shared/js/prefetch-queue.mjs";
import { mountItemPool } from "../../../../../shared/js/item-pool.mjs";
import { hub, hubAll, GAME_SOURCE } from "../../../../../shared/js/hub.mjs";
import { FAMILY, TIERS as CAT_TIERS, norm } from "../../../../../shared/js/scrolls-catalog.mjs";
import { kbChanged, loadSkills, latency } from "./sin-api.mjs";
import { makeSeq } from "./logic.mjs";
import { renderBuild } from "./build-view.mjs";
import { html, fresh } from "/shared/js/view.mjs";
import { errorBanner } from "/shared/js/data-states.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { appPrefs } from "/shared/js/app-prefs.mjs";
import { loadAll, itemById } from "./data.mjs";
import { loading } from "../../../../../shared/js/loading.mjs";
import { startLoad } from "../../../../../shared/js/loader.mjs";
import { genderOk, genderOf } from "../../../../../shared/js/gender.mjs";
import { ensureSkillBuild } from "./stat-view.mjs";
import { POOL_PANEL, poolEl, syncPreset } from "./preset-view.mjs";
import { renderers, resetHunt, switchView } from "./market-view.mjs";

/** @param {string} s @param {ParentNode} [r] @returns {any} */
export const $ = (s, r = document) => r.querySelector(s);
const KEY = "sin-builder.state.v3";
export const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const prefs = appPrefs({ app: "sin-builder", onStatus: (_s, t) => { try { status(t); } catch { /* page not ready */ } }, readLocal: load, writeLocal: (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked */ } } });
addEventListener("pagehide", () => { prefs.flush(); });
export const PLAN = { sig: "", nodes: null, io: null };
// Everything is kept in this browser AND in the local hub (so it survives clearing the browser and follows you between browsers).
export const save = () => {
  try { syncPreset(); } catch { /* presets are optional */ }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ }
  prefs.save(S);   // hub copy per profile, 700 ms after the last change
};

export const S = Object.assign({ character: {}, equips: {}, stars: { id: "wolbi", sets: 5 }, starsCustom: {}, budget: 10000000, selected: "claw", planBudget: 10 }, load() || {});
export let MOUNT_POOL = null, BUFFS = [], HFC = new Map();   // HFC: look-alike forecast per item id for the bargain hunt   // SKB: the character's skill build from the hub (/api/skill-build), shared with the Maple Watch       // potions, food and blessings with effect, duration, conflicts, shops and drops (hub /api/buffs, from meowdb + cozy.markets)
export let CATALOG = null;     // faces and hairs of the appearance catalogue (msclassicfashion.com, via the hub)
export let LOOKS = null;      // every skin, hair and face id the msclassicfashion.com index can draw (data/knowledge/looks.json)
export let D = null;          // everything loaded (knowledge, workbook, hub)
/** @type {any} */ (window).__sin = { S, get D() { return D; }, latency };
export const sorts = { items: { key: "slot", dir: 1 }, plan: { key: "A", dir: 1 }, hunt: { key: "price", dir: 1 } };

export const status = (t) => { $("#status").textContent = t; };

// ---------- Build ----------
export const CHAR0 = { level: 47, baseStr: 4, baseDex: 28, baseLuk: 219, baseInt: 4, apPerLevel: 5, startPoints: 25, manual: true, mastery: 20, warriorPot: true, cider: false, critSkill: true, mobLevel: 0, mobDef: 0, mobHp: 0 };
export const charOf = () => ({ ...CHAR0, ...S.character });
export const SLOT_ORDER_UI = ["hat", "earring", "overall", "top", "bottom", "cape", "gloves", "shoes", "claw", "stars", "pet"];
export const UI_LABEL = { hat: "Hat", earring: "Earring", overall: "Overall", top: "Top", bottom: "Bottom", cape: "Cape", gloves: "Gloves", shoes: "Shoes", claw: "Weapon (claw)", stars: "Stars", pet: "Pet equip" };
const HUB = "";
export const iconUrl = (u) => (u ? (u.startsWith("http") ? u : HUB + u) : null);

export function applyStarsCustom() {
  D.kb.stars = D.starsBase.map((s) => ({ ...s }));   // market data only: no hand-edited stars
}
export const starPrice = (s) => s.live_price ?? s.price_per_set;

export let SKILLS = {};   // the skill table from the hub (/api/sin/skills): names, maximum levels and what each level does, as text
const reloads = makeSeq();
/** After a scan: items, prices, scroll prices and variants are read again (nothing older is kept), then the build is drawn again. */
async function reloadData() {
  const run = reloads.next();
  status("Reading the new prices…");
  const next = await loadAll(() => {}, { ttl: 0 });
  if (!reloads.isCurrent(run)) return;
  if (!next.kb || !next.hub.online) { status("Could not read the new prices: the hub did not answer. Reload the page to try again."); return; }
  next.starsBase = JSON.parse(JSON.stringify(next.kb.stars));
  D = next;
  const redraw = () => { kbChanged(D.kb); HFC.clear(); resetHunt(); PLAN.sig = ""; PLAN.nodes = null; renderBuild(); };
  redraw();
  if (D.loadVariants) { await D.loadVariants((n, total) => status(`Reading listings of pre-scrolled items: ${n} of ${total}`)); if (!reloads.isCurrent(run)) return; redraw(); }
  status("New prices are in.");
}
export async function main() {
  performance.mark("sin:main");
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
  const track = (what, p) => { total++; return p.then((v) => { performance.mark("sin:got " + what); load0.step("Read " + what + " (" + (++got) + " of " + total + " requests)", got, total); return v; }); };
  load0.step("Asking the hub (0 of " + total + " requests)", 0, total);
  // one read of the hub's saved build serves both uses: first visit in this browser, and presets/characters this browser lacks
  let rec = { source: "offline" };
  try { rec = await track("saved build", prefs.reconcile()); } catch { /* hub off */ }
  performance.mark("sin:saved");
  const hubState = rec.source === "hub" ? rec.doc : null;   // the hub's copy was newer than this browser's: it is already in localStorage
  if (hubState) Object.assign(S, hubState);
  // presets and characters the hub kept are never lost: any preset or character this browser does not have yet is added back
  { const h = hubState;
    if (h?.presets) { S.presets = { ...h.presets, ...(S.presets || {}) }; }
    if (h?.chars?.length) { const have = new Set((S.chars || []).map((c) => c.name)); S.chars = [...(S.chars || []), ...h.chars.filter((c) => !have.has(c.name))]; }
  }
  loading.step("Loading buffs and looks", 0.6);
  // everything the first screen needs runs side by side
  const [, buffs, , catalog, looks, loaded] = await Promise.all([
    track("skill table", loadSkills().then((t) => { SKILLS = t; }, () => null)),
    track("buffs", hub("/api/buffs", { ttl: 60000 }).catch(() => null)),
    track("skill build", ensureSkillBuild()),
    track("looks catalogue", hub("/api/looks-catalog", { ttl: 300000 }).catch(() => null)),
    track("looks list", fetch("/data/knowledge/looks.json").then((r) => r.json()).catch(() => null)),
    track("items and prices", loadAll().then((v) => ({ ok: v }), (e) => ({ err: e }))),
  ]);
  performance.mark("sin:data");
  if (buffs) BUFFS = buffs.buffs || [];
  if (catalog) CATALOG = catalog;
  if (looks) LOOKS = looks;
  if (loaded.err) { load0.fail(loaded.err); throw loaded.err; }
  D = loaded.ok;

  if (!D.kb) { load0.done(); status("Could not start: the knowledge file is missing"); fresh(tileView("Cannot start", errorBanner({ message: "The knowledge file is missing", error: { message: D.notes.join("; ") }, onRetry: () => location.reload() })), $("#view-build")); return; }
  D.starsBase = JSON.parse(JSON.stringify(D.kb.stars));
  kbChanged(D.kb);
  status(D.hub.online ? "Hub connected." : "The hub is off: prices and damage need it. Start the hub, then reload.");
  // "Items to scan" (under the builder, open unless you close it): only what this character can wear now (Thief or all-class, up to
  // its level, its gender or either, and on the market). "Get new prices" reads exactly the picked items, with their scrolls.
  const forSin = (h) => (!h.job || /thief|any|beginner|all/i.test(h.job)) && genderOk(genderOf(h.game_id));   /* Thief or all-class, your gender or either */
  const forThief = (h) => (h.level ?? 0) <= (charOf().level || 200) && forSin(h);
  const available = (h) => h.usual != null || h.lowest != null || h.listings > 0;   /* never seen on the market: not available */
  const OTHER_WEAPON = /^(Dagger|One-Handed .*|Two-Handed .*|Polearm|Spear|Wand|Staff|Bow|Crossbow|Knuckle|Gun|Cash Weapon)$/;   /* a Sin fights with a claw: no other weapon */
  const canWear = (h) => !/^(Equip|Monster Drop|Quest Item|Gem)$/.test(h.site_sub || "") && !OTHER_WEAPON.test(h.site_sub || h.category || "") && forThief(h) && available(h);
  let pool = null, EQ = null;   /* the equip list, read once for the picker and the bar */
  // the equip list plus every throwing star: stars are Use items on the site, so the equip list alone misses most of them
  let EQP = null;   /* one read at a time, shared by the picker, the bar and the scan */
  const equipList = (p) => EQ ? Promise.resolve(EQ) : (EQP || (EQP = (async () => { p?.(0.1, "Reading the equipment list from the hub"); const eq = (await hubAll("/api/equip", { ttl: 0 })).items || [], have = new Set(eq.map((h) => h.id)); p?.(0.65, "Reading the throwing stars");
    let stars = []; try { stars = ((await hubAll("/api/items?site_sub=Throwing%20Star&limit=500", { ttl: 60000 })).items || []).filter((h) => h.site_sub === "Throwing Star" && !have.has(h.id)); } catch { /* hub older */ }
    return (EQ = [...eq.map((h) => (h.site_sub === "Throwing Star" ? { ...h, category: "Throwing Star" } : h)), ...stars.map((h) => ({ ...h, category: "Throwing Star" }))]); })().finally(() => { EQP = null; })));
  const poolSum = (ids) => { const el = poolEl("#scan-pool-sum"); if (el) el.textContent = ids.length ? `${ids.length} picked: "Get new prices" reads these and their scrolls` : `nothing picked: click items below, "Get new prices" reads only those`; };
  // the item's default stats in one line (cozy.markets' numbers first, else meowdb's): "7 slots · W.ATK 29 · Crit 1"
  const STAT_KEYS = [["Slots", "slots", "upgrade_slots"], ["W.ATK", "watk", "w_atk"], ["M.ATK", "matk", "m_atk"], ["STR", "str"], ["DEX", "dex"], ["INT", "int"], ["LUK", "luk"],
    ["Crit", "critRate", "crit"], ["Crit dmg", "critDamage", "cdmg"], ["ACC", "acc"], ["AVOID", "avoid"], ["Speed", "speed"], ["Jump", "jump"], ["HP", "hp"], ["MP", "mp"], ["W.DEF", "wdef", "w_def"], ["M.DEF", "mdef", "m_def"]];
  const statLine = (st = {}) => STAT_KEYS.map(([label, ...keys]) => { const v = keys.map((k) => st[k]?.value).find((x) => Number.isFinite(x) && x !== 0); return v == null ? null : `${label} ${v}`; }).filter(Boolean).join(" · ");
  // the numbers behind statLine, under one name per stat (the hub may call W.ATK watk or w_atk), for the picker's stat filter (D1)
  const statValues = (st = {}) => { const o = {}; for (const [, key, ...alts] of STAT_KEYS) { const v = [key, ...alts].map((k) => st[k]?.value).find((x) => Number.isFinite(x)); if (v != null) o[key] = v; } return o; };
  // "Items to scan" loads in idle time after the first paint (lazy section, shared/js/lazy-section.mjs) and draws when the section is open; prices are read live, never cached
  const poolLazy = lazySection({ section: POOL_PANEL, status: poolEl("#scan-pool-status"), host: poolEl("#scan-pool"), id: "scan-pool", prefetch: "idle", queue: pagePrefetch(),
    load: async ({ progress }) => { const all = await equipList(progress); progress(0.9, "Sorting the items you can wear"); const eq = all.filter(canWear); poolSum(scanIdsNow(all)); bar?.refresh?.(); return eq; },
    render: (eq, host) => {
      pool = mountItemPool(host, { storeKey: "sin-builder.scanPool", onChange: (ids) => { poolSum(ids); bar?.refresh?.(); },
        items: eq.map((h) => ({ id: h.id, name: h.name, icon: h.icon_url, category: h.site_sub || h.category, job: h.job, level: h.level, stats: statLine(h.stats), statValues: statValues(h.stats), price: h.usual ?? h.lowest ?? null, scannedAt: h.last_scanned })),
        groups: [{ label: "Weapon", types: ["Claw", "Throwing Star"] }, { label: "Face, eyes and ears", types: ["Face Accessory", "Eye Accessory", "Earring"] }, { label: "Clothes and shoes", types: ["Top", "Bottom", "Overall", "Shoes"] }, { label: "Cape, gloves and hat", types: ["Cape", "Gloves", "Hat"] }],
        presets: [{ label: "My worn items", title: "Pick the items you wear in the builder", test: (h) => Object.values(S.equips || {}).some((e) => e?.item === "hub-" + h.id || itemById(D.kb, e?.item)?.name === h.name) }] });
      poolSum(scanIdsNow(EQ || [])); bar?.refresh?.();
    } });
  MOUNT_POOL = () => { pool = null; if (EQ) poolSum(scanIdsNow(EQ)); poolLazy.refresh(); };   /* again when the gender or the level changes */
  document.addEventListener("change", (e) => { if (/** @type {any} */ (e.target).id === "level") setTimeout(() => MOUNT_POOL?.(), 0); });
  // only the picked items the character can wear now (a pick from a higher level or the other gender waits until it fits)
  const scanIdsNow = (all) => { const ok = new Set(all.filter(canWear).map((h) => h.id)); return (pool ? pool.ids() : savedPicks()).filter((id) => ok.has(id)); };
  const savedPicks = () => { try { return (JSON.parse(localStorage.getItem("sin-builder.scanPool")) || []).map(Number); } catch { return []; } };   /* the picks, also while the picker is not open yet */
  const scanIds = async () => scanIdsNow(await equipList());
  // and with them, every scroll that adds Sin damage to those slots (W.ATK, LUK, DEX, crit rate, crit damage, accuracy; speed and jump on shoes), all tiers
  const SCROLL_STATS = ["watk", "luk", "dex", "critRate", "critDmg", "speed", "jump", "acc"];
  const scrollIdsFor = async (itemIds) => {
    const set = new Set(itemIds), slots = new Set((await equipList()).filter((h) => set.has(h.id)).map((h) => String(h.site_sub || h.category || "").toLowerCase()));
    const sc = (await hub("/api/items?category=Scrolls&limit=500&fields=id,name,usual", { ttl: 60000 })).items || [], byName = new Map(sc.map((h) => [norm(h.name), h.id])), out = Object.assign([], { names: [] });
    for (const slot of slots) for (const [stat, fam] of Object.entries(FAMILY[slot] || {})) if (SCROLL_STATS.includes(stat)) for (const t of CAT_TIERS) { const nm = `${fam} Scroll: ${t.label}`, id = byName.get(norm(nm)); if (id) out.push(id); else out.names.push(nm); }
    return out;
  };
  const bar = mountSourceBar($("#source-bar"), { label: "Prices", source: { name: "cozy.markets", url: "https://cozy.markets/items?cat=Equip" },
    job: async () => { const ids = await scanIds(); if (!ids.length) { if (POOL_PANEL.classList.contains("is-collapsed")) /** @type {HTMLElement|null} */ (POOL_PANEL.querySelector(".tile__toggle"))?.click(); POOL_PANEL.scrollIntoView({ behavior: "smooth" }); throw new Error("Nothing picked: click the items to scan in \"Items to scan\" first."); } const sc = await scrollIdsFor(ids); return { kind: "items-scan", params: { ids: [...new Set([...ids, ...sc])], names: [...new Set(sc.names)], url: "https://cozy.markets/items?cat=Equip" } }; },   /* names: scrolls the hub does not know yet; the extension finds them with the site search */
    // the count and time: the items "Get new prices" will read (the picked ones, else the default set), their newest scan
    load: async () => { const ids = new Set(await scanIds()), eq = (await equipList()).filter((h) => ids.has(h.id));
      return { capturedAt: eq.map((h) => h.last_scanned).filter(Boolean).sort().pop() || null, count: eq.length }; }, getLabel: "Get new prices",
    onUpdated: async () => { EQ = null; bar.refresh(); try { await reloadData(); MOUNT_POOL?.(); } catch (e) { status("Could not read the new prices: " + e.message); } } });
  $("#tabs")?.addEventListener("click", (e) => { const b = /** @type {any} */ (e.target).closest(".tab"); if (b) switchView(b.dataset.view); });
  const start = (location.hash || "").slice(1);
  loading.step("Drawing the builder", 0.9);
  performance.mark("sin:draw0");
  switchView(renderers[start] ? start : "build");
  performance.mark("sin:drawn");
  // the pre-scrolled variants (one listings read per item) load in idle time after the first paint, with their percentage on the status line; the views are drawn again when they arrive
  if (D.loadVariants) pagePrefetch().add("variants", async () => {
    const t0 = performance.now(); let last = 0;
    await D.loadVariants((n, total) => { const f = total ? n / total : 1, left = f > 0.03 ? Math.round(((performance.now() - t0) * (1 - f)) / f / 1000) : null; if (n === total || performance.now() - last > 300) { last = performance.now(); status(`Reading listings of pre-scrolled items: ${Math.round(f * 100)}%${left != null && n < total ? ", about " + left + " s left" : ""}`); } });
    kbChanged(D.kb); status(D.hub.online ? "Hub connected." : "The hub is off: prices and damage need it. Start the hub, then reload."); performance.mark("sin:variants");
    const v = (location.hash || "").slice(1); switchView(renderers[v] ? v : "build");
  }).catch(() => { /* cancelled or the hub went away: the build works without the variants */ });
  addMathPanel({ render: () => mathPanelView("sin") });
  setTimeout(() => loading.done(), 80);
  load0.done(); performance.mark("sin:ready");   // measured: startup time, see shared/LAYOUT.md Loading and caching
}
