// The donut in By category.
import { CAT_COLOR, catName } from '../domain/categories.js';
import { donutArcs, inkOn } from '../domain/chart-math.js';
import { compactWhole } from '../domain/money.js';
import { plural } from '../domain/text.js';
import { state, sym, whole } from '../state.js';
import { els, h, sv } from '../ui/dom.js';
import { monthLong, monthShort, scopeName, shareText } from '../ui/format.js';

const polar = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};
const slicePath = (r0, r1, a0, a1) => {
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${polar(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${polar(r1, a1)} L${polar(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${polar(r0, a0)} Z`;
};
const ringPath = (r0, r1) => `M${100 - r1} 100 a${r1} ${r1} 0 1 0 ${2 * r1} 0 a${r1} ${r1} 0 1 0 ${-2 * r1} 0 Z M${100 - r0} 100 a${r0} ${r0} 0 1 1 ${2 * r0} 0 a${r0} ${r0} 0 1 1 ${-2 * r0} 0 Z`;
let donutSum = null;
export function renderDonut(sum) {
  const R0 = 62;
  const R1 = 92;
  const arcs = donutArcs(sum.rows);
  const focus = arcs.some((a) => a.cat === state.filter) ? state.filter : null;
  const svg = sv('svg', { viewBox: '-4 -4 208 208', class: `donut${focus ? ' is-dimmed' : ''}`, 'aria-hidden': 'true', focusable: 'false' });
  if (!arcs.length) svg.append(sv('path', { d: ringPath(R0, R1), class: 'ring-track', 'fill-rule': 'evenodd' }));
  for (const a of arcs) {
    const on = a.cat === focus;
    const r1 = on && !a.full ? R1 + 4 : R1;
    svg.append(sv('path', { d: a.full ? ringPath(R0, r1) : slicePath(R0, r1, a.a0, a.a1), fill: CAT_COLOR[a.cat], 'fill-rule': 'evenodd', class: `slice${on ? ' is-on' : ''}`, 'data-cat': a.cat }));
  }
  // Shares on the slices big enough to hold them, so the chart reads without matching colours.
  for (const a of arcs) {
    const row = sum.rows.find((r) => r.cat === a.cat);
    if (a.full || row.share < 0.1) continue;
    const rm = (R0 + (a.cat === focus ? R1 + 4 : R1)) / 2;
    const [x, y] = polar(rm, a.mid).split(' ');
    const t = sv('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: `slice-label${a.cat === focus ? ' is-on' : ''}`, fill: inkOn(CAT_COLOR[a.cat]) });
    t.textContent = shareText(row.share);
    svg.append(t);
  }
  const center = h('div', { class: 'donut-center' }, h('span', { class: 'donut-kicker' }), h('span', { class: 'donut-value' }), h('span', { class: 'donut-sub' }));
  els.donutWrap.replaceChildren(svg, center);
  const of = scopeName(state.catScope);
  els.donutWrap.setAttribute('aria-label', sum.rows.length ? `${of} in ${monthLong(state.view)} by category: ${sum.rows.map((r) => `${catName(r.cat)} ${shareText(r.share)}`).join(', ')}.` : `${of} in ${monthLong(state.view)}: nothing yet.`);
  donutSum = sum;
  setCenter(focus);
}
// The middle shows the total, or the slice or row being touched.
export function setCenter(cat) {
  if (!donutSum) return;
  const [kicker, value, sub] = els.donutWrap.querySelectorAll('.donut-center > span');
  if (!kicker) return;
  const row = cat ? donutSum.rows.find((r) => r.cat === cat) : null;
  const big = (c) => {
    const w = whole(c);
    return w.length > 9 ? `${sym()}${compactWhole(c)}` : w;
  };
  if (row) {
    kicker.textContent = catName(row.cat);
    value.textContent = big(row.cents);
    sub.textContent = `${shareText(row.share)} · ${plural(row.count, 'entry', 'entries')}`;
  } else {
    kicker.textContent = `${state.catScope === 'everything' ? 'Everything' : state.catScope === 'all' ? 'With bills' : 'Everyday'} · ${monthShort(state.view)}`;
    value.textContent = big(donutSum.total);
    sub.textContent = donutSum.total ? plural(donutSum.count, 'entry', 'entries') : 'Nothing yet';
  }
}
