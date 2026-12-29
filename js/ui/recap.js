// A finished month at a glance, on Month and (for the first week) on Today.
import { catName } from '../domain/categories.js';
import { monthKey, parseISO, shiftMonth } from '../domain/dates.js';
import { LADDER, monthRecap, savingsStatus } from '../domain/insights.js';
import { formatPct } from '../domain/money.js';
import { joinAnd, plural } from '../domain/text.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { effBudget, effIncome, jointPlan, money, state, whole } from '../state.js';
import { els, smooth } from './dom.js';
import { arrowPct, monthLong, monthYear, shareText, weekdayDate } from './format.js';
import { glide, leaveCard } from './motion.js';
import { render } from './redraw.js';
import { contribLi } from './rows.js';
import { setTab } from './tabs.js';

// ---- Month in review: a finished month at a glance (Month tab), and last month's in the first week (Today). ----
const recapFor = (view) => monthRecap(state.expenses, view, { budget: effBudget(), income: effIncome(), jointPlan: jointPlan(), today: new Date() });
const recapMonthName = (v) => (String(v.y) === state.today.slice(0, 4) ? monthLong(v) : monthYear(v));
function recapLeadText(r) {
  const parts = [];
  if (r.budget) parts.push(r.budgetLeft > 0 ? `${whole(r.budgetLeft)} under your ${whole(r.budget)} budget` : r.budgetLeft < 0 ? `${whole(-r.budgetLeft)} over your ${whole(r.budget)} budget` : `right on your ${whole(r.budget)} budget`);
  if (r.change != null) parts.push(Math.abs(r.change) < 0.005 ? `the same as ${monthLong(r.prev)}` : `${formatPct(Math.abs(r.change))} ${r.change > 0 ? 'more' : 'less'} than ${monthLong(r.prev)}`);
  return `${whole(r.flex)} on everyday spending${parts.length ? `: ${joinAnd(parts)}` : ''}.`;
}
function recapRows(r) {
  const rows = [];
  if (r.budget) {
    const ratio = r.flex / r.budget;
    rows.push({ icon: 'everyday', label: 'Everyday', detail: `against your ${whole(r.budget)} budget`, value: money(r.flex), status: ratio <= 1 ? LADDER.good : ratio <= 1.05 ? LADDER.watch : LADDER.alert });
  } else rows.push({ icon: 'everyday', label: 'Everyday', detail: `about ${whole(r.perDay)} a day`, value: money(r.flex), status: null });
  if (r.change != null) rows.push({ icon: 'versus', label: `Vs ${monthLong(r.prev)}`, detail: `${money(r.prevFlex)} that month`, value: arrowPct(r.change), status: null });
  for (const c of r.top) {
    const move = c.change == null ? '' : Math.abs(c.change) < 0.005 ? ', same as before' : `, ${c.change > 0 ? 'up' : 'down'} ${formatPct(Math.abs(c.change))}`;
    rows.push({ icon: c.cat, label: catName(c.cat), detail: `${shareText(c.share)} of everyday${move}`, value: money(c.cents), status: null });
  }
  const rise = r.rise;
  if (rise && !r.top.some((c) => c.cat === rise.cat) && rise.delta >= 3000) {
    rows.push({ icon: 'rise', label: 'Biggest rise', detail: `${catName(rise.cat)}: ${money(rise.cents)} vs ${money(rise.before)}`, value: rise.before ? `+${formatPct(rise.delta / rise.before)}` : 'New', status: null });
  }
  if (r.bills) rows.push({ icon: 'bills', label: 'Bills', detail: plural(r.billCount, 'payment', 'payments'), value: money(r.bills), status: null });
  if (r.joint) rows.push({ icon: 'joint', label: 'Joint account', detail: 'set aside', value: money(r.joint), status: null });
  if (r.savings != null) rows.push({ icon: 'saved', label: 'Saved', detail: 'of take-home pay, after everything', value: `${Math.round(r.savings * 100)}%`, status: savingsStatus(r.savings) });
  rows.push({ icon: 'quiet', label: 'No-spend days', detail: `of ${r.trackedDays}`, value: String(r.noSpendDays), status: null });
  if (r.busiest) rows.push({ icon: 'busiest', label: 'Busiest day', detail: weekdayDate(r.busiest.date), value: money(r.busiest.cents), status: null });
  return rows;
}
export function renderRecap(blank) {
  const rv = state.review;
  const r = blank || rv.isCurrent || rv.isFuture ? null : recapFor(state.view);
  els.recapCard.hidden = !r;
  if (!r) return;
  els.recapTitle.textContent = `${recapMonthName(state.view)} in review`;
  els.recapMeta.textContent = plural(r.count, 'entry', 'entries');
  els.recapLead.textContent = recapLeadText(r);
  els.recapList.replaceChildren(...recapRows(r).map(contribLi));
}
const lastMonth = () => {
  const t = parseISO(state.today);
  return shiftMonth({ y: t.getFullYear(), m: t.getMonth() + 1 }, -1);
};
export function renderRecapToday() {
  const prev = lastMonth();
  const r = Number(state.today.slice(8, 10)) <= 7 && prefs.recapSeen !== monthKey(prev) ? recapFor(prev) : null;
  els.recapToday.hidden = !r;
  if (!r) return;
  const name = recapMonthName(prev);
  els.recapTodayTitle.textContent = `${name} in review`;
  els.recapTodayText.textContent = recapLeadText(r);
  els.recapTodayClose.setAttribute('aria-label', `Dismiss the ${name} recap`);
}

els.recapTodaySee.addEventListener('click', () => {
  state.view = lastMonth();
  render();
  const jumped = setTab('month', { keepScroll: true });
  els.recapCard.scrollIntoView({ behavior: jumped ? 'auto' : smooth(), block: 'start' });
});
els.recapTodayClose.addEventListener('click', () => {
  prefs.recapSeen = monthKey(lastMonth());
  savePrefs();
  // It goes out to the side while the cards below close up.
  leaveCard(els.recapToday);
  glide(renderRecapToday);
});
