// Last 6 months.
import { monthKey, parseISO } from '../domain/dates.js';
import { monthTrend } from '../domain/insights.js';
import { compactWhole } from '../domain/money.js';
import { joinAnd, plural } from '../domain/text.js';
import { jointPlan, money, state, whole } from '../state.js';
import { els, h, smooth } from './dom.js';
import { monthLong, monthShort, monthYear } from './format.js';
import { render } from './redraw.js';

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
          { class: `trend-stack${sum ? ' has-parts' : ''}`, style: `--h: ${((sum / top) * 100).toFixed(2)}%` },
          // Only the parts that are there, each sized by its share, with a hairline between them.
          ...[['f', x.flex], ['b', x.bills], ['j', x.joint]].filter(([, v]) => v > 0).map(([k, v]) => h('i', { class: k, style: `--g: ${(v / sum).toFixed(4)}` }))
        )
      ),
      h('span', { class: 'trend-lab', 'aria-hidden': 'true' }, h('span', { class: 'trend-mon' }, monthShort(x)), h('span', { class: 'trend-amt' }, sum ? compactWhole(sum) : '–'))
    );
  });
  if (tr.avgFlex) cols.push(h('span', { class: 'trend-avg', style: `--a: ${(tr.avgFlex / top).toFixed(4)}`, 'aria-hidden': 'true' }));
  els.trend.replaceChildren(...cols);
  els.trendLegAvg.hidden = !tr.avgFlex;
  els.trendLegJoint.hidden = !tr.months.some((x) => x.joint);
  els.trendMeta.textContent = tr.avgFlex ? `Everyday avg ${whole(tr.avgFlex)}` : '';
  els.trendMeta.title = tr.avgFlex ? `Average everyday spending over the last ${plural(tr.avgOver, 'full month', 'full months')} with entries` : '';
}

els.trend.addEventListener('click', (ev) => {
  const col = ev.target.closest('.trend-col');
  if (!col) return;
  state.view = { y: Number(col.dataset.y), m: Number(col.dataset.m) };
  render();
  els.reviewCard.scrollIntoView({ behavior: smooth(), block: 'start' });
});
