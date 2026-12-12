// The builder: for a budget (and 0.5x, 2x, 3x, 5x of it) which pieces to change, in which order, and how to get each one.
// Greedy by damage per meso from your current build; every step is a real item swap or scroll with its price and source.
import { fmt, meso, pct } from "./ui.mjs";
import { html, svg, draw, fresh } from "../../../../../shared/js/view.mjs";
import { tileView } from "../../../../../shared/js/parts.mjs";
import { suggestUpgradesAsync, cloneState, RESALE, scrollEffect, slotsLeft } from "/formulas/sin/build.mjs";
import { optimizeBuild, cheapestFor } from "/formulas/sin/optimize.mjs";
import { listingInfoView } from "../../../../../shared/js/listing-info.mjs";

const clone = cloneState;
const yieldMain = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
/** Gives the page back to the browser about every 8 ms of work, and stops a run that a newer one has replaced. */
function pacer(isStale) { let last = performance.now(); return () => { if (isStale()) throw new Error("replaced"); if (performance.now() - last > 8) { return yieldMain().then(() => { last = performance.now(); if (isStale()) throw new Error("replaced"); }); } return null; }; }

/** planFor, but it never holds the page for long. */
const bare = (_title, body, o = {}) => html`${o.sub ? html`<p class="small muted">${o.sub}</p>` : ""}${body}`;   // inside the "Budget and builder" tile: no tile of its own
export async function planForAsync({ kb, state, budget, computeBuild, canWear, maxSteps = 30, pace }) {
  const start = computeBuild(kb, state);
  let cur = clone(state), spent = start.cost.total;
  const steps = [];
  for (let i = 0; i < maxSteps; i++) {
    const left = budget - spent;
    if (left <= 0) break;
    const { suggestions } = await suggestUpgradesAsync(kb, cur, { budgetLeft: left, limit: 1, canWear }, pace);
    const top = suggestions[0];
    if (!top) break;
    steps.push({ label: top.label, cost: top.cost, gain: top.gain, kind: top.kind, slot: top.slot, item: top.item, star: top.star, stat: top.stat, tier: top.tier, count: top.count, scrollName: top.scrollName, buys: top.buys, deltas: top.deltas });
    spent += top.cost;
    cur = top.next;
  }
  const end = computeBuild(kb, cur);
  return { budget, start, end, steps, spent, state: cur };
}
let RUN = 0;
/** What the hub measured from real sales: a sale pays about this share of the asked price. Used when you sell gear you replace. */
let SHARE_LOADED = false;
async function loadResaleShare() {
  if (SHARE_LOADED) return; SHARE_LOADED = true;
  try { const r = await fetch("http://127.0.0.1:8770/api/market-calibration", { cache: "no-store" }); if (r.ok) { const c = await r.json(); const v = c?.priors?._all; if (v > 0.3 && v <= 1) RESALE.share = v; } } catch { /* hub off: resale stays at the asked price less the fee */ }
}
const scrollText = (p) => { const parts = Object.entries(p.scrolls || {}).filter(([, n]) => n > 0).map(([t, n]) => `${n}× ${t}${p.scrollStat ? " " + p.scrollStat : ""}`); return parts.join(", "); };
let ALLWAYS = [];
const DELTA_LABELS = [["watk", "W.ATK", 0], ["luk", "LUK", 0], ["dex", "DEX", 0], ["str", "STR", 0], ["critRate", "crit", 1], ["critDmg", "crit DMG", 1]];
/** What a step changes: +12 W.ATK, +3 LUK, +4% crit ... */
export const deltaText = (d) => (d ? DELTA_LABELS.filter(([k]) => Math.abs(d[k] || 0) > 1e-9).map(([k, l, pc]) => `${d[k] > 0 ? "+" : ""}${pc ? Math.round(d[k] * 1000) / 10 + "%" : Math.round(d[k] * 10) / 10} ${l}`).join(", ") : "");

