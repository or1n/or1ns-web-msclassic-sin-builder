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
  if (step.kind === "scroll") return `Apply "${step.scrollName || step.tier + " " + step.stat + " scroll"}". Do the risky scrolls first, so a failure stops you early.`;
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

const SLOTS = [["hat", "Hat"], ["earring", "Earring"], ["overall", "Overall"], ["top", "Top"], ["bottom", "Bottom"], ["cape", "Cape"], ["gloves", "Gloves"], ["shoes", "Shoes"], ["claw", "Claw"], ["stars", "Stars"]];

/** Render the builder: columns = pieces, rows = budgets, click a cell for the steps to get that piece. */
export function renderPlanner(host, ctx) {
  const { kb, S, suggestUpgrades, computeBuild, canWear, itemById, iconUrl } = ctx;
  const base = computeBuild(kb, S);
  const mults = [0.5, 1, 2, 3, 5];
  const plans = [{ m: 0, label: "Now", budget: base.cost.total, end: base, state: S, steps: [], spent: base.cost.total }, ...mults.map((m) => ({ m, label: m + "× budget", ...planFor({ kb, state: S, budget: S.budget * m, suggestUpgrades, computeBuild, canWear }) }))];
  const N = 10, pts = [];
  for (let i = 1; i <= N; i++) { const bud = (S.budget * 5 * i) / N; const p = planFor({ kb, state: S, budget: bud, suggestUpgrades, computeBuild, canWear, maxSteps: 40 }); pts.push({ budget: bud, avg: p.end.avg }); }
  const cellOf = (p, slot) => {
    if (slot === "stars") { const st = kb.stars.find((x) => x.id === p.state.stars?.id); return st ? { key: st.id + ":" + (p.state.stars.sets || 0), name: `${st.name} × ${p.state.stars.sets || 0}`, icon: iconUrl(st.icon_url), extra: "" } : null; }
    const e = p.state.equips?.[slot], it = e && itemById(kb, e.item);
    if (!it) return null;
    const n = Object.values(e.scrolls || {}).reduce((a, v) => a + (Number(v) || 0), 0);
    return { key: it.id + ":" + JSON.stringify(e.scrolls || {}), name: it.name, icon: iconUrl(it.icon_url), extra: n ? `+${n} scroll${n === 1 ? "" : "s"}` : "" };
  };
  const head = SLOTS.map(([, l]) => `<th scope="col">${l}</th>`).join("");
  const rows = plans.map((p, ri) => {
    const prev = ri > 1 ? plans[ri - 1] : plans[0];
    const cells = SLOTS.map(([slot]) => {
      const c = cellOf(p, slot), was = cellOf(prev, slot), changed = ri > 0 && (c?.key !== was?.key);
      return `<td class="bcell${changed ? " is-changed" : ""}${c ? "" : " is-empty"}" data-row="${ri}" data-slot="${slot}" tabindex="0" role="button" aria-label="${p.label} ${slot}: ${c ? c.name : "nothing"}">${c ? `${c.icon ? `<img class="item-icon" src="${esc(c.icon)}" alt="">` : ""}<b>${esc(c.name)}</b>${c.extra ? `<small>${esc(c.extra)}</small>` : ""}` : "—"}</td>`;
    }).join("");
    return `<tr class="${ri === 0 ? "brow--now" : p.m === 1 ? "brow--main" : ""}"><th scope="row"><b>${esc(p.label)}</b><small>${meso(p.budget)}</small></th><td class="bdmg"><b>${fmt(p.end.avg, 1)}</b><small>${base.avg && ri ? (p.end.avg >= base.avg ? "+" : "") + pct((p.end.avg - base.avg) / base.avg, 0) : ""}</small></td>${cells}</tr>`;
  }).join("");
  host.innerHTML = tile("Builder: what to wear at each budget", `<p class="small muted">From your character, the best next step again and again (most extra damage per meso), only pieces you can wear. Highlighted cells changed from the row above. <b>Click a cell</b> for the steps to get that piece. Budget is set in the Budget box on the right.</p>
      <div class="plan-chart-wrap">${chartSvg(pts, base.avg)}</div>
      <div class="table-wrap"><table class="builder-grid"><thead><tr><th scope="col">Budget</th><th scope="col">Avg dmg</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>
      <div id="bdetail" class="bdetail"><p class="empty">Pick a cell to see how to get that piece.</p></div>`, { sub: `Now: ${fmt(base.avg, 1)} average damage, ${meso(base.cost.total)} worth of gear.` });
  host.onclick = (e) => {
    const td = e.target.closest(".bcell"); if (!td) return;
    host.querySelectorAll(".bcell.is-sel").forEach((x) => x.classList.remove("is-sel")); td.classList.add("is-sel");
    const p = plans[Number(td.dataset.row)], slot = td.dataset.slot, c = cellOf(p, slot);
    const mine = p.steps.filter((s) => (s.kind === "stars" ? "stars" : s.slot) === slot);
    const it = slot !== "stars" ? itemById(kb, p.state.equips?.[slot]?.item) : null;
    const lines = mine.length ? mine.map((s) => `<li class="pstep"><span class="pstep__ico">${c?.icon ? `<img class="item-icon" src="${esc(c.icon)}" alt="">` : ""}</span><div class="pstep__main"><b>${esc(s.label)}</b><small>${esc(howTo(kb, s, itemById))}</small></div><div class="pstep__nums"><span>${meso(s.cost)}</span><span class="pos">+${fmt(s.gain, 1)}</span></div></li>`).join("") : `<li class="small muted">${c ? "You already wear this piece: nothing to do for it at this budget." : "Nothing at this budget."}</li>`;
    $d(host.querySelector("#bdetail"), `<h3>${esc(c ? c.name : slot)} · ${esc(p.label)} (${meso(p.budget)})</h3>${it ? `<p class="small muted">${it.level != null ? "Level " + it.level + ". " : ""}${it.slots ? it.slots + " slots. " : ""}Price about ${meso(it.live?.usual ?? it.price)} (${esc(it.live?.usual != null ? "cozy.markets usual price" : it.source || "workbook")}).</p>` : ""}<ol class="psteps">${lines}</ol>`);
  };
}
const $d = (el, html) => { if (el) el.innerHTML = html; };
