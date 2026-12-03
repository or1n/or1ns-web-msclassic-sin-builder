// Market export analysis (pure functions, no DOM). Input: rows from the Chrome export (see extension/).
// Each row: { price, watk, slots, maxSlots }. Rows with no W.Att or no price are dropped, as are "absurd" prices:
// anything under 10% of the median of its own W.Att group (fake or accidental listings you cannot buy).
// Output counts are LISTINGS. The export has no sold flag, so a "sale" count needs a sales feed or the sold column.

export function parseLogicCsv(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const header = lines.shift().split(",");
  const idx = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
  const rows = [];
  for (const line of lines) {
    // Logical_Stats is quoted and holds no commas; split the rest by commas.
    const m = /^([^,]*),"([^"]*)",(.*)$/.exec(line);
    if (!m) continue;
    const price = Number(m[1]);
    const stats = m[2];
    const rest = m[3].split(",");
    const watk = Number(rest[idx.Raw_Attack - 2] ?? rest[1]);
    const slotsRemaining = Number(rest[idx.Slots_Remaining - 2] ?? rest[2]);
    const slots = /Slots: (\d+)\/(\d+)/.exec(stats);
    rows.push({
      price,
      watk,
      slots: slots ? Number(slots[1]) : slotsRemaining,
      maxSlots: slots ? Number(slots[2]) : 7,
    });
  }
  return rows;
}

export function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function quantile(nums, q) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

// Drops rows with no price, no W.Att, or a price under `floor` of their W.Att group median.
export function cleanRows(rows, floor = 0.1) {
  const usable = rows.filter((r) => Number.isFinite(r.price) && r.price > 0 && r.watk > 0);
  const byWatk = new Map();
  for (const r of usable) {
    if (!byWatk.has(r.watk)) byWatk.set(r.watk, []);
    byWatk.get(r.watk).push(r.price);
  }
  const kept = [];
  const dropped = { noStats: rows.length - usable.length, absurd: 0 };
  for (const r of usable) {
    const med = median(byWatk.get(r.watk));
    if (r.price < med * floor) { dropped.absurd++; continue; }
    kept.push({ ...r, type: r.slots >= r.maxSlots ? "Clean" : "Scrolled" });
  }
  return { kept, dropped };
}

// Summary per W.Att and type: count, min, p25, median, p75, max.
export function summarize(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.type}|${r.watk}`;
    if (!groups.has(key)) groups.set(key, { type: r.type, watk: r.watk, prices: [], slotsLeft: [] });
    const g = groups.get(key);
    g.prices.push(r.price);
    if (r.type === "Scrolled") g.slotsLeft.push(r.slots);
  }
  return [...groups.values()].map((g) => ({
    type: g.type,
    watk: g.watk,
    listings: g.prices.length,
    min: Math.min(...g.prices),
    p25: quantile(g.prices, 0.25),
    median: median(g.prices),
    p75: quantile(g.prices, 0.75),
    max: Math.max(...g.prices),
    slotsLeftMedian: g.slotsLeft.length ? median(g.slotsLeft) : null,
  })).sort((a, b) => a.type.localeCompare(b.type) || a.watk - b.watk);
}

// How much data is behind a number. The thresholds are the user's rule: 1 in 1 day, 7 in 7 days, 30 in 30 days.
export function confidence(listings, windowDays) {
  const need = { 1: 1, 7: 7, 30: 30 }[windowDays];
  if (!need) throw new RangeError("windowDays must be 1, 7 or 30");
  return listings >= need ? "enough" : "too few";
}