/** Plan: keep taking the best affordable upgrade until the budget is spent. */
export function planFor({ kb, state, budget, suggestUpgrades, computeBuild, canWear, maxSteps = 30 }) {
  const start = computeBuild(kb, state);
  let cur = clone(state), spent = start.cost.total;
  const steps = [];
  for (let i = 0; i < maxSteps; i++) {
    const left = budget - spent;
    if (left <= 0) break;
    const { suggestions } = suggestUpgrades(kb, cur, { budgetLeft: left, limit: 1, canWear });
    const top = suggestions[0];
    if (!top) break;
    steps.push({ label: top.label, cost: top.cost, gain: top.gain, kind: top.kind, slot: top.slot, item: top.item, star: top.star, stat: top.stat, tier: top.tier, count: top.count, scrollName: top.scrollName, buys: top.buys, deltas: top.deltas });
    spent += top.cost;
    cur = top.next;
  }
  const end = computeBuild(kb, cur);
  return { budget, start, end, steps, spent, state: cur };
}

/** "How to get it" for one step, with the real price and where it comes from. */
export function howTo(kb, step, itemById) {
  if (step.kind === "item") {
    const it = itemById(kb, step.item);
    if (!it) return "";
    const src = it.live?.usual != null ? "cozy.markets usual price" : it.source || "workbook";
    return `Buy ${it.name} for about ${meso(it.live?.usual ?? it.price)} (${src}). ${it.slots ? `It has ${it.slots} slots to scroll.` : ""}`;
  }
  if (step.kind === "scroll") return `Apply "${step.scrollName || step.tier + " " + step.stat + " scroll"}". Do the risky scrolls first, so a failure stops you early.`;
  if (step.kind === "combo") {
    const it = itemById(kb, step.item);
    const buy = step.buys && it ? `Buy ${it.name} for about ${meso(it.live?.usual ?? it.price)}. ` : "";
    return `${buy}Apply "${step.scrollName}" ${step.count} time${step.count === 1 ? "" : "s"}. Each try can fail: the expected cost already counts the failed ones (a failure burns a slot, it does not remove the item unless the scroll says so).`;
  }
  if (step.kind === "stars") return `Buy the star sets from an NPC or the market, then throw them.`;
  return "";
}

