// Loads everything the Sin Builder shows: the knowledge file, the workbook, the hub's items, prices and scans.
// Each loader fails softly: a missing hub or workbook leaves that part empty and says why, the rest still works.
import { loadCraft, applyCraft } from "./craft.mjs";
import { getCitizen, loadNpcPrices } from "../../../../../shared/js/citizen.mjs";
import { buildScrollCatalog, addVariants } from "./catalog.mjs";
import { hubOnline, hubOverview, hubEquip, hubSources, hub, hubAll, hubGameItems, hubUrl } from "../../../../../shared/js/hub.mjs";
import { statChips } from "./ui.mjs";
import { scrollMarket } from "../../../../../shared/js/scroll-market.mjs";
import { genderOf } from "../../../../../shared/js/gender.mjs";

const getJson = async (path) => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Hub category per slot (what the extension saves equips under).
// Stars that are not released yet are left out; the game id (2070xxx) gives the icon
const UNRELEASED_STARS = new Set(["ilbi", "hwabi"]);
const STAR_GAME_ID = { subi: 2070000, wolbi: 2070001, mokbi: 2070002, kumbi: 2070003, tobi: 2070004, steely: 2070005, snowball: 2070008, "wooden-top": 2070009, icicle: 2070010 };
export const starIcon = (id) => (STAR_GAME_ID[id] ? `https://maplestory.io/api/GMS/83/item/${STAR_GAME_ID[id]}/icon` : null);
export const PET_EQUIPS = ["Red Ribbon", "Yellow Hat", "Red Hat", "Black Hat", "Pink Laced Cap", "Sky Blue Laced Cap", "Blue Top Hat", "Red Top Hat"];
const SLOT_OF_GID = { 100: "hat", 101: "hat", 103: "earring", 104: "top", 105: "overall", 106: "bottom", 107: "shoes", 108: "gloves", 110: "cape", 147: "claw" };
export const SLOT_CATEGORY = { claw: "Claw", gloves: "Gloves", cape: "Cape", earring: "Earring", top: "Top", bottom: "Bottom", hat: "Hat", overall: "Overall", shoes: "Shoes", pet: "Pet" };

// The site's stat names → the builder's.
const SITE_STAT = { watk: "watk", luk: "luk", dex: "dex", str: "str", int: "int", wdef: "wdef", mdef: "mdef", acc: "acc", avoid: "avoid", speed: "speed", jump: "jump" };

const reqOf = (h) => { const g = (k) => h.stats?.[k]?.value ?? null; return { level: h.level ?? g("req_level"), str: g("req_str") ?? g("reqStr"), dex: g("req_dex") ?? g("reqDex"), int: g("req_int") ?? g("reqInt"), luk: g("req_luk") ?? g("reqLuk"), fame: g("req_fame") ?? g("reqFame") ?? g("req_pop") }; };
/** An item from the hub (site data) as a builder item. */
function fromHub(slot, h) {
  const base = {};
  for (const [k, v] of Object.entries(h.stats || {})) {
    if (SITE_STAT[k] && Number.isFinite(v.value)) base[SITE_STAT[k]] = v.value;
    if (k === "critDamage" && Number.isFinite(v.value)) base.critDmg = v.value / 100;
    if (k === "critRate" && Number.isFinite(v.value)) base.critRate = v.value / 100;
  }
  return { id: `hub-${h.id}`, slot, name: h.name, hubId: h.id, base, slots: h.stats?.slots?.value ?? null, price: h.usual ?? null, source: "cozy.markets item data (hub)", req: reqOf(h), job: h.job ?? null, game_id: h.game_id ?? null, status: "site data", asof: h.last_scanned, level: h.level ?? h.stats?.req_level?.value ?? null, icon_url: h.icon_url, note: h.stats?.npc_price?.value ? `NPC price ${h.stats.npc_price.value.toLocaleString("en-US")}` : "" };
}

