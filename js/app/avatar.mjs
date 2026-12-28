// The character preview and the skin, hair and face pickers. The hub draws every picture from the game files
// (/api/avatar/*): this module only builds the addresses and keeps the list of styles. Ids are the game's own.
import { hub, hubUrl } from "../../../../../shared/js/hub.mjs";

/** The skins in the game files, named by their colour. */
export const SKINS = [["Light", 2000], ["Tan", 2001], ["Dark", 2002], ["Pale", 2003], ["Blue Gray", 2004], ["Ghostly", 2005], ["Fair", 2006], ["Alabaster", 2007], ["Clay", 2008], ["Green", 2009]];
export const DEFAULT_LOOK = { skin: 2000, hair: 30130, face: 20021 };
// looks saved before the game's own skin ids were used (kept as skinId); a new choice is saved as skin
const OLD_SKIN = { 2005: 2009, 2009: 2005, 2011: 2008, 2012: 2007 };
export const skinOf = (look) => look?.skin ?? OLD_SKIN[look?.skinId] ?? look?.skinId ?? DEFAULT_LOOK.skin;

let styles = { available: false, hair: [], face: [] };
let byId = new Map();

/** The styles the extract can draw, from the hub; `available` is false until the game files are extracted (or the hub is off). */
export async function loadLooks(fetcher = hub) {
  let j = null;
  try { j = await fetcher("/api/avatar/looks", { ttl: 300000 }); } catch { /* hub off: the preview says so */ }
  styles = j?.available ? j : { available: false, hair: [], face: [] };
  byId = new Map([...styles.hair, ...styles.face].map((r) => [r.id, r]));
  return { available: styles.available, hair: styles.hair.map((r) => r.id), face: styles.face.map((r) => r.id) };
}

export const lookIcon = (id) => hubUrl(`/api/avatar/part/${Number(id)}`);
export const hairBase = (id) => id - (id % 10), hairColor = (id) => id % 10;
export const faceColor = (id) => Math.floor((id % 1000) / 100), faceBase = (id) => id - faceColor(id) * 100;

const COLORS = "Black|Brown|Red|Orange|Blonde|Yellow|Green|Blue|Purple|Violet|Dark|Light|White|Gray|Grey|Silver|Pink|Emerald|Sapphire|Amber|Hazel|Lavender|Aqua|Teal";
const COLOR = new RegExp(`^(${COLORS}) `, "i"), COLOR_SUFFIX = new RegExp(`\\s*\\((${COLORS})\\)\\s*$`, "i");
const nameOf = (id) => byId.get(Number(id))?.name || "";
export const lookName = (id) => nameOf(id).replace(COLOR, "").replace(COLOR_SUFFIX, "").replace(/ (Hair|Face)$/i, "") || null;
// the game's names carry no colour: it is in the id (hair: last digit; face: the hundreds digit)
const HAIR_COLORS = ["Black", "Red", "Orange", "Blonde", "Green", "Blue", "Violet", "Brown"];
const EYE_COLORS = ["Black", "Blue", "Red", "Green", "Hazel", "Aqua", "Violet", "Pink", "White"];
export const lookColor = (id) => (nameOf(id).match(COLOR) || nameOf(id).match(COLOR_SUFFIX) || [])[1] || (id >= 30000 ? HAIR_COLORS[hairColor(id)] : id >= 20000 ? EYE_COLORS[faceColor(id)] : null) || null;

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The id of a style known only by name (looks saved by name), or null. */
export function idForLookName(name, kind) {
  const n = norm(name);
  if (!n) return null;
  return styles[kind]?.find((r) => norm(r.name) === n || norm(String(r.name || "").replace(/ (Hair|Face)$/i, "")) === n)?.id ?? null;
}

/** The preview picture's address for a saved look and the game ids of the worn pieces. */
export function avatarSrc(look, itemIds = []) {
  const hair = look?.hairId ?? idForLookName(look?.hairName, "hair") ?? DEFAULT_LOOK.hair;
  const face = look?.faceId ?? idForLookName(look?.faceName, "face") ?? DEFAULT_LOOK.face;
  const items = [...new Set(itemIds.map(Number).filter((n) => Number.isInteger(n) && n >= 1000000 && n <= 1999999))].slice(0, 16);
  return hubUrl(`/api/avatar/look?skin=${skinOf(look)}&hair=${hair}&face=${face}${items.length ? "&items=" + items.join(",") : ""}`);
}

/** The picker tiles. catalog: the hub's list of styles you can get today; without it, every style in the extract for your gender. */
export function lookPieces(looks, { gender = "male", catalog = null } = {}) {
  const piece = (id, slot, name, extra = {}) => ({ id: String(id), slot, name, icon: lookIcon(id), level: null, price: null, always: true, ...extra });
  const rows = catalog?.rows || null;
  const fromCatalog = (kind) => rows?.filter((r) => r.kind === kind && r.gender === gender).map((r) => piece(r.id, kind, String(r.name).replace(/ Hair$/, ""), { tag: r.tag }));
  const all = (kind, base) => [...new Set((looks?.[kind] || []).map(base))]
    .filter((id) => !byId.get(id)?.gender || byId.get(id).gender === gender)
    .map((id) => piece(id, kind, lookName(id) || (kind === "hair" ? "Hair " + Math.floor(id / 10) : "Face " + (id - 20000))));
  return [...SKINS.map(([name, id]) => piece(id, "skin", name)), ...(fromCatalog("hair") || all("hair", hairBase)), ...(fromCatalog("face") || all("face", faceBase))];
}
