// The character preview, by NAME. Item ids differ between Classic and GMS, so every worn piece, the hair and the face are
// looked up by name on maplestory.io (GMS v83) and drawn from the id it finds. A name it cannot find is simply skipped.
const API = "https://maplestory.io/api/GMS/83";
const CACHE_KEY = "sin-builder.nameIds.v1";
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { cache = {}; }
const saveCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage blocked */ } };
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function search(q, category) {
  const url = `${API}/item?searchFor=${encodeURIComponent(q)}&count=12${category ? "&categoryFilter=" + encodeURIComponent(category) : ""}`;
  const r = await fetch(url);
  if (!r.ok) return [];
  const j = await r.json();
  return Array.isArray(j) ? j.map((x) => ({ id: x.id, name: x.name || x.description?.name || "" })).filter((x) => x.id && x.name) : [];
}

/** Game id for an exact item name (cached, also when nothing was found). */
export async function idForName(name, category = "") {
  if (!name) return null;
  const key = category + "|" + norm(name);
  if (key in cache) return cache[key];
  let id = null;
  try { const hits = await search(name, category); id = hits.find((h) => norm(h.name) === norm(name))?.id ?? null; } catch { return null; }   // network trouble: do not cache
  cache[key] = id; saveCache();
  return id;
}

/** Names that match what you typed, for a suggestion list (hair, face). */
export async function suggestNames(q, category) {
  if (!q || q.length < 2) return [];
  try { return [...new Set((await search(q, category)).map((h) => h.name))].slice(0, 12); } catch { return []; }
}

/** The preview image address for a look and a list of worn item names. */
export async function avatarSrc({ skinId = 2000, hairName = "", faceName = "", hairId = null, faceId = null, wornNames = [] }) {
  const ids = [skinId, skinId + 10000];
  const hair = hairId ?? (hairName ? await idForName(hairName, "Hair") : null), face = faceId ?? (faceName ? await idForName(faceName, "Face") : null);
  ids.push(hair ?? 30000, face ?? 20000);
  const found = await Promise.all(wornNames.map((n) => idForName(n)));
  for (const id of found) if (id) ids.push(id);
  const parts = ids.map((itemId) => JSON.stringify({ itemId, version: "83", region: "GMS" }));
  return { src: `https://maplestory.io/api/character/${encodeURIComponent(parts.join(","))}/stand1/0?showears=false&resize=2`, resolved: { hair: !!hair || !hairName, face: !!face || !faceName, worn: wornNames.filter((_, i) => found[i]).length, total: wornNames.length } };
}

// the skins you can pick in the game (names as the game shows them); ids as maplestory.io draws them (matched by colour)
export const SKINS = [["Light", 2000], ["Tan", 2001], ["Dark", 2002], ["Pale", 2003], ["Blue Gray", 2004], ["Ghostly", 2009], ["Fair", 2006], ["Alabaster", 2012], ["Green", 2005], ["Clay", 2011]];