export async function loadAll(log = () => {}) {
  const out = { kb: null, wb: null, findings: null, hub: { online: false, overview: null, sources: [], clawTiers: [], error: null }, notes: [] };
  try { out.kb = await getJson("/data/knowledge/sin.json"); } catch (e) { out.notes.push(`knowledge file missing (${e.message})`); }
  // a pre-scrolled or "clean W.ATK n" row is the same item as a market listing (same id and numbers, only scrolled), never an item of its own
  if (out.kb?.items) out.kb.items = out.kb.items.filter((i) => !/[(](pre-scrolled|clean)[)]/i.test(i.name));
  try { out.wb = await getJson("/data/workbook/assassin-workbook.json"); } catch (e) { out.notes.push(`workbook data missing (${e.message})`); }
  try { out.findings = await getJson("/data/workbook/assassin-findings.json"); } catch { /* optional */ }
  out.hub.online = await hubOnline();
  if (!out.hub.online || !out.kb) return out;
  // ask everything that does not depend on an earlier answer at once; the reads below then find their answers waiting (the hub client shares one request per path)
  performance.mark("sin:hub-online");
  void [hubOverview(), hubSources(), hubAll("/api/items?limit=20000&fields=name,site_sub", { ttl: 60000 }), hubAll("/api/equip", { ttl: 60000 }), hubGameItems({ kind: "Eqp" }),
    hub(`/api/items/lookup?names=${encodeURIComponent(PET_EQUIPS.join("|"))}`), hub("/api/items?category=Scrolls&limit=500&fields=id,name,usual", { ttl: 60000 })].map((p) => p.catch(() => null));
  try { out.hub.overview = await hubOverview(); } catch (e) { out.hub.error = e.message; }
  try { out.hub.sources = await hubSources(); } catch { /* optional */ }
  // live items per slot: attach prices and icons to the workbook's items, add the site's other items as choices.
  // The site's own sub-category decides the slot (the hub may have saved Dark Pilfer under "Equip" and Dark Cleave under "Claw").
  const subOf = new Map();
  let ALL = [];
  try { ALL = (await hubAll("/api/items?limit=20000&fields=name,site_sub", { ttl: 60000 })).items; for (const h of ALL) if (h.site_sub) subOf.set(h.id, h.site_sub); } catch { /* optional */ }
  const SLOT_OF_SUB = Object.fromEntries(Object.entries(SLOT_CATEGORY).map(([slot, cat]) => [cat.toLowerCase(), slot]));
  const bySlot = {};
  try {
    for (const h of (await hubAll("/api/equip", { ttl: 60000 })).items) {
      const sub = String(h.site_sub || subOf.get(h.id) || h.category || "").toLowerCase();
      // the game id is the surest sign of what a piece is (a female "Blue Moon" top had been filed as an earring)
      const slot = SLOT_OF_GID[String(h.game_id || "").slice(0, 3)] || SLOT_OF_SUB[sub];
      // the sub-category wins over an old category: a Reef Claw is a Dagger (sub Dagger), never a claw
      if (slot === "claw" && sub && sub !== "claw") continue;
      if (slot) (bySlot[slot] ||= []).push(h);
    }
  } catch { /* hub list missing */ }
  const kbNames = new Set(out.kb.items.map((i) => norm(i.name)));
  for (const [slot, list] of Object.entries(bySlot)) {
    const hubNames = new Set(list.map((h) => norm(h.name)));
    list.sort((p, q) => (kbNames.has(norm(q.name)) ? 1 : 0) - (kbNames.has(norm(p.name)) ? 1 : 0));   // an exact name wins over a loose match ("Emerald Dome" is not "Emerald Earrings")
    for (const h of list) {
      // an exact name is the piece itself; a loose match ("Sonata") never takes an item that has its own exact hub item (Green Sonata took Brown Sonata's LUK)
      const exact = out.kb.items.filter((i) => i.slot === slot && !i.variantOf && norm(i.name) === norm(h.name));
      const hit = exact.length ? exact : out.kb.items.filter((i) => i.slot === slot && !i.variantOf && !hubNames.has(norm(i.name)) && ((i.match && norm(h.name).includes(norm(i.match))) || (!i.match && norm(i.name).startsWith(norm(h.name)))));
      const g = genderOf(h.game_id);
      if (hit.length) {
        for (let it of hit) {
          // one name can exist twice (a male and a female top): each gets its own piece, never one overwriting the other
          if (it.hubId != null && it.hubId !== h.id && it.gender !== g) { const copy = { ...it, id: it.id + "-" + (g || "u"), live: null, icon_url: null }; out.kb.items.push(copy); it = copy; }
          else if (it.hubId != null && it.hubId !== h.id) continue;
          it.hubId = h.id; it.gender = g; it.job = it.job ?? h.job ?? null; it.req = reqOf(h); it.game_id = it.game_id ?? h.game_id ?? null; it.live = it.live && it.live.usual != null && h.usual == null ? it.live : { usual: h.usual, lowest: h.lowest, asof: h.last_scanned, hubId: h.id, icon_url: h.icon_url, level: h.level }; if (h.icon_url) it.icon_url = h.icon_url; if (h.level != null) it.level = h.level;
        }
      } else if (Object.keys(h.stats || {}).length || (h.job != null || h.level != null)) {
        const it = fromHub(slot, h); it.gender = g; out.kb.items.push(it);
      }
    }
  }
  // cash-shop pet equips: 3,200 NXC each, 5 slots, tradable once when bought with NX, so they have a market value on cozy.markets
  try {
    const found = (await hub(`/api/items/lookup?names=${encodeURIComponent(PET_EQUIPS.join("|"))}`)).items || [];
    for (const name of PET_EQUIPS) {
      const h = found.find((x) => norm(x.name) === norm(name));
      out.kb.items.push({ id: "pet-" + norm(name).replace(/ /g, "-"), slot: "pet", name, base: {}, slots: 5, price: h?.usual ?? null, hubId: h?.id ?? null, icon_url: h?.icon_url ?? (h?.game_id ? `https://meso.watch/data/icons/cash-${String(h.game_id).padStart(8, "0")}.png` : null), game_id: h?.game_id ?? null, level: null, job: null, req: {}, status: h?.usual != null ? "site data" : "unverified", source: h?.usual != null ? "cozy.markets (hub)" : "cash shop", asof: h?.last_scanned ?? null, note: "Cash shop 3,200 NXC · 5 slots · tradable once if bought with NX", live: h ? { usual: h.usual, hubId: h.id, icon_url: h.icon_url } : null });
    }
  } catch { /* optional */ }
  // throwing stars: the workbook's sets plus every star the hub knows (price per set = the usual price, W.ATK only where known)
  try {
    // every throwing star or knife the hub knows (all the stars in the game), not a fixed few
    const names = [...new Set(["Subi", "Wolbi", "Mokbi", "Kumbi", "Tobi", "Steely", "Ilbi"].map((n) => (n === "Steely" ? "Steely Throwing Knives" : n + " Throwing Stars")).concat(["Icicle"], ALL.filter((h) => /throwing (stars|knives)$/i.test(h.name)).map((h) => h.name)))];
    const found = (await hub(`/api/items/lookup?names=${encodeURIComponent(names.join("|"))}`)).items;
    const slug = (n) => n.toLowerCase().replace(/ throwing (stars|knives)/, "").replace(/[^a-z0-9]+/g, "-");
    for (const h of found) {
      const id = slug(h.name);
      const k = out.kb.stars.find((x) => x.id === id);
      if (k) { k.hubId = h.id; k.icon_url = h.icon_url; if (h.usual != null) { k.live_price = h.usual; } k.game_id = h.game_id ?? null; }
      else out.kb.stars.push({ id, name: slug(h.name).replace(/^./, (c) => c.toUpperCase()), watk: null, per_set: null, price_per_set: h.usual ?? null, source: "cozy.markets (hub)", status: "site data", hubId: h.id, icon_url: h.icon_url, note: "W.ATK and stars per set not read yet: enter them in the Stars slot." });
    }
  } catch { /* optional */ }
  for (const it of out.kb.items) { it.name = it.name.replace(/ +Lv[0-9]+/, ""); if (it.slot === "earring" && it.slots > 5) it.slots = 5; }   // the level is a separate parameter; earrings have 5 upgrade slots
  out.kb.stars = out.kb.stars.filter((x) => !UNRELEASED_STARS.has(x.id));
  for (const x of out.kb.stars) { const u = starIcon(x.id); if (u) x.icon_url = u; }
  performance.mark("sin:stars");
  // stack sizes and attack from henesys.gg item pages
  try {
    const f = await getJson("/data/knowledge/stars.json");
    for (const x of f.stars) { const k = out.kb.stars.find((s) => s.id === x.id); if (!k) continue; if (x.watk != null && k.watk == null) { k.watk = x.watk; k.watk_source = "henesys.gg"; } if (x.per_set != null && !k.per_set) { k.per_set = x.per_set; k.per_set_source = "henesys.gg"; } }
  } catch { /* optional */ }
  // the item-stat chunks do not depend on the scroll reads below: ask for them now, read the answers where they are used (side by side with the scroll reads)
  const statChunks = []; { const its = out.kb.items.filter((i) => i.slot !== "pet" && i.name); for (let i = 0; i < its.length; i += 40) statChunks.push(its.slice(i, i + 40)); }
  const statsP = Promise.all(statChunks.map((chunk) => hub(`/api/item-stats?names=${encodeURIComponent(chunk.map((x) => x.hubName || x.name).join("|"))}`, { ttl: 60000 }))); statsP.catch(() => null);
  // every scroll worth using (henesys.gg numbers, cozy.markets prices) and pre-scrolled variants of the items
  try {
    const facts = await getJson("/data/knowledge/scrolls.json").catch(() => null);
    const hubScrolls = (await hub("/api/items?category=Scrolls&limit=500&fields=id,name,usual", { ttl: 60000 })).items;
    performance.mark("sin:sc-list");
    // the market read and the NPC read are independent: side by side
    const [marketR, npcR] = await Promise.allSettled([scrollMarket(hubScrolls), loadNpcPrices(getCitizen())]);
    const market = marketR.status === "fulfilled" ? marketR.value : null;   /* usual prices then */
    performance.mark("sin:sc-market");
    const npc = npcR.status === "fulfilled" ? npcR.value : {};   /* no NPC shop data yet */
    performance.mark("sin:sc-npc");
    out.scrollInputs = { hubScrolls, facts, market };
    buildScrollCatalog(out.kb, hubScrolls, facts, market, npc);
    // the pre-scrolled variants need one listings read per item: after the first paint (out.loadVariants, started by the page), never before it
    out.loadVariants = async (onProgress) => { out.variants = await addVariants(out.kb, 60, onProgress); return out.variants; };
  } catch (e) { out.notes.push("scroll catalogue: " + e.message); }
  performance.mark("sin:scrolls");
  // every item shows every stat the hub knows for it (W.DEF, M.DEF, accuracy, avoid, speed, jump, HP, MP ...): the hub's clean stats win over the workbook's short list
  try {
    const keys = ["watk", "matk", "luk", "dex", "str", "int", "wdef", "mdef", "acc", "avoid", "speed", "jump", "hp", "mp"];
    const chunks = statChunks;
    const answers = await statsP;   // all chunks were asked side by side before the scroll reads
    for (const [ci, chunk] of chunks.entries()) {
      const r = answers[ci];
      for (const it of chunk) {
        const st = r.stats?.[norm(it.hubName || it.name)] || r.stats?.[it.hubName || it.name] || Object.entries(r.stats || {}).find(([k]) => norm(k) === norm(it.hubName || it.name))?.[1];
        if (!st) continue;
        it.base = it.base || {};
        for (const k of keys) { const v = st[k]?.value; if (Number.isFinite(v) && v !== 0) it.base[k] = v; }
        if (Number.isFinite(st.critDamage?.value) && st.critDamage.value) it.base.critDmg = st.critDamage.value / 100;
        if (Number.isFinite(st.critRate?.value) && st.critRate.value) it.base.critRate = st.critRate.value / 100;
        if (it.slots == null && Number.isFinite(st.slots?.value)) it.slots = st.slots.value;
      }
    }
  } catch (e) { out.notes.push("item stats: " + e.message); }
  performance.mark("sin:itemstats");
  // the game client (hub game tables, by game id): claw and star requirements, stats, the stat range of a clean claw, slots and icons
  try {
    // every equip in the game files (about 4,000, ~100 ms): the client's own numbers are the truth for base stats, ranges, slots and requirements
    const gameList = await hubGameItems({ kind: "Eqp" }), game = new Map(gameList.map((g) => [g.game_id, g])), byName = new Map();
    for (const g of gameList) if (g.name) { const k = norm(g.name); byName.set(k, [...(byName.get(k) || []), g]); }
    const reqOfGame = (r) => ({ level: r.level || null, str: r.str || null, dex: r.dex || null, int: r.int || null, luk: r.luk || null, fame: r.fame || null });
    for (const it of out.kb.items) {
      let g = it.game_id != null ? game.get(Number(it.game_id)) : null;
      if (!g && it.game_id == null && !it.variantOf && !/[(]/.test(it.name)) {   // no game id yet: the exact name, when every game item of that name (male and female) has the same numbers
        const same = byName.get(norm(it.name)) || [], sig = (x) => JSON.stringify(Object.entries(x.stats || {}).sort());
        if (same.length && same.every((x) => sig(x) === sig(same[0]))) {
          g = same[0]; it.game_id = g.game_id; it.gender = genderOf(g.game_id) ?? it.gender;
          // male and female pieces are separate items, each with its own game id
          for (const o of same.slice(1)) if (o.game_id !== g.game_id) out.kb.items.push({ ...it, id: `${it.id}-${genderOf(o.game_id) || o.game_id}`, game_id: o.game_id, gender: genderOf(o.game_id) ?? null, hubId: null, base: {} });
        }
      }
      if (!g) continue;
      it.req = reqOfGame(g.req); it.stat_range = g.stat_range; if (g.slots != null) it.slots = g.slots;
      it.base = it.base || {}; if (it.slot !== "claw" && Object.keys(g.stats || {}).length) it.base = {};   /* the game files are the whole truth for a piece: no stat it does not have */
      for (const [k0, v0] of Object.entries(g.stats || {})) {
        const k = k0 === "crit_dmg" ? "critDmg" : k0 === "crit_rate" ? "critRate" : k0, v = k0 === "crit_dmg" || k0 === "crit_rate" ? v0 / 100 : v0;   // the game counts crit in whole percent, the builder in fractions
        if (Number.isFinite(v) && (it.slot === "claw" ? it.base[k] == null : true)) it.base[k] = v;
      }
      if (!it.icon_url && g.icon) it.icon_url = hubUrl(g.icon);
      it.game = { level: g.req.level, stats: g.stats, range: g.stat_range };
      const rng = Object.entries(g.stat_range || {}).map(([k, r]) => `${k} ${r.min}–${r.max}`).join(", ");
      if (rng && !String(it.note || "").includes("Clean range")) it.note = [it.note, "Clean range (game client): " + rng].filter(Boolean).join(" · ");
    }
    for (const x of out.kb.stars) {
      const g = game.get(Number(x.game_id ?? STAR_GAME_ID[x.id])); if (!g) continue;
      if (Number.isFinite(g.stats?.watk)) { x.watk = g.stats.watk; x.watk_source = "game client"; }
      if (g.slot_max && !x.per_set) { x.per_set = g.slot_max; x.per_set_source = "game client"; }
      x.req_level = g.req.level || null; x.game_id = g.game_id; if (g.icon) x.icon_url = hubUrl(g.icon);
    }
    out.game = true;
  } catch (e) { out.notes.push("game data: " + e.message); }
  performance.mark("sin:game");
  // craft or buy
  try { out.craft = await loadCraft(hub); applyCraft(out.kb, out.craft, getCitizen().craft); } catch { /* no recipes yet */ }
  // live claw price tiers (Steel Slain by W.ATT, newest scan)
  try {
    const lookup = await hub(`/api/items/lookup?names=${encodeURIComponent("Steel Slain")}`);
    const id = lookup.items[0]?.id;
    if (id) { const t = await hub(`/api/price-by-stat?item_id=${id}&stat=watk`, { ttl: 20000 }); out.hub.clawTiers = t.rows; out.hub.clawScan = t.scan; }
  } catch { /* optional */ }
  return out;
}

/** A knowledge-base item by id (a lookup in the data, no maths). */
export const itemById = (kb, id) => kb.items.find((i) => i.id === id) || null;

/** Choices for the equip window: one list per window cell. */
export function equipChoices(kb) {
  const cellOf = { claw: "weapon", gloves: "gloves", cape: "cape", earring: "ear", top: "top", bottom: "bottom", hat: "hat", shoes: "shoes", pet: "pet" };
  const out = {};
  for (const it of kb.items) {
    const cell = cellOf[it.slot];
    if (!cell) continue;
    (out[cell] ||= []).push({ id: it.id, name: it.id, label: it.name, level: it.level, price: it.live?.usual ?? it.price, icon: it.icon_url ? `${it.icon_url}` : null, stats: statChips(it.base, { slots: it.slots }) });
  }
  for (const list of Object.values(out)) list.sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.label.localeCompare(b.label));
  return out;
}

/** Re-price the scrolls after the citizenship (or grade) changed. */
export async function repriceScrolls(out) {
  if (out.craft) applyCraft(out.kb, out.craft, getCitizen().craft);
  if (!out.scrollInputs) return;
  const { hubScrolls, facts, market } = out.scrollInputs;
  buildScrollCatalog(out.kb, hubScrolls, facts, market, await loadNpcPrices(getCitizen()).catch(() => ({})));
}
