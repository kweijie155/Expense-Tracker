// The donut in By category.
import { CAT_COLOR, catName } from '../domain/categories.js';
import { donutArcs, inkOn } from '../domain/chart-math.js';
import { compactWhole } from '../domain/money.js';
import { plural } from '../domain/text.js';
import { state, sym, whole } from '../state.js';
import { els, h, sv } from '../ui/dom.js';
import { monthLong, monthShort, scopeName, shareText } from '../ui/format.js';
import { soften, tween } from '../ui/motion.js';
import { eased, entrance } from '../ui/opening.js';

const R0 = 62;
const R1 = 92;
const LIFT = 4; // how far the picked slice stands out
const polar = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};
const slicePath = (r0, r1, a0, a1) => {
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${polar(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${polar(r1, a1)} L${polar(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${polar(r0, a0)} Z`;
};
const ringPath = (r0, r1) => `M${100 - r1} 100 a${r1} ${r1} 0 1 0 ${2 * r1} 0 a${r1} ${r1} 0 1 0 ${-2 * r1} 0 Z M${100 - r0} 100 a${r0} ${r0} 0 1 1 ${2 * r0} 0 a${r0} ${r0} 0 1 1 ${-2 * r0} 0 Z`;

// The drawing stays, and its slices are moved: each knows its category, where it is now and where it is going.
const svg = sv('svg', { viewBox: '-4 -4 208 208', class: 'donut', 'aria-hidden': 'true', focusable: 'false' });
const labels = sv('g', { class: 'slice-labels' });
svg.append(sv('path', { d: ringPath(R0, R1), class: 'ring-track', 'fill-rule': 'evenodd' }), labels);
const center = h('div', { class: 'donut-center' }, h('span', { class: 'donut-kicker' }), h('span', { class: 'donut-value' }), h('span', { class: 'donut-sub' }));
els.donutWrap.replaceChildren(svg, center);
const slices = new Map();
// upTo: how far round the opening sweep has come.
function paintSlice(s, upTo = 360) {
  const a0 = Math.min(s.a0, upTo);
  const a1 = Math.min(s.a1, upTo);
  s.el.setAttribute('d', a1 - a0 < 0.05 ? '' : a1 - a0 > 359.9 ? ringPath(R0, s.r1) : slicePath(R0, s.r1, a0, a1));
}

let donutSum = null;
let donutKey = '';
// On opening, one sweep goes round while the total counts up.
const donutIn = entrance(els.catCard, {
  ms: 1200,
  watch: els.donutWrap,
  threshold: 0.3,
  paint: (t) => {
    const part = eased(t, 0, 1000);
    for (const s of slices.values()) paintSlice(s, 360 * part);
    if (donutSum) setCenter(state.filter, part);
  },
});
export function renderDonut(sum) {
  const arcs = donutArcs(sum.rows);
  const focus = arcs.some((a) => a.cat === state.filter) ? state.filter : null;
  svg.classList.toggle('is-dimmed', Boolean(focus));
  svg.classList.toggle('is-empty', !arcs.length);
  const to = new Map(arcs.map((a) => [a.cat, { a0: a.a0, a1: a.a1, r1: a.cat === focus && !a.full ? R1 + LIFT : R1 }]));
  // Each slice goes from where it is to its new place. A new one opens up there, one that is gone closes where it was.
  const moves = [];
  for (const [cat, end] of to) {
    let s = slices.get(cat);
    if (!s) {
      const mid = (end.a0 + end.a1) / 2;
      s = { a0: mid, a1: mid, r1: R1, el: sv('path', { fill: CAT_COLOR[cat], 'fill-rule': 'evenodd', class: 'slice', 'data-cat': cat }) };
      slices.set(cat, s);
      labels.before(s.el);
    }
    s.el.classList.toggle('is-on', cat === focus);
    moves.push({ s, from: { a0: s.a0, a1: s.a1, r1: s.r1 }, end });
  }
  for (const [cat, s] of slices) {
    if (to.has(cat)) continue;
    const mid = (s.a0 + s.a1) / 2;
    moves.push({ s, from: { a0: s.a0, a1: s.a1, r1: s.r1 }, end: { a0: mid, a1: mid, r1: s.r1 }, gone: cat });
  }
  const key = [...to].map(([cat, e]) => `${cat} ${e.a0} ${e.a1} ${e.r1}`).join('|');
  const same = key === donutKey; // drawn again as it was: whatever is still moving goes on
  if (!same) tween(svg, (p) => {
    for (const { s, from, end, gone } of moves) {
      for (const k of ['a0', 'a1', 'r1']) s[k] = p === 1 ? end[k] : from[k] + (end[k] - from[k]) * p;
      paintSlice(s);
      if (gone && p === 1) {
        s.el.remove();
        slices.delete(gone);
      }
    }
  }, donutKey && donutIn.idle ? 560 : 0);
  donutKey = key;
  // Shares on the slices big enough to hold them, so the chart reads without matching colours.
  labels.replaceChildren();
  labels.classList.toggle('is-late', !same);
  for (const a of arcs) {
    const row = sum.rows.find((r) => r.cat === a.cat);
    if (a.full || row.share < 0.1) continue;
    const rm = (R0 + (a.cat === focus ? R1 + LIFT : R1)) / 2;
    const [x, y] = polar(rm, a.mid).split(' ');
    const t = sv('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: `slice-label${a.cat === focus ? ' is-on' : ''}`, fill: inkOn(CAT_COLOR[a.cat]) });
    t.textContent = shareText(row.share);
    labels.append(t);
  }
  const of = scopeName(state.catScope);
  els.donutWrap.setAttribute('aria-label', sum.rows.length ? `${of} in ${monthLong(state.view)} by category: ${sum.rows.map((r) => `${catName(r.cat)} ${shareText(r.share)}`).join(', ')}.` : `${of} in ${monthLong(state.view)}: nothing yet.`);
  donutSum = sum;
  const said = center.textContent;
  setCenter(focus);
  donutIn.redrawn();
  if (said && said !== center.textContent && donutIn.idle) soften(center);
}
// The middle shows the total, or the slice or row being touched. part: how much of it has been counted.
export function setCenter(cat, part = 1) {
  if (!donutSum) return;
  const [kicker, value, sub] = center.children;
  const row = cat ? donutSum.rows.find((r) => r.cat === cat) : null;
  const big = (c) => {
    const w = whole(c);
    return w.length > 9 ? `${sym()}${compactWhole(c)}` : w;
  };
  if (row) {
    kicker.textContent = catName(row.cat);
    value.textContent = big(row.cents * part);
    sub.textContent = `${shareText(row.share)} · ${plural(row.count, 'entry', 'entries')}`;
  } else {
    kicker.textContent = `${state.catScope === 'everything' ? 'Everything' : state.catScope === 'all' ? 'With bills' : 'Everyday'} · ${monthShort(state.view)}`;
    value.textContent = big(donutSum.total * part);
    sub.textContent = donutSum.total ? plural(donutSum.count, 'entry', 'entries') : 'Nothing yet';
  }
}
