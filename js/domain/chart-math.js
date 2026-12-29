// Numbers behind the charts: donut arcs, heatmap steps, smooth lines and readable label ink.

// Slices of a ring in degrees, clockwise from 12 o'clock, in the order given, with a small gap between neighbours.
export function donutArcs(rows, gap = 1.5) {
  const live = rows.filter((r) => r.cents > 0);
  const sum = live.reduce((s, r) => s + r.cents, 0);
  if (!sum) return [];
  if (live.length === 1) return [{ cat: live[0].cat, a0: 0, a1: 360, mid: 0, full: true }];
  let at = 0;
  return live.map((r) => {
    const span = (r.cents / sum) * 360;
    const pad = Math.min(gap / 2, span / 4);
    const arc = { cat: r.cat, a0: at + pad, a1: at + span - pad, mid: at + span / 2, full: false };
    at += span;
    return arc;
  });
}

// Calendar heatmap: 0 for a day with nothing spent, then 1-4. With a budget the steps are half a day's worth,
// a day's worth and two days' worth of it. Without one they split the different daily amounts into four even
// groups, so a single huge day (the rent) doesn't flatten all the others into the first step.
export function heatLevels(daily, budget, dim) {
  const max = Math.max(0, ...daily);
  const unit = budget > 0 ? budget / dim : null;
  const cuts = unit ? [unit / 2, unit, unit * 2] : quarterCuts(daily) || [max / 4, max / 2, (max * 3) / 4];
  const r = cuts.map((c) => Math.round(c));
  const levels = daily.map((c) => (c <= 0 ? 0 : c <= r[0] ? 1 : c <= r[1] ? 2 : c <= r[2] ? 3 : 4));
  return { cuts: r, levels };
}
// The quarter marks of the different amounts, rounded to one figure where that still tells the steps apart.
function quarterCuts(daily) {
  const v = [...new Set(daily.filter((c) => c > 0))].sort((a, b) => a - b);
  if (v.length < 4) return null;
  const at = (q) => {
    const i = (v.length - 1) * q;
    const lo = Math.floor(i);
    return v[lo] + ((v[lo + 1] ?? v[lo]) - v[lo]) * (i - lo);
  };
  const raw = [at(0.25), at(0.5), at(0.75)];
  const neat = raw.map((c) => {
    const p = 10 ** Math.floor(Math.log10(c));
    return Math.round(c / p) * p;
  });
  const climbs = (c) => c[0] < c[1] && c[1] < c[2] && c[2] < v[v.length - 1] && c[0] >= v[0];
  return climbs(neat) ? neat : raw;
}

// A smooth line through every point, given as its pieces: from, two handles, to. It never swings past a point: level where
// the points are level, and never down on the way up (monotone cubic, after Fritsch and Carlson).
export function curve(pts) {
  const n = pts.length - 1;
  if (n < 1) return [];
  const w = Array.from({ length: n }, (_, i) => pts[i + 1][0] - pts[i][0]);
  const m = w.map((dx, i) => (pts[i + 1][1] - pts[i][1]) / dx);
  const lean = pts.map((_, i) => {
    if (i === 0) return m[0];
    if (i === n) return m[n - 1];
    if (m[i - 1] * m[i] <= 0) return 0;
    return (3 * (w[i - 1] + w[i])) / ((2 * w[i] + w[i - 1]) / m[i - 1] + (w[i] + 2 * w[i - 1]) / m[i]);
  });
  return w.map((dx, i) => {
    const [a, b] = [pts[i], pts[i + 1]];
    return [a, [a[0] + dx / 3, a[1] + (lean[i] * dx) / 3], [b[0] - dx / 3, b[1] - (lean[i + 1] * dx) / 3], b];
  });
}
// The same line, walked the other way.
export const backwards = (pieces) => pieces.map(([a, b, c, d]) => [d, c, b, a]).reverse();
// As the d of a path. start: 'L' goes on from the path before it.
export function pathOf(pieces, start = 'M') {
  const at = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
  return pieces.length ? `${start}${at(pieces[0][0])}${pieces.map(([, b, c, d]) => `C${at(b)} ${at(c)} ${at(d)}`).join('')}` : '';
}

// White or near-black, whichever reads better on the fill.
export function inkOn(hex) {
  const ch = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0533 ? '#ffffff' : '#0b0b0b';
}
