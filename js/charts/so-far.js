// This month so far: the line against last month, the biggest move beside it, and why under both.
import { catName } from '../domain/categories.js';
import { backwards, curve, pathOf } from '../domain/chart-math.js';
import { compactWhole } from '../domain/money.js';
import { state, sym, whole } from '../state.js';
import { els, h, sv, svgNode } from '../ui/dom.js';
import { monthLong, monthShort, range, shareText } from '../ui/format.js';
import { coin, shades } from '../ui/icons.js';
import { eased, entrance } from '../ui/opening.js';
import { whyLine } from '../ui/why.js';
import { forget, morph } from './morph.js';

// This month so far (Today): everyday spending day by day against the same days last month, and the category
// that moved most.
export const sofar = { nums: [], hide: null };
// What the right side shows: the biggest rise; if nothing is up, the biggest fall; with nothing to compare, the top category.
export function sofarMove(ds) {
  if (!ds.prevToDate) return ds.topCat ? { ...ds.topCat, kind: 'top' } : null;
  // Moves that round to nothing don't count.
  if (ds.mover && ds.mover.delta >= 50) return { ...ds.mover, kind: 'rise' };
  return ds.faller && ds.faller.delta <= -50 ? { ...ds.faller, kind: 'fall' } : null;
}
// A figure that can count up: its parts are redrawn for each step.
function sofarNum(el, cents, parts) {
  const paint = (share) => el.replaceChildren(...parts(Math.round(cents * share)));
  el.classList.add('sf-num');
  paint(1);
  sofar.nums.push(paint);
}
const sofarGapParts = (cents, word) => [`${sym()}${compactWhole(cents)} `, h('small', null, word)];
export function renderSofar() {
  const ds = state.dash;
  const none = !ds.flexToDate && !ds.prevToDate;
  els.sofarCard.hidden = none;
  if (none) return;
  const compare = ds.prevToDate > 0;
  const same = range(ds.cutoff, ds.prev);
  const period = ds.partial ? same : monthLong(ds.prev);
  els.sofarMeta.textContent = compare ? `vs ${period}` : range(ds.d, { y: ds.y, m: ds.m });
  sofar.nums = [];
  sofar.hide = null;
  sofarHead();
  renderSofarChart(compare);

  const mv = sofarMove(ds);
  const why = mv && whyLine(mv.cat, ds);
  els.sofarWhy.replaceChildren(...(why || []));
  els.sofarWhy.hidden = !why;
  els.sofarRise.disabled = !mv;
  if (!mv) {
    els.sofarRiseLabel.textContent = 'Biggest rise';
    els.sofarRiseValue.textContent = 'None';
    els.sofarRiseCat.textContent = ds.flexToDate ? 'no category has moved' : 'nothing logged yet';
    els.sofarBars.replaceChildren();
    els.sofarRise.removeAttribute('aria-label');
    return;
  }
  const top = mv.kind === 'top';
  const name = catName(mv.cat);
  const label = { rise: 'Biggest rise', fall: 'Biggest fall', top: 'Most so far' }[mv.kind];
  const amount = top ? mv.cents : Math.abs(mv.delta);
  const mark = { rise: '+', fall: '-', top: '' }[mv.kind];
  els.sofarRiseLabel.textContent = label;
  sofarNum(els.sofarRiseValue, amount, (c) => [`${mark}${sym()}${compactWhole(c)}`]);
  els.sofarRiseCat.replaceChildren(coin(mv.cat), name);
  // Two bars: last month then this one, or the category against everything when there is no last month.
  const share = top ? mv.cents / ds.flexToDate : null;
  const bars = top
    ? [{ cents: mv.cents, text: shareText(share), now: true }, { cents: ds.flexToDate, text: 'All' }]
    : [{ cents: mv.before, text: monthShort(ds.prev) }, { cents: mv.cents, text: monthShort(ds), now: true }];
  const max = Math.max(...bars.map((x) => x.cents));
  els.sofarBars.replaceChildren(
    ...bars.map((x) => h('span', { class: `sofar-bar${x.now ? ' is-now' : ''}` },
      h('span', null, h('b', null, compactWhole(x.cents)), h('i', { style: `--h: ${((x.cents / max) * 76).toFixed(1)}px${x.now ? `; ${shades(mv.cat)}` : ''}` })),
      h('em', null, x.text)))
  );
  els.sofarRise.setAttribute('aria-label', top
    ? `Most so far: ${name}, ${whole(mv.cents)}, ${shareText(share)} of everyday spending. See these entries`
    : `${label}: ${name}, ${mv.kind === 'rise' ? 'up' : 'down'} ${whole(amount)}. ${whole(mv.cents)} so far, ${whole(mv.before)} on the same days in ${monthLong(ds.prev)}. See these entries`);
}
// The figures over the line: to today, or by the day being touched.
function sofarHead(day = null) {
  const ds = state.dash;
  const cur = day ? ds.path[Math.min(day, ds.d) - 1] : ds.flexToDate;
  const prev = day ? ds.prevPath[Math.min(day, ds.cutoff) - 1] : ds.prevToDate;
  els.sofarLabel.textContent = day ? `By day ${day}` : 'Everyday';
  if (!ds.prevToDate) {
    const parts = (c) => sofarGapParts(c, 'spent');
    if (day) els.sofarGap.replaceChildren(...parts(cur));
    else sofarNum(els.sofarGap, cur, parts);
    els.sofarSub.textContent = `nothing on ${range(ds.cutoff, ds.prev)}`;
    return;
  }
  const gap = cur - prev;
  const parts = (c) => (Math.abs(gap) < 50 ? ['No change'] : sofarGapParts(c, gap > 0 ? 'more' : 'less'));
  if (day) els.sofarGap.replaceChildren(...parts(gap));
  else sofarNum(els.sofarGap, gap, parts);
  els.sofarSub.textContent = `${compactWhole(cur)} vs ${compactWhole(prev)}`;
}
// Looking at one day, by touch or with the slider that lies over the line (arrow keys, VoiceOver).
let look = null;
let byKeys = false;
let drawnWide = 0;
const lookNow = () => {
  if (!look) return;
  byKeys = true;
  look(Number(els.sofarDay.value));
};
els.sofarDay.addEventListener('focus', lookNow);
els.sofarDay.addEventListener('input', lookNow);
els.sofarDay.addEventListener('blur', () => { if (byKeys && sofar.hide) sofar.hide(); });
function renderSofarChart(compare) {
  const ds = state.dash;
  const host = els.sofarChart;
  const W = Math.max(110, Math.round(host.clientWidth || 180));
  const H = 116;
  const P = { l: 1, r: 31, t: 8, b: 20 };
  const days = compare ? Math.max(ds.d, ds.cutoff) : ds.d;
  const top = Math.max(1, ds.path[ds.d - 1], compare ? ds.prevPath[ds.cutoff - 1] : 0);
  const X = (day) => P.l + (day / days) * (W - P.l - P.r);
  const Y = (v) => P.t + (1 - v / top) * (H - P.t - P.b);
  const f = (n) => n.toFixed(1);
  const pts = (list) => [[X(0), Y(0)], ...list.map((v, i) => [X(i + 1), Y(v)])];
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  svg.append(svgNode(`<svg><defs>${['sfLine', 'sfGap'].map((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(X(0))}" y1="0" x2="${f(X(ds.d))}" y2="0"><stop class="${id}-far" offset="0"/><stop class="${id}-near" offset="1"/></linearGradient>`).join('')}</defs></svg>`).firstChild);
  const add = (tag, attrs, text) => {
    const el = sv(tag, attrs);
    if (text != null) el.textContent = text;
    svg.append(el);
    return el;
  };
  add('line', { class: 'sf-axis', x1: f(X(0)), x2: f(X(days)), y1: f(Y(0)), y2: f(Y(0)) });
  // The shaded part is the gap between the two months.
  const gap = compare ? add('path', { class: 'sf-gap' }) : null;
  const prevLine = compare ? add('path', { class: 'sf-prev', pathLength: '1' }) : null;
  const prevDot = compare ? add('circle', { class: 'sf-dot is-prev', r: 3.5 }) : null;
  const line = add('path', { class: 'sf-line', pathLength: '1' });
  const ends = [add('circle', { class: 'sf-halo', r: 8.5 }), add('circle', { class: 'sf-ping', r: 4 }), add('circle', { class: 'sf-dot', r: 4.5 })];
  // Names at the ends of the lines, kept apart and above the axis.
  const names = [{ y: Y(ds.path[ds.d - 1]), text: monthShort(ds), now: true }];
  if (compare) names.push({ y: Y(ds.prevPath[ds.cutoff - 1]), text: monthShort(ds.prev), now: false });
  names.sort((a, b) => a.y - b.y);
  const low = Y(0) - 1;
  for (const x of names) x.at = Math.max(P.t + 2, Math.min(low, x.y));
  if (names[1] && names[1].at - names[0].at < 13) {
    names[1].at = Math.min(low, names[0].at + 13);
    names[0].at = names[1].at - 13;
  }
  for (const x of names) x.el = add('text', { class: `sf-name is-end${x.now ? ' is-now' : ''}`, x: f(X(days) + 9) }, x.text);
  add('text', { class: 'sf-name', x: f(X(0)), y: H - 4 }, '1');
  if (days > 1) add('text', { class: 'sf-name', x: f(X(days)), y: H - 4, 'text-anchor': 'middle' }, String(days));
  const cross = add('line', { class: 'ch-cross', x1: 0, x2: 0, y1: P.t, y2: f(Y(0)), visibility: 'hidden' });
  const onPrev = compare ? add('circle', { class: 'sf-dot is-prev ch-hover', r: 3.5, visibility: 'hidden' }) : null;
  const onLine = add('circle', { class: 'sf-dot ch-hover', r: 4, visibility: 'hidden' });
  add('rect', { class: 'ch-hit', x: 0, y: 0, width: W, height: H });
  host.replaceChildren(svg);
  if (W !== drawnWide) forget(host);
  drawnWide = W;
  const nameAt = (now) => (names.find((x) => x.now === now) || { at: null }).at;
  morph(host, { now: pts(ds.path), prev: compare ? pts(ds.prevPath) : null, nowName: nameAt(true), prevName: nameAt(false) }, (at) => {
    const now = curve(at.now);
    line.setAttribute('d', pathOf(now));
    const [x, y] = at.now[at.now.length - 1];
    for (const c of ends) { c.setAttribute('cx', f(x)); c.setAttribute('cy', f(y)); }
    for (const n of names) n.el.setAttribute('y', f((n.now ? at.nowName : at.prevName) + 4));
    if (!compare) return;
    const then = curve(at.prev);
    prevLine.setAttribute('d', pathOf(then));
    const [px, py] = at.prev[at.prev.length - 1];
    prevDot.setAttribute('cx', f(px));
    prevDot.setAttribute('cy', f(py));
    const n = Math.min(now.length, then.length);
    gap.setAttribute('d', `${pathOf(now.slice(0, n))}${pathOf(backwards(then.slice(0, n)), 'L')}Z`);
  }, sofarIn.idle ? 620 : 0);
  const upTo = `${ds.d} ${monthLong(ds)}`;
  host.setAttribute('aria-label', `Everyday spending day by day: ${whole(ds.flexToDate)} by ${upTo}${compare ? `, against ${whole(ds.prevToDate)} on the same days in ${monthLong(ds.prev)}` : ''}.`);

  const marks = [cross, onPrev, onLine].filter(Boolean);
  const at = (list, day) => list[Math.min(day, list.length) - 1];
  const describe = (day) => {
    const cur = at(ds.path, day);
    const by = `By ${Math.min(day, ds.d)} ${monthLong(ds)}`;
    if (!compare) return `${by}: ${whole(cur)} spent`;
    const prev = at(ds.prevPath, day);
    const gap = cur - prev;
    return `${by}: ${Math.abs(gap) < 50 ? 'no change' : `${whole(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'}`}. ${whole(cur)}, against ${whole(prev)} by ${Math.min(day, ds.cutoff)} ${monthLong(ds.prev)}`;
  };
  look = (day) => {
    sofarIn.done();
    els.sofarDay.value = String(day);
    els.sofarDay.setAttribute('aria-valuetext', describe(day));
    if (!sofar.hide) requestAnimationFrame(() => { if (sofar.hide) host.classList.add('is-looking'); }); // from then on it glides from day to day
    cross.style.transform = `translateX(${f(X(day))}px)`;
    const place = (el, list) => {
      const i = Math.min(day, list.length);
      el.style.transform = `translate(${f(X(i))}px, ${f(Y(list[i - 1]))}px)`;
    };
    place(onLine, ds.path);
    if (onPrev) place(onPrev, ds.prevPath);
    for (const m of marks) m.setAttribute('visibility', 'visible');
    sofarHead(day);
    sofar.hide = hide;
  };
  const show = (ev) => {
    const box = svg.getBoundingClientRect();
    const x = (ev.clientX - box.left) * (W / box.width);
    byKeys = false;
    look(Math.max(1, Math.min(days, Math.round(((x - P.l) / (W - P.l - P.r)) * days))));
  };
  const hide = () => {
    for (const m of marks) m.setAttribute('visibility', 'hidden');
    host.classList.remove('is-looking');
    sofar.hide = null;
    sofarHead();
  };
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerleave', (ev) => {
    if (ev.pointerType === 'mouse' && sofar.hide) hide();
  });
  // It starts from today, and stays on its day when the page is drawn again under it.
  const held = document.activeElement === els.sofarDay && !els.sofarDay.hidden;
  Object.assign(els.sofarDay, { min: '1', max: String(days), hidden: false });
  if (held) look(Number(els.sofarDay.value));
  else {
    els.sofarDay.value = String(days);
    els.sofarDay.setAttribute('aria-valuetext', describe(days));
  }
}
// The lines draw and the bars grow in CSS (is-playing); the figures count up here.
const sofarIn = entrance(els.sofarCard, {
  ms: 2000,
  watch: [els.sofarGap, els.sofarRiseValue, els.sofarCard],
  rootMargin: '0px 0px -60px 0px',
  reset: () => { if (sofar.hide) sofar.hide(); }, // a day still being looked at
  paint: (t) => {
    if (sofar.hide && t === Infinity) return; // the figures are the day's
    for (const draw of sofar.nums) draw(eased(t, 0, 1100));
  },
});
