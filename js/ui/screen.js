// Drawing the whole page and the month in review.
import { isoDate, monthKey, parseISO, shiftMonth } from '../domain/dates.js';
import { dashboard, monthReview, paceStatus } from '../domain/insights.js';
import { effBudget, effIncome, jointPlan, plain, state, sym, whole } from '../state.js';
import { renderBills } from './bills-card.js';
import { renderCalendar } from './calendar.js';
import { renderBreakdown } from './category-card.js';
import { els, h, mqNarrow } from './dom.js';
import { renderLedger } from './entries.js';
import { drawFooter } from './footer.js';
import { monthLong, monthYear } from './format.js';
import { renderOneOffs } from './one-offs.js';
import { renderRepeats } from './quick-add.js';
import { renderRecap, renderRecapToday } from './recap.js';
import { drawRecovery } from './recovery.js';
import { render } from './redraw.js';
import { renderRings } from './rings.js';
import { renderTrend } from './trend.js';
import { renderChart } from '../charts/month-chart.js';
import { renderSofar } from '../charts/so-far.js';

export function drawScreen() {
  const today = new Date();
  state.dash = dashboard({ entries: state.expenses, bills: state.bills, budget: effBudget(), income: effIncome(), joint: state.settings.joint, today });
  state.review = monthReview(state.expenses, state.view, today, jointPlan());
  const mood = paceStatus(state.dash);
  document.body.dataset.mood = mood ? mood.level : 'steady';
  els.todayTitle.textContent = today.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: mqNarrow.matches ? 'short' : 'long' });
  renderRepeats();
  renderRings();
  renderSofar();
  renderBills();
  renderRecapToday();
  drawReview();
  drawFooter();
  drawRecovery();
}

export function drawReview() {
  const rv = state.review;
  // Nothing logged at all (and no examples): one card instead of four empty ones.
  const blank = !state.examples && state.expenses.length === 0;
  els.monthEmpty.hidden = !blank;
  for (const card of [els.reviewCard, els.calCard, els.catCard, els.trendCard, els.ledgerCard]) card.hidden = blank;
  els.monthLabel.textContent = monthYear(state.view);
  els.thisMonth.hidden = rv.isCurrent;
  els.monthSub.hidden = !rv.isCurrent;
  if (rv.isCurrent) els.monthSub.textContent = `Day ${rv.d} of ${rv.dim}`;
  else {
    const t = parseISO(state.today);
    els.thisMonth.textContent = `Back to ${monthLong({ y: t.getFullYear(), m: t.getMonth() + 1 })}`;
  }
  els.chartTotal.replaceChildren(h('small', null, sym()), plain(rv.flexTotal));
  const budget = effBudget();
  els.chartNote.textContent = rv.isCurrent && budget ? `Budget ${whole(budget)}` : rv.isFuture ? 'Not started' : budget ? `Budget ${whole(budget)}` : '';
  els.legPace.hidden = !budget;
  els.legFc.hidden = !rv.isCurrent;
  renderChart();
  renderRecap(blank);
  renderCalendar();
  renderBreakdown();
  renderTrend();
  renderOneOffs();
  renderLedger();
}

els.prevMonth.addEventListener('click', () => {
  state.view = shiftMonth(state.view, -1);
  render();
});
els.nextMonth.addEventListener('click', () => {
  state.view = shiftMonth(state.view, 1);
  render();
});
els.thisMonth.addEventListener('click', () => {
  const t = new Date();
  state.view = { y: t.getFullYear(), m: t.getMonth() + 1 };
  render();
});

// Keep "today" right when the page is left open, or resumed, past midnight. A review that was
// following the current month moves on with it, so a new entry doesn't land out of sight.
export function checkToday() {
  const now = new Date();
  const t = isoDate(now);
  if (t === state.today) return;
  if (monthKey(state.view) === state.today.slice(0, 7)) state.view = { y: now.getFullYear(), m: now.getMonth() + 1 };
  state.today = t;
  render();
}
