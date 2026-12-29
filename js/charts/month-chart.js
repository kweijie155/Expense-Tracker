// The running total of a month.
import { curve, pathOf } from '../domain/chart-math.js';
import { pad } from '../domain/dates.js';
import { effBudget, money, plain, state, sym, whole } from '../state.js';
import { els, h, sv, svgNode } from '../ui/dom.js';
import { monthYear, weekdayDate } from '../ui/format.js';
import { count, draw, play } from '../ui/motion.js';
import { eased, entrance } from '../ui/opening.js';
import { forget, morph } from './morph.js';

// Looking at one day: by pointer on the chart itself, or with the arrow keys (and VoiceOver) through the slider that
// lies over it. Both show the same line, dot and figures.
let look = null;
let byKeys = false;
const writeTotal = (cents) => els.chartTotal.replaceChildren(h('small', null, sym()), plain(Math.round(cents)));
// The line draws and what belongs to its end follows (CSS, is-playing); the total counts up here.
const chartIn = entrance(els.reviewCard, {
  ms: 1500,
  watch: [els.chartTotal, els.chart],
  threshold: 0.4,
  paint: (t) => writeTotal(state.review.flexTotal * eased(t, 0, 1100)),
});
export function drawTotal() {
  count(els.chartTotal, state.review.flexTotal, writeTotal, chartIn.idle ? 500 : 0);
  chartIn.redrawn();
}
const HEIGHT = 204;
const P = { l: 2, r: 10, t: 28, b: 24 };
let drawnWide = 0;
export function renderChart() {
  const rv = state.review;
  const host = els.chart;
  look = null;
  els.chartDay.hidden = true;
  const budget = effBudget();
  const last = rv.isFuture ? 0 : rv.d;
  if (!rv.flexTotal && !budget) {
    forget(host);
    host.replaceChildren(h('div', { class: 'chart-empty' }, rv.isFuture ? 'This month has not started yet.' : 'Nothing logged this month yet.'));
    host.setAttribute('aria-label', 'No everyday spending to chart this month');
    return;
  }
  const width = Math.max(260, Math.round(host.clientWidth || 600));
  const fits = width === drawnWide;
  if (!fits) forget(host); // nothing to go on from
  drawnWide = width;
  const dim = rv.dim;
  const cum = [];
  let run = 0;
  for (let i = 0; i < dim; i++) { run += rv.daily[i]; cum.push(run); }
  const actual = last ? cum[last - 1] : 0;
  const forecast = rv.isCurrent && last < dim ? state.dash.forecastFlex : null;
  const yMax = Math.max(budget || 0, actual, forecast || 0, cum[dim - 1], 10000);
  const iw = width - P.l - P.r;
  const X = (day) => P.l + (day / dim) * iw;
  const Y = (v) => P.t + (1 - v / yMax) * (HEIGHT - P.t - P.b);
  const f = (n) => n.toFixed(1);
  const svgEl = sv('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT });
  const put = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, typeof v === 'number' ? f(v) : v); return el; };
  const add = (tag, attrs, text) => {
    const el = put(sv(tag, {}), attrs);
    if (text != null) el.textContent = text;
    svgEl.append(el);
    return el;
  };
  // The line is brightest where it is now; the colour under it fades towards the axis.
  svgEl.append(svgNode(`<svg><defs><linearGradient id="chLine" gradientUnits="userSpaceOnUse" x1="${P.l}" y1="0" x2="${f(X(Math.max(1, last)))}" y2="0"><stop class="ch-line-far" offset="0"/><stop class="ch-line-near" offset="1"/></linearGradient><linearGradient id="chFill" x1="0" y1="0" x2="0" y2="1"><stop class="ch-fill-top" offset="0"/><stop class="ch-fill-end" offset="1"/></linearGradient></defs></svg>`).firstChild);
  const base = Y(0);
  add('line', { class: 'ch-axis', x1: X(0), x2: X(dim), y1: base, y2: base });
  const grid = budget ? add('line', { class: 'ch-grid', x1: X(0), x2: X(dim) }) : null;
  const pace = budget ? add('line', { class: 'ch-pace', x1: X(0), y1: base, x2: X(dim) }) : null;
  const area = last ? add('path', { class: 'ch-area' }) : null;
  const line = last ? add('path', { class: 'ch-line', pathLength: '1' }) : null;
  const ahead = forecast != null ? add('line', { class: 'ch-forecast', x2: X(dim) }) : null;
  const aim = forecast != null ? add('circle', { class: 'ch-dot is-end is-aim', cx: X(dim), r: 3.5 }) : null;
  const halo = last ? add('circle', { class: 'ch-halo is-end', r: 9 }) : null;
  const ping = last ? add('circle', { class: 'ch-ping', r: 4 }) : null;
  const tipDot = last ? add('circle', { class: 'ch-dot is-end', r: 4.5 }) : null;
  const budgetText = budget ? add('text', { class: 'ch-label muted is-end', x: X(0) }, whole(budget)) : null;
  const endText = last ? add('text', { class: 'ch-label is-end', x: X(dim), 'text-anchor': 'end' }, forecast != null ? `~${whole(forecast)}` : whole(actual)) : null;
  for (const day of [1, 8, 15, 22, dim]) add('text', { class: 'ch-label muted', x: X(day), y: HEIGHT - 5, 'text-anchor': 'middle' }, String(day));
  const cross = add('line', { class: 'ch-cross', x1: 0, x2: 0, y1: P.t - 8, y2: base, visibility: 'hidden' });
  const dot = add('circle', { class: 'ch-dot ch-hover', r: 4.5, visibility: 'hidden' });
  const hit = add('rect', { class: 'ch-hit', x: P.l, y: 0, width: iw, height: HEIGHT });
  const tip = h('div', { class: 'ch-tip', hidden: true });
  host.replaceChildren(svgEl, tip);

  // What it reaches is written over its end, clear of the budget's line.
  const reach = Y(forecast != null ? forecast : actual) - 11;
  const words = budget && reach - Y(budget) < 16 ? Math.min(reach, Y(budget) - 8) : reach;
  const drawn = morph(host, {
    line: last ? [[X(0), base], ...cum.slice(0, last).map((v, i) => [X(i + 1), Y(v)])] : null,
    budget: budget ? Y(budget) : null,
    aim: forecast != null ? Y(forecast) : null,
    words: last ? words : null,
  }, (now) => {
    if (budget) {
      put(grid, { y1: now.budget, y2: now.budget });
      put(pace, { y2: now.budget });
      put(budgetText, { y: now.budget - 8 });
    }
    if (!last) return;
    const d = pathOf(curve(now.line));
    const [x, y] = now.line[now.line.length - 1];
    put(line, { d });
    put(area, { d: `${d}L${f(x)},${f(base)}L${f(X(0))},${f(base)}Z` });
    for (const c of [halo, ping, tipDot]) put(c, { cx: x, cy: y });
    put(endText, { y: now.words });
    if (ahead) {
      put(ahead, { x1: x, y1: y, y2: now.aim });
      put(aim, { cy: now.aim });
    }
  }, chartIn.idle ? 620 : 0);
  // From a month with nothing to show there is no line to bend: it draws. Not on coming to this tab, when all that has
  // changed is the room it has.
  if (!drawn && fits && chartIn.idle && last) draw(line, { ms: 520, ease: 'ease-in-out' });

  const lead = budget && last ? actual - (budget * last) / dim : null;
  host.setAttribute(
    'aria-label',
    `Cumulative everyday spending for ${monthYear(state.view)}: ${whole(actual)} by day ${last}${budget ? ` against a ${whole(budget)} budget` : ''}${lead != null ? `, ${whole(lead)} ${lead > 0 ? 'ahead of' : 'under'} pace` : ''}${forecast != null ? `, forecast ~${whole(forecast)}` : ''}.`
  );
  if (!last) return;
  look = (day) => {
    const first = tip.hidden;
    if (first) host.classList.remove('is-looking'); // it comes in where it is needed; from then on it glides from day to day
    cross.style.transform = `translateX(${f(X(day))}px)`;
    dot.style.transform = `translate(${f(X(day))}px, ${f(Y(cum[day - 1]))}px)`;
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('strong', null, weekdayDate(`${rv.key}-${pad(day)}`)), ' ', h('span', null, `${money(rv.daily[day - 1])} that day, ${whole(cum[day - 1])} so far`));
    tip.hidden = false;
    if (first) play(tip, [{ opacity: 0, transform: 'translateY(4px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { ms: 160 });
    const { width: w } = svgEl.getBoundingClientRect();
    tip.style.translate = `${f(Math.max(0, Math.min(w - tip.offsetWidth, (X(day) / width) * w - tip.offsetWidth / 2)))}px`;
    if (first) requestAnimationFrame(() => { if (!tip.hidden) host.classList.add('is-looking'); });
    els.chartDay.value = String(day);
    els.chartDay.setAttribute('aria-valuetext', tip.textContent);
  };
  const show = (ev) => {
    const rect = svgEl.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (width / rect.width);
    byKeys = false;
    chartIn.done();
    look(Math.max(1, Math.min(last, Math.round(((x - P.l) / iw) * dim))));
  };
  const hide = () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.hidden = true;
    host.classList.remove('is-looking');
  };
  chartHide = hide;
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  // A mouse leaving hides the figures. A finger lifting leaves them up, so they can be read; the next
  // tap anywhere else clears them.
  hit.addEventListener('pointerleave', (ev) => {
    if (ev.pointerType === 'mouse') hide();
  });
  Object.assign(els.chartDay, { min: '1', max: String(last), hidden: false });
  // It starts from today, and stays on its day when the page is drawn again under it.
  const held = document.activeElement === els.chartDay && els.chartDay.dataset.month === rv.key;
  els.chartDay.dataset.month = rv.key;
  look(held ? Number(els.chartDay.value) : last);
  if (!held) hide();
}
export let chartHide = null;
const lookNow = () => {
  if (!look) return;
  byKeys = true;
  chartIn.done();
  look(Number(els.chartDay.value));
};
els.chartDay.addEventListener('focus', lookNow);
els.chartDay.addEventListener('input', lookNow);
els.chartDay.addEventListener('blur', () => { if (byKeys && chartHide) chartHide(); });
