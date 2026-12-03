// The builder: for a budget (and 0.5x, 2x, 3x, 5x of it) which pieces to change, in which order, and how to get each one.
// Greedy by damage per meso from your current build; every step is a real item swap or scroll with its price and source.
import { esc, fmt, meso, pct, tile } from "./ui.mjs";

const clone = (o) => JSON.parse(JSON.stringify(o));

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
    steps.push({ label: top.label, cost: top.cost, gain: top.gain, kind: top.kind, slot: top.slot, item: top.item, star: top.star, stat: top.stat, tier: top.tier });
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
  if (step.kind === "scroll") return `Apply one ${step.tier} ${step.stat} scroll (price in the label). Do the risky scrolls first, so a failure stops you early.`;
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
  return `<svg class="plan-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Average damage per star throw for each budget">
    ${gridY.map((v) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="grid"/><text x="${pad.l - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${Math.round(v)}</text>`).join("")}
    ${gridX.map((v) => `<text x="${X(v).toFixed(1)}" y="${H - 8}" text-anchor="middle">${meso(v)}</text>`).join("")}
    <path d="${area}" class="area"/><path d="${path}" class="line"/>
    ${points.map((p) => `<circle cx="${X(p.budget).toFixed(1)}" cy="${Y(p.avg).toFixed(1)}" r="3.5" class="dot"><title>${meso(p.budget)}: ${fmt(p.avg, 1)} damage</title></circle>`).join("")}
  </svg>`;
}

/** Render the builder under the character page. */
export function renderPlanner(host, ctx) {
  const { kb, S, suggestUpgrades, computeBuild, canWear, itemById, iconUrl } = ctx;
  const base = computeBuild(kb, S);
  const mults = [0.5, 1, 2, 3, 5];
  const plans = mults.map((m) => ({ m, ...planFor({ kb, state: S, budget: S.budget * m, suggestUpgrades, computeBuild, canWear }) }));
  const N = 10, pts = [];
  for (let i = 1; i <= N; i++) { const bud = (S.budget * 5 * i) / N; const p = planFor({ kb, state: S, budget: bud, suggestUpgrades, computeBuild, canWear, maxSteps: 40 }); pts.push({ budget: bud, avg: p.end.avg }); }
  const stepRow = (s) => {
    const it = s.item ? itemById(kb, s.item) : s.slot ? itemById(kb, S.equips[s.slot]?.item) : null;
    const star = s.star ? kb.stars.find((x) => x.id === s.star) : null;
    const ico = iconUrl((it || star)?.icon_url);
    return `<li class="pstep"><span class="pstep__ico">${ico ? `<img class="item-icon" src="${esc(ico)}" alt="">` : ""}</span><div class="pstep__main"><b>${esc(s.label)}</b><small>${esc(howTo(kb, s, itemById))}</small></div><div class="pstep__nums"><span>${meso(s.cost)}</span><span class="pos">+${fmt(s.gain, 1)}</span></div></li>`;
  };
  const card = (p) => `<article class="pcard${p.m === 1 ? " is-main" : ""}"><header class="pcard__head"><h3>${p.m}× budget</h3><span class="pcard__bud">${meso(p.budget)}</span></header>
      <div class="pcard__kpis"><div><b>${fmt(p.end.avg, 1)}</b><small>avg damage${base.avg ? ` (${p.end.avg >= base.avg ? "+" : ""}${pct((p.end.avg - base.avg) / base.avg, 0)})` : ""}</small></div><div><b>${meso(p.spent)}</b><small>spent in total</small></div><div><b>${p.steps.length}</b><small>steps</small></div></div>
      ${p.steps.length ? `<ol class="psteps">${p.steps.map(stepRow).join("")}</ol>` : `<p class="empty">Nothing affordable adds damage at this budget.</p>`}</article>`;
  host.innerHTML = tile("Builder: what to buy for your budget", `<p class="small muted">From your current character, the best next step again and again (most extra damage per meso), only items you can wear at your level and stats. Change the budget in the Budget box on the right; the graph shows how much damage each budget buys.</p>
      <div class="plan-chart-wrap">${chartSvg(pts, base.avg)}</div>
      <div class="pcards">${plans.map(card).join("")}</div>`, { sub: `Now: ${fmt(base.avg, 1)} average damage, ${meso(base.cost.total)} worth of gear.` });
}
