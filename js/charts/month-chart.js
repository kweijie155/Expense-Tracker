// The running total of a month.
import { niceCeil } from '../domain/chart-math.js';
import { pad } from '../domain/dates.js';
import { effBudget, money, plain, state, sym, whole } from '../state.js';
import { els, esc, h } from '../ui/dom.js';
import { monthYear, weekdayDate } from '../ui/format.js';
import { count, play } from '../ui/motion.js';
import { eased, entrance } from '../ui/opening.js';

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
export function renderChart() {
  const rv = state.review;
  const host = els.chart;
  look = null;
  els.chartDay.hidden = true;
  const budget = effBudget();
  const last = rv.isFuture ? 0 : rv.d;
  if (!rv.flexTotal && !budget) {
    host.replaceChildren(h('div', { class: 'chart-empty' }, rv.isFuture ? 'This month has not started yet.' : 'Nothing logged this month yet.'));
    host.setAttribute('aria-label', 'No everyday spending to chart this month');
    return;
  }
  const width = Math.max(260, Math.round(host.clientWidth || 600));
  const height = 200;
  const P = { l: 2, r: 72, t: 14, b: 24 };
  const dim = rv.dim;
  const cum = [];
  let run = 0;
  for (let i = 0; i < dim; i++) { run += rv.daily[i]; cum.push(run); }
  const actual = last ? cum[last - 1] : 0;
  const forecast = rv.isCurrent ? state.dash.forecastFlex : null;
  const yMax = niceCeil(Math.max(budget || 0, actual, forecast || 0, cum[dim - 1], 10000) * 1.08);
  const iw = width - P.l - P.r;
  const ih = height - P.t - P.b;
  const X = (day) => P.l + (day / dim) * iw;
  const Y = (v) => P.t + (1 - v / yMax) * ih;
  const f = (n) => n.toFixed(1);
  let svg = `<line class="ch-axis" x1="${f(X(0))}" x2="${f(X(dim))}" y1="${f(Y(0))}" y2="${f(Y(0))}"/>`;
  const labels = [];
  if (budget) {
    svg += `<line class="ch-grid" x1="${f(X(0))}" x2="${f(X(dim))}" y1="${f(Y(budget))}" y2="${f(Y(budget))}"/>`;
    svg += `<line class="ch-pace" x1="${f(X(0))}" y1="${f(Y(0))}" x2="${f(X(dim))}" y2="${f(Y(budget))}"/>`;
    labels.push({ y: Y(budget), text: whole(budget), cls: 'muted' });
  }
  if (last) {
    let d = `M${f(X(0))},${f(Y(0))}`;
    for (let i = 1; i <= last; i++) d += `L${f(X(i))},${f(Y(cum[i - 1]))}`;
    svg += `<defs><linearGradient id="chFill" x1="0" y1="0" x2="0" y2="1"><stop class="ch-fill-top" offset="0"/><stop class="ch-fill-end" offset="1"/></linearGradient></defs><path class="ch-area" d="${d}L${f(X(last))},${f(Y(0))}Z"/><path class="ch-line" pathLength="1" d="${d}"/>`;
  }
  if (forecast != null && last < dim) {
    svg += `<line class="ch-forecast" x1="${f(X(last))}" y1="${f(Y(actual))}" x2="${f(X(dim))}" y2="${f(Y(forecast))}"/>`;
    labels.push({ y: Y(forecast), text: `~${whole(forecast)}`, cls: '' });
  } else if (last) labels.push({ y: Y(actual), text: whole(actual), cls: '' });
  if (last) svg += `<circle class="ch-ping" cx="${f(X(last))}" cy="${f(Y(actual))}" r="4"/><circle class="ch-dot is-end" cx="${f(X(last))}" cy="${f(Y(actual))}" r="4.5"/>`;
  labels.sort((a, c) => a.y - c.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
  for (const l of labels) svg += `<text class="ch-label is-end ${l.cls}" x="${f(X(dim) + 8)}" y="${f(Math.min(height - P.b, Math.max(P.t, l.y)) + 4)}">${esc(l.text)}</text>`;
  for (const day of [1, 8, 15, 22, dim]) svg += `<text class="ch-label muted" x="${f(X(day))}" y="${height - 5}" text-anchor="middle">${day}</text>`;
  svg += `<line class="ch-cross" x1="0" x2="0" y1="${P.t}" y2="${f(Y(0))}" visibility="hidden"/><circle class="ch-dot ch-hover" r="4" visibility="hidden"/>`;
  svg += `<rect class="ch-hit" x="${P.l}" y="0" width="${f(iw)}" height="${height}"/>`;
  host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${svg}</svg><div class="ch-tip" hidden></div>`;

  const ahead = budget && last ? actual - (budget * last) / dim : null;
  host.setAttribute(
    'aria-label',
    `Cumulative everyday spending for ${monthYear(state.view)}: ${whole(actual)} by day ${last}${budget ? ` against a ${whole(budget)} budget` : ''}${ahead != null ? `, ${whole(ahead)} ${ahead > 0 ? 'ahead of' : 'under'} pace` : ''}${forecast != null ? `, forecast ~${whole(forecast)}` : ''}.`
  );
  if (!last) return;
  const svgEl = host.querySelector('svg');
  const cross = svgEl.querySelector('.ch-cross');
  const dot = svgEl.querySelector('.ch-hover');
  const tip = host.querySelector('.ch-tip');
  look = (day) => {
    const first = tip.hidden;
    const cx = X(day);
    const cy = Y(cum[day - 1]);
    cross.setAttribute('x1', f(cx));
    cross.setAttribute('x2', f(cx));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', f(cx));
    dot.setAttribute('cy', f(cy));
    dot.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('strong', null, weekdayDate(`${rv.key}-${pad(day)}`)), ' ', h('span', null, `${money(rv.daily[day - 1])} that day, ${whole(cum[day - 1])} so far`));
    tip.hidden = false;
    if (first) play(tip, [{ opacity: 0, transform: 'translate(-50%, 4px) scale(0.96)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { ms: 160 });
    const half = tip.offsetWidth / 2;
    const { width: w } = svgEl.getBoundingClientRect();
    tip.style.left = `${Math.max(half, Math.min(w - half, (cx / width) * w))}px`;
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
  };
  chartHide = hide;
  const hit = svgEl.querySelector('.ch-hit');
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
