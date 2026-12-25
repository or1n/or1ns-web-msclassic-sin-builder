// "Every way to add damage": slot by slot, from the hub's market data (clean variants, sold prices) and the build's own damage formula.
// The maths is the hub's (formulas/sin/ranking.mjs); this only gathers the inputs and draws the table.
import { hub, hubPost } from "/shared/js/hub.mjs";
import { fmt, meso } from "/shared/js/bento.mjs";
import { html, nothing, repeat, draw } from "/shared/js/view.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { errorBanner } from "/shared/js/data-states.mjs";

// no own cache (the hub client's short one is enough): a failed read is asked again next time
const books = (id) => hub(`/api/variants?item_id=${id}`, { ttl: 30000 }).then((d) => d.books || {}).catch(() => ({}));
let RUN = 0;

/** host: element; budgetLeft: mesos still free; ask(want): one call to the hub for this build (want: waysPick, ways). */
export async function renderWays(host, { budgetLeft, ask }) {   // every item this character can wear in a slot is priced (the hub does the maths: POST /api/sin/state)
  host.onclick = async (e) => {
    const g = e.target.closest("[data-gone]");
    if (g) { g.disabled = true; await hubPost("/api/listing-flags", { item_id: Number(g.dataset.item), sig: g.dataset.gone, price: Number(g.dataset.price), reason: "unavailable" }); const out = g.closest(".asks-now"), a = ASKS.get(out); if (a) { a.match = a.match.filter((l) => l.sig !== g.dataset.gone); drawAsks(out); } return; }   /* gone: never offered again */
    const b = e.target.closest("[data-asks]"); if (b) showAsks(b);
  };
  draw(html`<p class="small muted">Pricing every way to add damage from the hub's market data…</p>`, host);
  let ways, plan;
  const my = ++RUN;
  try {
    // 1. which pieces this character can wear per slot (the hub decides), 2. each piece's market book from the hub, 3. the hub prices every way
    const ids = [...new Set(Object.values((await ask({ waysPick: true })).waysPick || {}).flat())];
    const got = await Promise.all(ids.map(async (id) => [id, await books(id)]));
    const R = (await ask({ ways: { budgetLeft: Math.max(0, budgetLeft), books: Object.fromEntries(got) } })).ways;
    ways = R.rows; plan = R.plan;
  } catch (e) { if (my === RUN && e?.name !== "AbortError") draw(errorBanner({ message: "The hub could not price the ways", error: e }), host); return; }
  if (my !== RUN) return;
  const cols = [
    { key: "slot", label: "Slot" }, { key: "kind", label: "Way" },
    { key: "what", label: "What", cell: (w) => html`${w.what}${w.note ? html`<br><span class="small muted">${w.note}</span>` : nothing}${w.hubId && w.want ? html`<br><button type="button" class="btn btn--sm btn--ghost" data-asks=${w.hubId} data-stat=${w.want.stat} data-value=${w.want.value} data-slots=${w.want.slots ?? ""}>Listed now</button><div class="asks-now"></div>` : nothing}` },
    { key: "damage", label: "+ avg damage", num: true, cell: (w) => fmt(w.damage, 0) },
    { key: "cost", label: "Net cost", num: true, title: "Buy price and expected scroll spend, less what you get back for the piece it replaces", cell: (w) => meso(w.cost) },
    { key: "perM", label: "Damage per 1M", num: true, cell: (w) => (w.free ? "free" : fmt(w.perM, 1)) },
  ];
  const steps = plan.order.map((w, k) => html`${k ? "; " : ""}${k + 1}. ${w.what}${plan.dependsOn[k] ? html` <span class="muted">(only after the steps before it: alone it drops a stat under what your gear needs)</span>` : nothing}`);
  draw(html`<p class="small">With ${meso(budgetLeft)} left: ${plan.count ? html`${steps}, for about +${fmt(plan.damage, 0)} average damage (${meso(plan.spent)}).` : "nothing on the market adds damage within it."}</p>
    ${tableView({ columns: cols, rows: ways, sort: { key: "perM", dir: -1 }, empty: "No way found: scan the slots' items on cozy.markets first." })}
    <p class="small muted">“Listed now” shows who sells exactly that roll right now. Damage: this build's own formula. Prices: clean asks and sales of the last 30 days (hub), scroll prices from the market; chaos counts the item it can destroy. Bargains: listed at least 15% under what that exact roll sold for (3+ sales).</p>`, host);
}
const ago = (t) => { const h = (Date.now() - Date.parse(t)) / 36e5; return !Number.isFinite(h) ? "" : h < 1 ? Math.round(h * 60) + " min ago" : h < 48 ? Math.round(h) + " h ago" : Math.round(h / 24) + " days ago"; };
// the asks shown under each "Listed now" button: kept per output box, so "Gone" redraws the list without that listing
const ASKS = new WeakMap();
function drawAsks(out) {
  const a = ASKS.get(out); if (!a) return;
  const { match, scanAt, id } = a;
  draw(match.length ? html`<ul class="small asks-list">${repeat(match, (l) => l.sig, (l) => html`<li>${meso(l.price)} · ${l.shop || "shop ?"} · Ch ${l.channel ?? "?"}${l.room != null ? " room " + l.room : ""} · ${ago(l.listed_at)} <button type="button" class="btn btn--sm btn--ghost" data-gone=${l.sig} data-item=${id} data-price=${l.price} title="Not there any more: never offer this listing again">Gone</button></li>`)}</ul><span class="small muted">From the scan of ${ago(scanAt)}.</span>`
    : html`<span class="small muted">No listing with exactly this roll in the latest scan (${ago(scanAt)}). Scan the item again to check.</span>`, out);
}
// "Listed now": the asks of the item's latest scan with exactly that roll (and those slots, when the listing shows them), cheapest first
async function showAsks(btn) {
  const out = btn.nextElementSibling, { asks: id, stat, value, slots } = btn.dataset;
  draw(html`<span class="small muted">Reading the listings…</span>`, out);
  try {
    const r = await hub(`/api/listings?item_id=${id}`, { ttl: 0 }), key = stat === "critDmg" ? "critDamage" : stat;
    const match = (r.listings || []).filter((l) => { const st = l.stats?.st || l.stats || {}, v = Number(st[key] ?? st[stat] ?? 0), sl = l.slots ?? l.stats?.sl; return Math.abs(v - Number(value)) < 0.01 && (slots === "" || sl == null || Number(sl) === Number(slots)); }).sort((a, b) => a.price - b.price).slice(0, 8);
    ASKS.set(out, { match, scanAt: r.scan?.captured_at, id });
    drawAsks(out);
  } catch (e) { draw(errorBanner({ message: "Could not read the listings", error: e }), out); }
}