function chartSvg(points, now) {
  const W = 640, H = 220, pad = { l: 52, r: 14, t: 14, b: 30 };
  const xs = points.map((p) => p.budget), ys = points.map((p) => p.avg);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys, now) * 0.97, y1 = Math.max(...ys) * 1.03;
  const X = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const Y = (v) => H - pad.b - ((v - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${X(p.budget).toFixed(1)},${Y(p.avg).toFixed(1)}`).join(" ");
  const area = `${path} L${X(x1).toFixed(1)},${H - pad.b} L${X(x0).toFixed(1)},${H - pad.b} Z`;
  const gridY = [0, 0.25, 0.5, 0.75, 1].map((f) => y0 + (y1 - y0) * f);
  const gridX = [0, 0.25, 0.5, 0.75, 1].map((f) => x0 + (x1 - x0) * f);
  return html`<svg class="plan-chart" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Average damage per star throw for each budget">
    ${gridY.map((v) => svg`<line x1=${pad.l} x2=${W - pad.r} y1=${Y(v).toFixed(1)} y2=${Y(v).toFixed(1)} class="grid"/><text x=${pad.l - 6} y=${(Y(v) + 4).toFixed(1)} text-anchor="end">${Math.round(v)}</text>`)}
    ${gridX.map((v) => svg`<text x=${X(v).toFixed(1)} y=${H - 8} text-anchor="middle">${meso(v)}</text>`)}
    <path d=${area} class="area"/><path d=${path} class="line"/>
    ${points.map((p) => svg`<circle cx=${X(p.budget).toFixed(1)} cy=${Y(p.avg).toFixed(1)} r="3.5" class="dot"><title>${meso(p.budget)}: ${fmt(p.avg, 1)} damage</title></circle>`)}
  </svg>`;
}

const SLOTS = [["hat", "Hat"], ["earring", "Earring"], ["overall", "Overall"], ["top", "Top"], ["bottom", "Bottom"], ["cape", "Cape"], ["gloves", "Gloves"], ["shoes", "Shoes"], ["claw", "Claw"], ["stars", "Stars"]];
// the builder grid shows top, bottom and overall in ONE column: an overall takes both slots, so a row shows either the overall or top over bottom
const GRID = [["hat", "Hat"], ["earring", "Earring"], ["body", "Top + Bottom / Overall"], ["cape", "Cape"], ["gloves", "Gloves"], ["shoes", "Shoes"], ["claw", "Claw"], ["stars", "Stars"]];

/** Render the builder: columns = pieces, rows = budgets, click a cell for the steps to get that piece. */
/**
 * The numbers behind every suggestion: what +1 of each stat is worth in damage for THIS character, and the cheapest way the market sells that
 * point (expected scroll cost per point = price / (chance x gain), the cheapest scroll on any slot that can take it).
 */
export function pointValues(kb, S, computeBuild) {
  const base = computeBuild(kb, S), c = { ...kb.character, ...(S.character || {}) };
  const withChar = (patch) => computeBuild(kb, { ...S, character: { ...(S.character || {}), ...patch } }).avg - base.avg;
  const claw = S.equips?.claw;
  const clawWatk = claw ? computeBuild(kb, { ...S, equips: { ...S.equips, claw: { ...claw, override: { ...(claw.override || {}), base: { ...(itemOf(kb, claw)?.base || {}), ...(claw.override?.base || {}), watk: ((claw.override?.base?.watk ?? itemOf(kb, claw)?.base?.watk) || 0) + 1 } } } } }).avg - base.avg : null;
  const rows = [
    { stat: "luk", label: "LUK", gain: withChar({ manual: true, baseLuk: base.baseLuk + 1, baseDex: base.baseDex }) },
    { stat: "dex", label: "DEX", gain: withChar({ manual: true, baseLuk: base.baseLuk, baseDex: base.baseDex + 1 }) },
    { stat: "watk", label: "W.ATK", gain: clawWatk },
    { stat: "critRate", label: "Crit rate (+1%)", gain: withChar({ critRate: num0(c.critRate ?? c.base_crit_rate) + 0.01 }) },
    { stat: "critDmg", label: "Crit DMG (+1%)", gain: withChar({ critDmg: num0(c.critDmg ?? c.base_crit_dmg) + 0.01 }) },   // the character's own base, not the total with gear (gear is added on top)
  ];
  for (const r of rows) {
    let best = null;
    // only scrolls for gear a Sin wears: a claw, never a two-handed blunt weapon
    // only a slot you can still scroll: you wear a piece there and it has a slot left (a finished claw cannot take a claw scroll)
    const open = (slot) => { const e = S.equips?.[slot]; return !!e && (slotsLeft(kb, slot, e) ?? 0) > 0; };
    for (const sc of kb.scrolls.filter((x) => x.stat === r.stat && x.price != null && x.gain > 0 && SIN_SLOTS.has(x.slot) && open(x.slot))) {
      const unit = r.stat === "critDmg" || r.stat === "critRate" ? 0.01 : 1;
      const cost = sc.price / (sc.success * (sc.gain / unit));
      if (!best || cost < best.cost) best = { cost, slot: kb.slot_labels[sc.slot] || sc.slot, tier: sc.tier, price: sc.price, success: sc.success };
    }
    r.best = best;
    r.perMeso = best && r.gain > 0 ? r.gain / (best.cost / 1e6) : null;
  }
  return rows;
}
const SIN_SLOTS = new Set(["claw", "gloves", "cape", "earring", "hat", "top", "bottom", "overall", "shoes", "pet"]);
const num0 = (v) => (Number.isFinite(v) ? v : 0);
const itemOf = (kb, e) => kb.items.find((i) => i.id === e?.item);

export async function renderPlanner(host, ctx) {
  const { kb, S, computeBuild, canWear, itemById, iconUrl } = ctx;
  const my = ++RUN, pace = pacer(() => my !== RUN);
  await loadResaleShare();
  const base = computeBuild(kb, S);
  // Two ways to pick the budgets: every budget from 1M to 100M at once (no need to set one), or 0.5x to 5x of the budget you set.
  const sweep = (S.planMode || "sweep") === "sweep";
  const SWEEP = [1, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100].map((m) => m * 1e6);
  const budgets = sweep ? SWEEP.map((b) => ({ m: b / (S.budget || 1), label: meso(b), budget: b })) : [0.5, 1, 2, 3, 5].map((m) => ({ m, label: m + "×", budget: S.budget * m }));
  const N = sweep ? 0 : 8, total = budgets.length + N;
  let done = 0;
  const progress = () => { fresh(bare("", html`<p class="empty">Calculating plans… ${done} of ${total}</p><progress max=${total} .value=${done} style="width:100%"></progress>`), host); };
  progress();
  const plans = [{ m: 0, label: "Now", budget: base.cost.total, end: base, state: S, steps: [], spent: base.cost.total }];
  const pts = [];
  try {
    for (const b of budgets) { const p = await planForAsync({ kb, state: S, budget: b.budget, computeBuild, canWear, pace }); plans.push({ ...b, ...p }); if (sweep) pts.push({ budget: b.budget, avg: p.end.avg }); done++; progress(); }
    for (let i = 1; i <= N; i++) { const bud = (S.budget * 5 * i) / N; const p = await planForAsync({ kb, state: S, budget: bud, computeBuild, canWear, maxSteps: 40, pace }); pts.push({ budget: bud, avg: p.end.avg }); done++; progress(); }
  } catch (e) { if (e.message === "replaced") return; throw e; }
  // attack: what each budget adds to your weapon attack, as a number, as a percentage, and what one point of it costs
  const atk = (p) => { const gain = num0(p.end.watk) - num0(base.watk), spent = Math.max(0, num0(p.spent ?? p.end.cost?.total) - num0(base.cost.total)); return { gain, pct: base.watk ? gain / base.watk : null, per: gain > 0 ? spent / gain : null }; };
  const cellOf = (p, slot) => {
    if (slot === "stars") { const st = kb.stars.find((x) => x.id === p.state.stars?.id); return st ? { key: st.id + ":" + (p.state.stars.sets || 0), name: `${st.name} × ${p.state.stars.sets || 0}`, icon: iconUrl(st.icon_url), extra: "" } : null; }
    const e = p.state.equips?.[slot], it = e && itemById(kb, e.item);
    if (!it) return null;
    const n = Object.values(e.scrolls || {}).reduce((a, v) => a + (Number(v) || 0), 0);
    return { key: it.id + ":" + JSON.stringify(e.scrolls || {}), name: it.name, icon: iconUrl(it.icon_url), extra: n ? `+${n} scroll${n === 1 ? "" : "s"}` : "" };
  };
  const head = GRID.map(([, l]) => html`<th scope="col">${l}</th>`);
  const rows = plans.map((p, ri) => {
    const prev = ri > 1 ? plans[ri - 1] : plans[0];
    const one = (slot, tag) => {
      const c = cellOf(p, slot), was = cellOf(prev, slot), changed = ri > 0 && (c?.key !== was?.key);
      const cls = `bcell${changed ? " is-changed" : ""}${c ? "" : " is-empty"}`, label = `${p.label} ${slot}: ${c ? c.name : "nothing"}`;
      const inner = c ? html`${c.icon ? html`<img class="item-icon" src=${c.icon} alt="">` : ""}<b>${c.name}</b>${c.extra ? html`<small>${c.extra}</small>` : ""}` : "—";
      return tag === "td"
        ? html`<td class=${cls} data-row=${ri} data-slot=${slot} tabindex="0" role="button" aria-label=${label}>${inner}</td>`
        : html`<div class=${cls} data-row=${ri} data-slot=${slot} tabindex="0" role="button" aria-label=${label}>${inner}</div>`;
    };
    const cells = GRID.map(([slot]) => (slot !== "body" ? one(slot, "td") : p.state.equips?.overall ? one("overall", "td") : html`<td class="bpair">${one("top", "div")}${one("bottom", "div")}</td>`));
    const a = atk(p);
    const atkCells = ri === 0 ? html`<td class="num"><b>${fmt(num0(base.watk), 0)}</b></td><td class="num">—</td><td class="num">—</td>`
      : html`<td class="num"><b>${fmt(num0(p.end.watk), 0)}</b>${a.gain ? html` <small class=${a.gain > 0 ? "pos" : "neg"}>(${a.gain > 0 ? "+" : ""}${fmt(a.gain, 1)})</small>` : ""}</td><td class="num">${a.pct != null ? (a.pct >= 0 ? "+" : "") + pct(a.pct, 1) : "—"}</td><td class="num">${a.per != null ? meso(a.per) : "—"}</td>`;
    return html`<tr class=${ri === 0 ? "brow--now" : !sweep && p.m === 1 ? "brow--main" : ""}><th scope="row"><b>${p.label}</b>${sweep && ri ? "" : html`<small>${meso(p.budget)}</small>`}</th><td class="bdmg"><b>${fmt(p.end.avg, 1)}</b><small>${base.avg && ri ? (p.end.avg >= base.avg ? "+" : "") + pct((p.end.avg - base.avg) / base.avg, 0) : ""}</small></td>${atkCells}${cells}</tr>`;
  });
  const modeBar = html`<div class="seg" role="group" aria-label="Which budgets"><button type="button" class="seg__btn" data-plan-mode="sweep" aria-pressed=${String(sweep)}>Every budget, 1M to 100M</button><button type="button" class="seg__btn" data-plan-mode="mult" aria-pressed=${String(!sweep)}>0.5× to 5× my budget</button></div>`;
  // the page grows part by part (each tile is added when its numbers are ready); draw() keeps what is already there
  const parts = [bare("", html`${modeBar}<p class="small muted">From your character, the best next step again and again (most extra damage per meso), only pieces you can wear. Highlighted cells changed from the row above. <b>Click a cell</b> for the steps to get that piece. ${sweep ? "Every budget from 1M to 100M is worked out at once: no need to set one." : "Budget is set just above."} W.ATK: your weapon attack at that budget and what it adds; meso per +1 W.ATK is what was spent divided by the attack gained.</p>
      <div class="plan-chart-wrap">${chartSvg(pts, base.avg)}</div>
      <div class="table-wrap builder-wrap" style="--table-max:26rem"><table class="builder-grid"><thead><tr><th scope="col">Budget</th><th scope="col">Avg dmg</th><th scope="col" class="num">W.ATK</th><th scope="col" class="num">+% W.ATK</th><th scope="col" class="num" title="Mesos spent for each +1 W.ATK gained">🪙 / +1 W.ATK</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
      <div id="bdetail" class="bdetail"><p class="empty">Pick a cell to see how to get that piece.</p></div><div id="bdiff" class="bdiff"></div>`, { sub: `Now: ${fmt(base.avg, 1)} average damage, ${meso(base.cost.total)} worth of gear.` })];
  const show = () => draw(pageView(parts), host);
  fresh(pageView(parts), host);
  // replace or scroll, slot by slot: the best swap and the best extra scroll for each slot within your budget, side by side
  let bySlot = [];
  try {
    const all = (await suggestUpgradesAsync(kb, S, { budgetLeft: Math.max(0, S.budget - base.cost.total) || S.budget, limit: 2000, canWear: ctx.canWear }, pace)).suggestions;
    // every slot gets a row, also when nothing fits the budget there (so you see why it is missing)
    for (const [slot, label] of SLOTS) { if (slot === "overall" && !S.equips?.overall) continue; if ((slot === "top" || slot === "bottom") && S.equips?.overall) continue; const mine = all.filter((x) => (x.kind === "stars" ? "stars" : x.slot) === slot); const swap = mine.find((x) => x.kind === "item" || x.kind === "stars"), scr = mine.find((x) => x.kind === "scroll"), combo = mine.find((x) => x.kind === "combo"); bySlot.push({ label, swap, scr, combo, none: !(swap || scr || combo) }); }
    ALLWAYS = all;
  } catch (e) { if (e.message === "replaced") return; }
  const pv = pointValues(kb, S, computeBuild);
  parts.push(tileView("The numbers behind the plan", html`<p class="small muted">What +1 of each stat adds to your average damage right now, and the cheapest way the market sells that point (expected cost of one point = scroll price / (success chance x gain); a failed scroll still burns its slot). The builder always takes the step with the most extra damage per meso, one step at a time, so a point that is cheap but adds little is skipped for a dearer point that adds more.</p><div class="table-wrap"><table class="builder-grid"><thead><tr><th>Stat</th><th>Damage per +1</th><th>Cheapest scroll route</th><th>Meso per point</th><th>Damage per 1M meso</th></tr></thead><tbody>${pv.map((r) => html`<tr><th scope="row">${r.label}</th><td>${r.gain == null ? "—" : "+" + fmt(r.gain, 2)}</td><td>${r.best ? `${r.best.slot}: ${r.best.tier} ${Math.round(r.best.success * 100)}% (${meso(r.best.price)})` : "no worn piece with a free slot takes it: replace a piece instead"}</td><td>${r.best ? meso(r.best.cost) : "—"}</td><td>${r.perMeso != null ? fmt(r.perMeso, 2) : "—"}</td></tr>`)}</tbody></table></div>`));
  show();
  const cellS = (x) => (x ? html`${x.label.replace(/^(Swap|Add) [^:]+: /, "").slice(0, 46)}<br><small class="muted">${meso(x.cost)} · +${fmt(x.gain, 2)} dmg · ${fmt(x.perMillion, 1)} per 1M</small>${x.deltas ? html`<br><small class="muted">${deltaText(x.deltas)}</small>` : ""}` : "—");
  if (bySlot.length) {
    parts.push(tileView("Replace or scroll, slot by slot", html`<p class="small muted">For each slot, the best piece to swap in and the best scroll to add, within your budget. The higher "damage per 1M meso" wins; the builder takes the winners one after another, so a cheap small step is never skipped for a big one that is worse per meso.</p><div class="table-wrap"><table class="builder-grid"><thead><tr><th>Slot</th><th>Best swap</th><th>Best extra scroll</th><th>Buy and scroll to finish</th><th>Better per meso</th></tr></thead><tbody>${bySlot.map((r) => { const opts = [["swap", r.swap], ["scroll", r.scr], ["buy + scroll", r.combo]].filter(([, x]) => x); const best = opts.sort((a, b) => b[1].perMillion - a[1].perMillion)[0]; return r.none ? html`<tr><th scope="row">${r.label}</th><td colspan="4" class="muted small">Nothing within ${meso(Math.max(0, S.budget - base.cost.total) || S.budget)} adds damage here (no free slot, or no better piece on the market at that price).</td></tr>` : html`<tr><th scope="row">${r.label}</th><td>${cellS(r.swap)}</td><td>${cellS(r.scr)}</td><td>${cellS(r.combo)}</td><td><b>${best ? best[0] : ""}</b></td></tr>`; })}</tbody></table></div>`));
    show();
  }
  // the whole build searched at once: the most damage for your budget, and the cheapest way to each damage level
  try {
    await new Promise((r) => setTimeout(r, 0));
    const budget = S.budget > 0 ? S.budget : Math.max(base.cost.total, 1e6);
    const res = optimizeBuild(kb, S, { budget, canWear: ctx.canWear });
    if (res.best) {
      const b = res.best, gainPct = res.current.avg ? b.avg / res.current.avg - 1 : null;
      const slotName = (p) => SLOTS.find(([k]) => k === p.slot)?.[1] || p.slot;
      const pickRows = b.picks.map((p) => p.slot === "stars" ? html`<tr><td>Stars</td><td>${p.name} × ${p.sets} sets</td><td></td></tr>` : p.keep ? html`<tr><td>${slotName(p)}</td><td>${p.name} <span class="muted">(what you wear)</span></td><td>${scrollText(p)}</td></tr>` : html`<tr><td>${slotName(p)}</td><td>${p.name}</td><td>${scrollText(p)}</td></tr>`);
      const levels = [0.05, 0.1, 0.2, 0.35, 0.5].map((x) => ({ x, f: cheapestFor(res.frontier, res.current.avg * (1 + x)) })).filter((r) => r.f);
      const steps = [0.25, 0.5, 1, 2, 4].map((m) => { const cap = budget * m; const f = [...res.frontier].filter((q) => q.cost <= cap).pop(); return f ? { m, f } : null; }).filter(Boolean);
      parts.push(tileView("Best build for your budget (the whole build searched at once)", html`<p class="small muted">The suggestions above take the best next step again and again. This looks at every combination: any piece on the market (clean, pre-scrolled, finished) with scrolls of the best types, an overall instead of a top and a bottom, and the star sets, and keeps the build with the most damage that fits ${meso(budget)}. Gear you own and replace is sold (less the 3% fee). Scroll results are random: the damage shown is the average; "count on" is the damage you reach nine times in ten.</p>
        <div class="stat-chips"><span class="stat-chip"><small>now</small>${fmt(res.current.avg, 1)}</span><span class="stat-chip stat-chip--good"><small>best for ${meso(budget)}</small>${fmt(b.avg, 1)}${gainPct != null ? " (+" + pct(gainPct, 1) + ")" : ""}</span><span class="stat-chip"><small>count on (9 in 10)</small>${fmt(b.low, 1)}</span><span class="stat-chip"><small>cost</small>${meso(b.cost)}</span></div>
        <div class="table-wrap"><table class="sort-table"><thead><tr><th>Slot</th><th>Piece</th><th>Scrolls</th></tr></thead><tbody>${pickRows}</tbody></table></div>
        <h4>Best damage at other budgets</h4><div class="table-wrap"><table class="sort-table"><thead><tr><th class="num">Budget</th><th class="num">Spends</th><th class="num">Average damage</th><th class="num">Count on</th><th class="num">vs now</th></tr></thead><tbody>${steps.map((r) => html`<tr><td class="num">${meso(budget * r.m)}</td><td class="num">${meso(r.f.cost)}</td><td class="num">${fmt(r.f.avg, 1)}</td><td class="num">${fmt(r.f.low, 1)}</td><td class="num">${res.current.avg ? "+" + pct(r.f.avg / res.current.avg - 1, 1) : ""}</td></tr>`)}</tbody></table></div>
        <h4>Cheapest way to each damage level</h4><div class="table-wrap"><table class="sort-table"><thead><tr><th class="num">More damage</th><th class="num">Average damage</th><th class="num">Cheapest build costs</th></tr></thead><tbody>${levels.length ? levels.map((r) => html`<tr><td class="num">+${pct(r.x, 0)}</td><td class="num">${fmt(r.f.avg, 1)}</td><td class="num">${meso(r.f.cost)}</td></tr>`) : html`<tr><td colspan="3" class="muted">No build on the market reaches +5% from what you wear.</td></tr>`}</tbody></table></div>`));
      show();
    }
  } catch (e) { if (e.message === "replaced") return; }
  if (ALLWAYS.length) {
    const rankRows = (list) => list.map((x, i) => html`<tr><td class="num">${i + 1}</td><td>${x.label}</td><td class="num">${meso(x.cost)}</td><td class="num">+${fmt(x.gain, 2)}</td><td class="num">${x.gainPct != null ? "+" + pct(x.gainPct, 1) : ""}</td><td class="num">${fmt(x.perMillion, 1)}</td><td>${deltaText(x.deltas)}</td></tr>`);
    const head = html`<thead><tr><th class="num">#</th><th>Way</th><th class="num">Cost</th><th class="num">+Damage</th><th class="num">+%</th><th class="num">Per 1M meso</th><th>What changes</th></tr></thead>`;
    const byValue = [...ALLWAYS].sort((a, b) => b.perMillion - a.perMillion).slice(0, 25), byGain = [...ALLWAYS].sort((a, b) => b.gain - a.gain).slice(0, 25);
    parts.push(tileView("Every way to add damage", html`<p class="small muted">${ALLWAYS.length} ways checked for this character: swapping every piece the market lists (clean, pre-scrolled and finished, from the last 6 hours), one more scroll, using up all open slots, buying a piece and scrolling it to the end, and star sets. Costs are expected values: a failed scroll still costs its price and burns its slot. Every row is worked out with the character you filled in (W.ATK, LUK, DEX, STR, crit rate, crit damage, attack power).</p>
      <h4>Most damage per meso</h4><div class="table-wrap"><table class="sort-table">${head}<tbody>${rankRows(byValue)}</tbody></table></div>
      <h4>Most damage in total (within your budget)</h4><div class="table-wrap"><table class="sort-table">${head}<tbody>${rankRows(byGain)}</tbody></table></div>`));
    show();
  }
  host.onclick = (e) => {
    const mb = e.target.closest("[data-plan-mode]");
    if (mb) { S.planMode = mb.dataset.planMode; ctx.save?.(); renderPlanner(host, ctx).then(() => ctx.after?.()); return; }
    const td = e.target.closest(".bcell"); if (!td) return;
    host.querySelectorAll(".bcell.is-sel").forEach((x) => x.classList.remove("is-sel")); td.classList.add("is-sel");
    const p = plans[Number(td.dataset.row)], slot = td.dataset.slot, c = cellOf(p, slot);
    const mine = p.steps.filter((s) => (s.kind === "stars" ? "stars" : s.slot) === slot);
    const it = slot !== "stars" ? itemById(kb, p.state.equips?.[slot]?.item) : null;
    const lines = mine.length ? mine.map((s) => html`<li class="pstep"><span class="pstep__ico">${c?.icon ? html`<img class="item-icon" src=${c.icon} alt="">` : ""}</span><div class="pstep__main"><b>${s.label}</b><small>${howTo(kb, s, itemById)}</small></div><div class="pstep__nums"><span>${meso(s.cost)}</span><span class="pos">+${fmt(s.gain, 1)}</span></div></li>`) : html`<li class="small muted">${c ? "You already wear this piece: nothing to do for it at this budget." : "Nothing at this budget."}</li>`;
    $d(host.querySelector("#bdetail"), html`<h3>${c ? c.name : slot} · ${p.label} (${meso(p.budget)})</h3>${it ? html`<p class="small muted">${it.level != null ? "Level " + it.level + ". " : ""}${it.slots ? it.slots + " slots. " : ""}Price about ${meso(it.live?.usual ?? it.price)} (${it.live?.usual != null ? "cozy.markets usual price" : it.source || "workbook"}).</p>` : ""}${it?.listing ? html`<h4 class="small">Where to find it</h4>${listingInfoView(it.listing)}` : ""}<ol class="psteps">${lines}</ol>`);
    $d(host.querySelector("#bdiff"), gearDiffView(kb, S, p, { itemById, iconUrl }));
  };
}
const pageView = (parts) => html`${parts}`;
const $d = (el, t) => { if (el) draw(t, el); };