// ---------- skin, hair and face: every style the msclassicfashion.com index can draw ----------
// hair id = style x 10 + colour (0..7); face id = 20000 + style (0..99) + colour x 100 (thousands keep the style group). Pieces show the base colour; colours are chosen in "Item stats".
const NAMES_KEY = "sin-builder.lookNames.v1";
let lookNames = {};
try { lookNames = JSON.parse(localStorage.getItem(NAMES_KEY)) || {}; } catch { lookNames = {}; }
// Icons are drawn sprites, never the shop icon (it shows a hat on and cuts the hair off, and its skin icons did not match their names):
// skin = the whole body, hair = the whole hair on a bare head, face = the face on a bare head. Same service as the preview.
const iconOf = (id) => `https://maplestory.io/api/GMS/83/item/${id}/icon`;
const FASHION = "https://msclassicfashion.com/maple/characters/icons/";
const IO = "https://maplestory.io/api/GMS/83/item/";
/** skin = the bare head with its ears (drawn from maplestory.io's character sprite, cropped by CSS), hair = the whole hair (the shop icon of maplestory.io), face = msclassicfashion's face picture */
const sprite = (ids, ears) => "https://maplestory.io/api/character/" + ids.map((i) => encodeURIComponent(JSON.stringify({ itemId: i, version: "255", region: "GMS" }))).join(",") + `/stand1/0?showears=${ears}&resize=1`;
export const lookIcon = (id, kind = id >= 30000 ? "hair" : id >= 20000 ? "face" : "skin") => (kind === "skin" ? sprite([id, id + 10000], false) : kind === "hair" ? sprite([id], false) : `${FASHION}${id}.png`);   // skin = the head with ears, hair = the whole hair on a bare head, face = msclassicfashion's face picture
export const lookIconAlt = (id, kind) => (kind === "hair" ? `${FASHION}${id}.png` : null);
export const hairBase = (id) => id - (id % 10), hairColor = (id) => id % 10;
export const faceColor = (id) => Math.floor((id % 1000) / 100), faceBase = (id) => id - faceColor(id) * 100;
const COLOR = /^(Black|Brown|Red|Orange|Blonde|Yellow|Green|Blue|Purple|Violet|Dark|Light|White|Gray|Grey|Silver|Pink|Emerald|Sapphire|Amber|Hazel|Lavender|Aqua|Teal) /i;
const COLOR_SUFFIX = /\s*\((Black|Brown|Red|Orange|Blonde|Yellow|Green|Blue|Purple|Violet|Dark|Light|White|Gray|Grey|Silver|Pink|Emerald|Sapphire|Amber|Hazel|Lavender|Aqua|Teal)\)\s*$/i;
export const lookName = (id) => (lookNames[id] ? lookNames[id].replace(COLOR, "").replace(COLOR_SUFFIX, "") : null);
export const lookColor = (id) => ((lookNames[id] || "").match(COLOR) || (lookNames[id] || "").match(COLOR_SUFFIX) || [])[1] || null;
/** Looks up the names of the given ids on maplestory.io (6 at a time, remembered); calls done() when new names arrived. */
export async function fetchLookNames(ids, done) {
  const todo = ids.filter((id) => !(id in lookNames));
  let got = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { for (let id; (id = todo.shift()); ) { try { const r = await fetch(`${API}/item/${id}/name`); if (r.ok) { const j = await r.json(); lookNames[id] = String(j.name || "") || null; got++; } else lookNames[id] = null; } catch { /* try again next time */ } } }));
  try { localStorage.setItem(NAMES_KEY, JSON.stringify(lookNames)); } catch { /* storage blocked */ }
  if (got) done?.();
}
const lk = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/ (hair|face|look|style|cut|do)$/, "").replace(/^(the) /, "").trim();
/** avail: the hub's list of styles you can get today ({ rows: [{ kind, gender, name }] }, from msclassicfashion.com). With it, only those styles are shown, and only the ones for your gender. */
/** catalog: the hub's list of styles you can get today (msclassicfashion.com: Starter, Period 1-4, Signature) with their ids and genders. Only those, and only for your gender. */
export function lookPieces(looks, { gender = "male", catalog = null } = {}) {
  const rows = catalog?.rows || null;
  const pick = (kind) => rows ? rows.filter((r) => r.kind === kind && r.gender === gender).map((r) => ({ id: String(r.id), slot: kind, name: String(r.name).replace(/ Hair$/, ""), tag: r.tag, icon: lookIcon(r.id, kind), iconAlt: lookIconAlt(r.id, kind), level: null, price: null, always: true })) : null;
  const hairs = pick("hair") || [...new Set((looks?.hair || []).map(hairBase))].map((id) => ({ id: String(id), slot: "hair", name: lookName(id) || "Hair " + Math.floor(id / 10), icon: lookIcon(id), level: null, price: null, always: true }));
  const faces = pick("face") || [...new Set((looks?.face || []).map(faceBase))].map((id) => ({ id: String(id), slot: "face", name: lookName(id) || "Face " + (id - 20000), icon: lookIcon(id), level: null, price: null, always: true }));
  const skins = SKINS.map(([name, id]) => ({ id: String(id), slot: "skin", name, icon: lookIcon(id, "skin"), level: null, price: null, always: true }));
  return [...skins, ...hairs, ...faces];
}
