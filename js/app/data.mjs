// Loads everything the Sin Builder shows: the knowledge file, the workbook, the hub's items, prices and scans.
// Each loader fails softly: a missing hub or workbook leaves that part empty and says why, the rest still works.
import { buildScrollCatalog, addVariants } from "./catalog.mjs";
import { hubOnline, hubOverview, hubEquip, hubSources, hub } from "../../../../shared/js/hub.mjs";
import { statChips } from "./ui.mjs";

const getJson = async (path) => (await fetch(path, { cache: "no-store" })).json();
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Hub category per slot (what the extension saves equips under).
export const SLOT_CATEGORY = { claw: "Claw", gloves: "Gloves", cape: "Cape", earring: "Earring", top: "Top", bottom: "Bottom", hat: "Hat", overall: "Overall", shoes: "Shoes", pet: "Pet" };

// The site's stat names → the builder's.
const SITE_STAT = { watk: "watk", luk: "luk", dex: "dex", str: "str", int: "int", wdef: "wdef", mdef: "mdef", acc: "acc", avoid: "avoid", speed: "speed", jump: "jump" };

const reqOf = (h) => { const g = (k) => h.stats?.[k]?.value ?? null; return { level: h.level ?? g("req_level"), str: g("req_str") ?? g("reqStr"), dex: g("req_dex") ?? g("reqDex"), int: g("req_int") ?? g("reqInt"), luk: g("req_luk") ?? g("reqLuk") }; };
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
  try { out.wb = await getJson("/data/workbook/assassin-workbook.json"); } catch (e) { out.notes.push(`workbook data missing (${e.message})`); }
  try { out.findings = await getJson("/data/workbook/assassin-findings.json"); } catch { /* optional */ }
  out.hub.online = await hubOnline();
  if (!out.hub.online || !out.kb) return out;
  try { out.hub.overview = await hubOverview(); } catch (e) { out.hub.error = e.message; }
  try { out.hub.sources = await hubSources(); } catch { /* optional */ }
  // live items per slot: attach prices and icons to the workbook's items, add the site's other items as choices
  for (const [slot, category] of Object.entries(SLOT_CATEGORY)) {
    let list = [];
    try { list = await hubEquip(category); } catch { continue; }
    for (const h of list) {
      const hit = out.kb.items.filter((i) => i.slot === slot && ((i.match && norm(h.name).includes(norm(i.match))) || (!i.match && norm(i.name).startsWith(norm(h.name)))));
      if (hit.length) {
        for (const it of hit) { it.job = it.job ?? h.job ?? null; it.req = reqOf(h); it.game_id = it.game_id ?? h.game_id ?? null; it.live = it.live && it.live.usual != null && h.usual == null ? it.live : { usual: h.usual, lowest: h.lowest, asof: h.last_scanned, hubId: h.id, icon_url: h.icon_url, level: h.level }; if (h.icon_url) it.icon_url = h.icon_url; if (h.level != null) it.level = h.level; }
      } else if (Object.keys(h.stats || {}).length || (h.job != null || h.level != null)) {
        out.kb.items.push(fromHub(slot, h));
      }
    }
  }
  // throwing stars: the workbook's sets plus every star the hub knows (price per set = the usual price, W.ATK only where known)
  try {
    const names = ["Subi", "Wolbi", "Mokbi", "Kumbi", "Tobi", "Steely"].map((n) => (n === "Steely" ? "Steely Throwing Knives" : n + " Throwing Stars")).concat(["Icicle"]);
    const found = (await hub(`/api/items/lookup?names=${encodeURIComponent(names.join("|"))}`)).items;
    const slug = (n) => n.toLowerCase().replace(/ throwing (stars|knives)/, "").replace(/[^a-z0-9]+/g, "-");
    for (const h of found) {
      const id = slug(h.name);
      const k = out.kb.stars.find((x) => x.id === id);
      if (k) { k.hubId = h.id; k.icon_url = h.icon_url; if (h.usual != null) { k.live_price = h.usual; } k.game_id = h.game_id ?? null; }
      else out.kb.stars.push({ id, name: slug(h.name).replace(/^./, (c) => c.toUpperCase()), watk: null, per_set: null, price_per_set: h.usual ?? null, source: "cozy.markets (hub)", status: "site data", hubId: h.id, icon_url: h.icon_url, note: "W.ATK and stars per set not read yet: enter them in the Stars slot." });
    }
  } catch { /* optional */ }
  // stack sizes and attack from henesys.gg item pages
  try {
    const f = await getJson("/data/knowledge/stars.json");
    for (const x of f.stars) { const k = out.kb.stars.find((s) => s.id === x.id); if (!k) continue; if (x.watk != null && k.watk == null) { k.watk = x.watk; k.watk_source = "henesys.gg"; } if (x.per_set != null && !k.per_set) { k.per_set = x.per_set; k.per_set_source = "henesys.gg"; } }
  } catch { /* optional */ }
  // every scroll worth using (henesys.gg numbers, cozy.markets prices) and pre-scrolled variants of the items
  try {
    const facts = await getJson("/data/knowledge/scrolls.json").catch(() => null);
    const hubScrolls = (await hub("/api/items?category=Scrolls&limit=500", { ttl: 60000 })).items;
    buildScrollCatalog(out.kb, hubScrolls, facts);
    out.variants = await addVariants(out.kb);
  } catch (e) { out.notes.push("scroll catalogue: " + e.message); }
  // live claw price tiers (Steel Slain by W.ATT, newest scan)
  try {
    const lookup = await hub(`/api/items/lookup?names=${encodeURIComponent("Steel Slain")}`);
    const id = lookup.items[0]?.id;
    if (id) { const t = await hub(`/api/price-by-stat?item_id=${id}&stat=watk`, { ttl: 20000 }); out.hub.clawTiers = t.rows; out.hub.clawScan = t.scan; }
  } catch { /* optional */ }
  return out;
}

/** Choices for the equip window: one list per window cell. */
export function equipChoices(kb) {
  const cellOf = { claw: "weapon", gloves: "gloves", cape: "cape", earring: "ear", top: "top", bottom: "bottom", hat: "hat", shoes: "shoes", pet: "pet" };
  const out = {};
  for (const it of kb.items) {
    const cell = cellOf[it.slot];
    if (!cell) continue;
    (out[cell] ||= []).push({ id: it.id, name: it.id, label: it.name, level: it.level, price: it.live?.usual ?? it.price, icon: it.icon_url ? `http://127.0.0.1:8770${it.icon_url}` : null, stats: statChips(it.base, { slots: it.slots }) });
  }
  for (const list of Object.values(out)) list.sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.label.localeCompare(b.label));
  return out;
}
