// Sin Builder page: stars, looks and slot detail (split from main.mjs).
import { STAT_LABEL } from "../../../../../shared/js/scrolls-catalog.mjs";
import { mountVariantPanel } from "/shared/js/variant-panel.mjs";
import { hubPost } from "../../../../../shared/js/hub.mjs";
import { SKINS, fetchLookNames, lookColor, lookName, lookIcon, hairBase, faceBase } from "./avatar.mjs";
import { fmt, meso, pct } from "./ui.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { html, nothing, fresh } from "/shared/js/view.mjs";
import { itemIcon } from "/shared/js/item-icon.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { itemLink } from "/shared/js/item-link.mjs";
import { itemById } from "./data.mjs";
import { enhanceInputs } from "../../../../../shared/js/inputs.mjs";
import { listingInfoView } from "../../../../../shared/js/listing-info.mjs";
import { $, CATALOG, D, LOOKS, S, UI_LABEL, iconUrl, save, starPrice } from "./state.mjs";
import { reqLine } from "./stat-view.mjs";
import { MODEL } from "./preset-view.mjs";
import { renderBuild, renderStatsOnly } from "./build-view.mjs";

const setStars = () => D.kb.stars.find((s) => s.id === S.stars?.id) || null;

// Only stats the item itself has, or that a scroll for this slot can add; the clean roll range is the item's own value ±10% (rounded outward).
export const SCROLL_STATS = { claw: ["watk"], gloves: ["watk", "acc", "critRate"], cape: ["luk", "dex", "acc"], earring: ["luk", "dex", "critDmg"], hat: ["acc"], top: [], bottom: [], overall: ["luk", "dex"], shoes: ["jump", "speed", "avoid"], pet: ["jump", "speed"] };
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
  fresh(html`<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${kind[0].toUpperCase() + kind.slice(1)}</span></header><div class="item-stats"><div class="slot-hero">${itemIcon({ icon: lookIcon(id, kind) }, { size: 48, cls: "item-icon--lg" })}<div><b>${lookTitle}</b><div class="muted small">${kind === "skin" ? "Skin tone" : "Colour: " + (lookColor(id) || "…")}</div></div></div></div>${n ? html`<div class="cluster" role="group" aria-label="Colour">${colors.map((c) => html`<button type="button" class=${"color-btn" + (colorId(c) === id ? " is-on" : "")} data-color=${colorId(c)} title=${lookColor(colorId(c)) || "Colour " + (c + 1)}>${itemIcon({ icon: lookIcon(colorId(c), kind) }, { size: 48 })}<small>${lookColor(colorId(c)) || ""}</small></button>`)}</div>` : nothing}</div></section>`, host);
  host.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { S.look = { ...(S.look || {}), [kind === "hair" ? "hairId" : "faceId"]: Number(b.dataset.color) }; save(); renderBuild(); }));
}
/** Clean stats against what the slots can make: planned scrolls, and the maximum with Lesser (100%), Intermediate (60%) and Greater (10%) scrolls on every slot. */
function scrollRangeTable(stats, it, base, e) {
  const n = Number(it.slots) || 0;
  if (!stats.length || !n) return nothing;
  const fx = MODEL.slots[S.selected]?.fx;
  const pctStat = (k) => k === "critDmg" || k === "critRate";
  const f = (k, v) => (pctStat(k) ? pct(v, 0) : fmt(v, 0));
  // the gains come from the same scroll facts the planner uses; a tier with no known scroll shows a dash
  const gain = (k, tier) => D.kb.scrolls.find((s) => s.slot === S.selected && s.stat === k && s.tier === tier)?.gain ?? null;
  const top = (k, clean, tier) => (gain(k, tier) == null ? "—" : f(k, clean + n * gain(k, tier)));
  const rows = stats.map((k) => {
    const clean = Number(it.base?.[k]) || 0, planned = (Number(base[k]) || 0) + (fx?.stat === k ? fx.gain : 0);
    return html`<tr><th>${STAT_LABEL[k] || k}</th><td class="num">${f(k, clean)}</td><td class="num">${f(k, planned)}${planned !== clean ? html` <small class="muted">(+${f(k, planned - clean)})</small>` : nothing}</td><td class="num">${top(k, clean, "lesser")}</td><td class="num">${top(k, clean, "intermediate")}</td><td class="num">${top(k, clean, "greater")}</td></tr>`;
  });
  return html`<div class="table-wrap st-compact"><table class="sort-table"><thead><tr><th>Stat</th><th class="num">Clean</th><th class="num" title="What this piece has now: your edits and planned scrolls">Now</th><th class="num" title=${n + " slots of 100% scrolls"}>100%ed</th><th class="num" title=${n + " slots of 60% scrolls, if all succeed"}>60%ed</th><th class="num" title=${n + " slots of 10% scrolls, if all succeed"}>10%ed</th></tr></thead><tbody>${rows}</tbody></table></div><p class="small muted">Maximums assume every one of the ${n} slots succeeds.</p>`;
}
export function renderSlotDetail(b) {
  const host = $("#slot-detail");
  const slot = S.selected;
  if (slot === "hair" || slot === "face" || slot === "skin") return renderLookEditor(host, slot);
  if (slot === "stars") return renderStarsEditor(host);
  const e = S.equips[slot];
  const it = itemById(D.kb, e?.item);
  if (!it) { fresh(tileView(UI_LABEL[slot] || slot, html`<p class="empty">${slot === "pet" ? "No pet equip worn. The hub has few pet items so far: scan them from cozy.markets to see their stats and scroll options." : "Nothing worn here. Pick a piece from the Equips list."}</p>`), host); return; }
  const stats = D.kb.scroll_stats[slot] || [];

  const price = it.live?.usual ?? it.price;
  const base = { ...(it.base || {}), ...(e.override?.base || {}) };
  const slots = e.override?.slots != null ? e.override.slots : it.slots;
  const hubId = it.hubId || it.live?.hubId;
  const pctK = (k) => k === "critDmg" || k === "critRate";
  fresh(html`<section class="pp__col"><header class="pp__head"><span>Item stats</span><span class="pp__count">${UI_LABEL[slot] || slot}</span></header>
    <div class="item-stats">
      <div class="slot-hero">${itemIcon(it, { size: 48, cls: "item-icon--lg" })}<div><b>${itemLink({ name: it.name })}</b><div class="muted small">${it.level != null ? "Lv " + it.level : ""}${it.level != null && price != null ? " · " : ""}${price != null ? meso(price) : ""}</div></div></div>
      ${it.listing ? html`${listingInfoView(it.listing)}${it.listing.sig && it.listing.hubId ? html`<button type="button" class="btn btn--sm btn--ghost" id="gone-listing" title="Sold or gone: leave this listing out of the plan for good">Unavailable</button>` : nothing}` : nothing}
      ${reqLine(it)}
      ${scrollRangeTable(stats, it, base, e)}
      <div class="ui-cells" data-stepper="fill">${ovFields(it, slot, base).map(([k, l, lo, hi]) => html`<label class="field"><span class="field__label">${l}${hi != null ? html` <small class="muted">(${lo}–${hi})</small>` : nothing}</span><input class="ov" data-k=${k} type="number" step="1" min=${lo ?? nothing} value=${pctK(k) ? Math.round((base[k] ?? 0) * 100) : base[k] ?? 0}></label>`)}<label class="field"><span class="field__label">Upgrade slots</span><input id="ov-slots" type="number" min="0" max="12" value=${slots ?? ""} placeholder="?"></label></div>
      ${e.override ? html`<button type="button" class="btn btn--sm btn--ghost" id="ov-reset" title="Drop your edits and use the item's own stats and slots">Reset to item values</button>` : nothing}
    </div></section>${hubId ? html`<section class="pp__col"><header class="pp__head"><span>Clean variants: buy, scroll, flip</span></header><div id="sin-variants"></div></section>` : nothing}`, host);
  // clean variants of this piece (below average, base, above average), each bought, scrolled and resold from real market data
  if (hubId) mountVariantPanel($("#sin-variants"), { itemId: Number(hubId), slot, target: null, stats: stats.map((k) => (k === "critDmg" ? "critDamage" : k)) });

  host.querySelectorAll(".ov").forEach((i) => i.addEventListener("change", () => { e.override = e.override || { base: {} }; e.override.base = { ...(e.override.base || {}), [i.dataset.k]: (Number(i.value) || 0) / (i.dataset.k === "critDmg" || i.dataset.k === "critRate" ? 100 : 1) }; save(); renderStatsOnly(); }));
  $("#ov-slots")?.addEventListener("change", (ev) => { e.override = e.override || { base: {} }; e.override.slots = /** @type {any} */ (ev.target).value === "" ? null : Math.max(0, Number(/** @type {any} */ (ev.target).value)); save(); renderStatsOnly(); });
  $("#gone-listing")?.addEventListener("click", async () => { const l = it.listing; await hubPost("/api/listing-flags", { item_id: Number(l.hubId), sig: l.sig, price: l.price, reason: "unavailable" }); toast("Listing left out of the plan.", { tone: "ok", action: { label: "Undo", run: async () => { await hubPost("/api/listing-flags", { item_id: Number(l.hubId), sig: l.sig, restore: true }); location.reload(); } } }); setTimeout(() => location.reload(), 8000); });   // the plan is rebuilt from the remaining listings
  $("#ov-reset")?.addEventListener("click", () => { delete e.override; save(); renderStatsOnly(); });
  enhanceInputs(host);
}
