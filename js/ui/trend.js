// Last 6 months.
import { monthKey, parseISO } from '../domain/dates.js';
import { monthTrend } from '../domain/insights.js';
import { compactWhole } from '../domain/money.js';
import { joinAnd, plural } from '../domain/text.js';
import { jointPlan, money, state, whole } from '../state.js';
import { els, h, smooth } from './dom.js';
import { monthLong, monthShort, monthYear } from './format.js';
import { play } from './motion.js';
import { entrance } from './opening.js';
import { turnTo } from './turn.js';

// The columns grow one after the other (CSS).
const trendIn = entrance(els.trend, { ms: 1100, threshold: 0.4 });
const heights = () => new Map([...els.trend.querySelectorAll('.trend-stack')].map((el) => [el.dataset.key, el.getBoundingClientRect().height]));

// Six months to the current one. Tapping a month opens it in the review above.
export function renderTrend() {
  const t = parseISO(state.today);
  const tr = monthTrend(state.expenses, { y: t.getFullYear(), m: t.getMonth() + 1 }, 6, jointPlan());
  const top = Math.max(1, ...tr.months.map((x) => x.flex + x.bills + x.joint));
  const viewKey = monthKey(state.view);
  const cols = tr.months.map((x, i) => {
    const sum = x.flex + x.bills + x.joint;
    const current = i === tr.months.length - 1;
    const name = current ? `${monthLong(x)} so far` : monthYear(x);
    const aria = sum
      ? `${name}: ${joinAnd([`${money(x.flex)} everyday`, x.bills ? `${money(x.bills)} bills` : '', x.joint ? `${money(x.joint)} to the joint account` : ''].filter(Boolean))}. Open this month`
      : `${name}: nothing logged. Open this month`;
    return h(
      'button',
      { type: 'button', class: 'trend-col', data: { y: String(x.y), m: String(x.m) }, 'aria-current': String(x.key === viewKey), 'aria-label': aria },
      h(
        'span',
        { class: 'trend-plot', 'aria-hidden': 'true' },
        h(
          'span',
          { class: `trend-stack${sum ? ' has-parts' : ''}`, data: { key: x.key }, style: `--h: ${((sum / top) * 100).toFixed(2)}%` },
          // Only the parts that are there, each sized by its share, with a hairline between them.
          ...[['f', x.flex], ['b', x.bills], ['j', x.joint]].filter(([, v]) => v > 0).map(([k, v]) => h('i', { class: k, style: `--g: ${(v / sum).toFixed(4)}` }))
        )
      ),
      h('span', { class: 'trend-lab', 'aria-hidden': 'true' }, h('span', { class: 'trend-mon' }, monthShort(x)), h('span', { class: 'trend-amt' }, sum ? compactWhole(sum) : '–'))
    );
  });
  if (tr.avgFlex) cols.push(h('span', { class: 'trend-avg', style: `--a: ${(tr.avgFlex / top).toFixed(4)}`, 'aria-hidden': 'true' }));
  const was = trendIn.idle ? heights() : new Map();
  els.trend.replaceChildren(...cols);
  // The marker behind the month in view slides there, and goes when that month isn't one of the six.
  const at = tr.months.findIndex((x) => x.key === viewKey);
  if (at >= 0) els.trend.style.setProperty('--at', String(at));
  els.trend.classList.toggle('has-view', at >= 0);
  for (const el of els.trend.querySelectorAll('.trend-stack')) {
    const before = was.get(el.dataset.key);
    const now = before ? el.getBoundingClientRect().height : 0;
    if (before && now && Math.abs(before - now) >= 1) play(el, [{ transform: `scaleY(${(before / now).toFixed(3)})` }, { transform: 'none' }], { ms: 500 });
  }
  els.trendLegAvg.hidden = !tr.avgFlex;
  els.trendLegJoint.hidden = !tr.months.some((x) => x.joint);
  els.trendMeta.textContent = tr.avgFlex ? `Everyday avg ${whole(tr.avgFlex)}` : '';
  els.trendMeta.title = tr.avgFlex ? `Average everyday spending over the last ${plural(tr.avgOver, 'full month', 'full months')} with entries` : '';
}

els.trend.addEventListener('click', (ev) => {
  const col = ev.target.closest('.trend-col');
  if (!col) return;
  turnTo({ y: Number(col.dataset.y), m: Number(col.dataset.m) });
  els.reviewCard.scrollIntoView({ behavior: smooth(), block: 'start' });
});