// Gear-set diff: for a plan at one budget, every slot that changes, what you had vs the change, the key stats, and the damage per 1M meso of the whole plan.
// Old and new pieces each show their own icon (a swapped piece never shows the other piece's picture).
const DIFF_STATS = [["watk", "W.ATK"], ["luk", "LUK"], ["dex", "DEX"], ["acc", "ACC"], ["critRate", "Crit rate"], ["critDmg", "Crit DMG"], ["slots", "Slots"]];
export function gearDiffView(kb, S0, p, { itemById, iconUrl }) {
  // the stats AFTER the planned scrolls (not the clean piece): base, your edits, plus what the scrolls add; slots = what is left
  const eff = (e, slot) => { const it = e?.item ? itemById(kb, e.item) : null; const base = { ...(it?.base || {}), ...(e?.override?.base || {}) }; if (it && e) { const fx = scrollEffect(kb, slot, e); if (fx.stat && fx.gain) base[fx.stat] = Math.round(((Number(base[fx.stat]) || 0) + fx.gain) * 1000) / 1000; } return { it, stats: { ...base, slots: it && e ? slotsLeft(kb, slot, e) ?? e?.override?.slots ?? it?.slots ?? null : null } }; };
  const rows = [];
  const slots = new Set([...Object.keys(S0.equips || {}), ...Object.keys(p.state?.equips || {})]);
  for (const slot of slots) {
    const a = eff(S0.equips?.[slot], slot), b = eff(p.state?.equips?.[slot], slot);
    if ((S0.equips?.[slot]?.item) === (p.state?.equips?.[slot]?.item) && JSON.stringify(S0.equips?.[slot]?.override || null) === JSON.stringify(p.state?.equips?.[slot]?.override || null) && JSON.stringify(S0.equips?.[slot]?.scrolls || {}) === JSON.stringify(p.state?.equips?.[slot]?.scrolls || {})) continue;
    const ico = (x) => (x.it?.icon_url ? html`<img class="item-icon" src=${iconUrl ? iconUrl(x.it.icon_url) : x.it.icon_url} alt="">` : "");
    const keys = DIFF_STATS.filter(([k]) => (a.stats[k] ?? 0) !== (b.stats[k] ?? 0) || a.stats[k] != null || b.stats[k] != null);
    rows.push(html`<tr><th>${kb.slot_labels?.[slot] || slot}</th><td>${ico(a)} ${a.it?.name || "nothing"}</td><td>${ico(b)} ${b.it?.name || "nothing"}</td><td>${keys.map(([k, l], i) => { const x = a.stats[k] ?? 0, y = b.stats[k] ?? 0; const d = y - x; return html`${i ? html`<br>` : ""}${l} ${x}→${y}${d ? html` <b class=${d > 0 ? "pos" : "neg"}>${d > 0 ? "+" : ""}${fmt(d, 2)}</b>` : ""}`; })}</td></tr>`);
  }
  const plan = p.steps.reduce((t, s) => ({ cost: t.cost + (s.cost || 0), gain: t.gain + (s.gain || 0) }), { cost: 0, gain: 0 });
  const perM = plan.cost > 0 ? plan.gain / (plan.cost / 1e6) : null;
  return html`<h4 class="small">What changes: gear set</h4>${rows.length ? html`<div class="table-wrap"><table class="sort-table"><thead><tr><th>Slot</th><th>You have</th><th>After the change</th><th>Key stats after scrolling</th></tr></thead><tbody>${rows}</tbody></table></div>` : html`<p class="small muted">No piece changes in this plan.</p>`}<p class="small">Whole plan: ${meso(plan.cost)} for +${fmt(plan.gain, 1)} damage${perM != null ? ` · ${fmt(perM, 2)} damage per 1M meso` : ""}.</p>`;
}
