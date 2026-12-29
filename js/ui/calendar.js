// Day by day.
import { catName, total } from '../domain/categories.js';
import { heatLevels } from '../domain/chart-math.js';
import { monthKey, pad } from '../domain/dates.js';
import { dayTotals, firstTracked } from '../domain/insights.js';
import { plural } from '../domain/text.js';
import { effBudget, money, state, whole } from '../state.js';
import { els, h, smooth } from './dom.js';
import { renderLedger } from './entries.js';
import { monthYear, scopeName, weekdayDate } from './format.js';
import { glide, rise, soften } from './motion.js';
import { entrance } from './opening.js';
import { paintFilterChip, paintScope } from './rows.js';

// ---- Day by day: a calendar of everyday spending for the month in view. A tapped day keeps its figures showing. ----
let calPick = null;
// On opening, the colour runs over the month from its first corner to its last (CSS, by each day's --d).
entrance(els.calendar, { ms: 950, threshold: 0.4 });
let calKey = '';
let calShows = '';
export function renderCalendar() {
  const rv = state.review;
  if (calPick && calPick.slice(0, 7) !== rv.key) calPick = null;
  const cat = state.filter;
  const scope = state.catScope;
  const daily = dayTotals(rv, scope, cat);
  // The budget is for everyday spending, so its steps only fit that view.
  const heat = heatLevels(daily, !cat && scope === 'everyday' ? effBudget() : null, rv.dim);
  els.calScope.hidden = Boolean(cat);
  paintScope(els.calScope);
  paintFilterChip(els.calFilter);
  const lead = (new Date(state.view.y, state.view.m - 1, 1).getDay() + 6) % 7;
  const counts = new Map();
  for (const e of rv.inMonth) if (!cat || e.cat === cat) counts.set(e.date, (counts.get(e.date) || 0) + 1);
  const cells = Array.from({ length: lead }, () => h('span', { class: 'cal-blank', 'aria-hidden': 'true' }));
  let noSpend = 0;
  let spendDays = 0;
  const from = firstTracked(state.expenses, rv.key);
  for (let d = 1; d <= rv.dim; d++) {
    const date = `${rv.key}-${pad(d)}`;
    if (date > state.today) {
      cells.push(h('span', { class: 'cal-day is-future', data: { day: String(d), lv: '0' }, 'aria-hidden': 'true' }, String(d)));
      continue;
    }
    const cents = daily[d - 1];
    if (cents) spendDays += 1;
    else if (date < state.today && d >= from) noSpend += 1;
    const n = counts.get(date) || 0;
    const isToday = date === state.today;
    const label = `${weekdayDate(date)}${isToday ? ', today' : ''}: ${calAmount(cents)}${n ? `, ${plural(n, 'entry', 'entries')}` : ''}`;
    cells.push(h('button', { type: 'button', class: `cal-day${isToday ? ' is-today' : ''}`, data: { day: String(d), lv: String(heat.levels[d - 1]), date }, 'aria-pressed': String(date === calPick), 'aria-label': label }, String(d)));
  }
  // The same month in another view: the days stay and change colour, instead of being put in again.
  const key = `${monthKey(state.view)} ${state.today}`;
  const same = calKey === key && els.calendar.childElementCount === cells.length;
  const wave = same && calShows !== (cat || scope);
  calKey = key;
  calShows = cat || scope;
  if (same) {
    if (wave) els.calendar.classList.add('is-waving');
    cells.forEach((cell, i) => {
      const old = els.calendar.children[i];
      for (const a of ['data-lv', 'aria-pressed', 'aria-label']) if (cell.hasAttribute(a)) old.setAttribute(a, cell.getAttribute(a));
    });
    // Each day sets off now, with a wait of its own; what comes after this has none.
    if (wave) void els.calendar.offsetWidth;
    els.calendar.classList.remove('is-waving');
  } else {
    // Along the diagonal, each step a little shorter than the one before.
    cells.forEach((cell, i) => cell.style.setProperty('--d', `${Math.round(420 * (1 - (1 - (Math.floor(i / 7) + (i % 7)) / 12) ** 1.5))}ms`));
    els.calendar.replaceChildren(...cells);
  }
  els.calendar.setAttribute('aria-label', `${cat ? catName(cat) : scopeName(scope)} per day, ${monthYear(state.view)}`);
  els.calMeta.textContent = rv.isFuture ? 'Not started' : cat ? `on ${plural(spendDays, 'day', 'days')}` : plural(noSpend, 'no-spend day', 'no-spend days');
  const [c1, c2, c3] = heat.cuts;
  const any = daily.some((c) => c > 0);
  els.calKey.hidden = !any;
  if (any) {
    const item = (lv, text) => h('span', null, h('i', { data: { lv: String(lv) } }), text);
    const amt = c1 >= 500 ? whole : money; // whole units would read "≤S$0" when the steps are this small
    els.calKey.replaceChildren(item(0, 'None'), item(1, `≤${amt(c1)}`), item(2, `≤${amt(c2)}`), item(3, `≤${amt(c3)}`), item(4, `>${amt(c3)}`));
  }
  renderCalDetail();
}
// What a day's figure is called in the view the calendar is showing.
function calAmount(cents) {
  const cat = state.filter;
  if (cat) return cents ? `${money(cents)} on ${catName(cat)}` : `nothing on ${catName(cat)}`;
  if (state.catScope === 'everyday') return cents ? `${money(cents)} everyday` : 'no everyday spending';
  return cents ? `${money(cents)} ${state.catScope === 'all' ? 'with bills' : 'in all'}` : 'nothing spent';
}
function renderCalDetail() {
  els.calDetail.hidden = !calPick;
  if (!calPick) return;
  const rv = state.review;
  const cat = state.filter;
  const scope = state.catScope;
  const cents = dayTotals(rv, scope, cat)[Number(calPick.slice(8, 10)) - 1];
  const list = rv.inMonth.filter((e) => e.date === calPick && (!cat || e.cat === cat));
  const bits = [list.length ? plural(list.length, 'entry', 'entries') : 'nothing logged'];
  // Whatever that day has beyond the figure above.
  const other = cat ? 0 : total(list) - cents;
  if (other) bits.push(`${money(other)} ${scope === 'all' ? 'to the joint account' : 'in bills or the joint account'}`);
  const budget = effBudget();
  const share = budget && !cat && scope === 'everyday' ? budget / rv.dim : null;
  if (share && cents) bits.push(Math.round(cents - share) >= 100 ? `${whole(cents - share)} more than a day's budget` : Math.round(share - cents) >= 100 ? `${whole(share - cents)} under a day's budget` : "about a day's budget");
  els.calDetailText.replaceChildren(`${weekdayDate(calPick)} · ${calAmount(cents)}`, h('small', null, bits.join(' · ')));
  els.calSee.hidden = list.length === 0;
}

els.calendar.addEventListener('click', (ev) => {
  const day = ev.target.closest('.cal-day[data-date]');
  if (!day) return;
  const open = Boolean(calPick);
  calPick = calPick === day.dataset.date ? null : day.dataset.date;
  for (const b of els.calendar.querySelectorAll('.cal-day[data-date]')) b.setAttribute('aria-pressed', String(b.dataset.date === calPick));
  glide(renderCalDetail);
  if (open) soften(els.calDetailText);
  else rise(els.calDetail);
  // Keep the figures in sight, clear of the tab bar.
  if (calPick) els.calDetail.scrollIntoView({ behavior: smooth(), block: 'nearest' });
});
// To the day in the entries. A picked category stays picked, as the calendar shows it too; a search is cleared,
// so the day is always there.
els.calSee.addEventListener('click', () => {
  if (!calPick) return;
  state.search = '';
  els.search.value = '';
  state.searchAll = false;
  renderLedger();
  const group = els.ledger.querySelector(`.day[data-date="${calPick}"]`);
  if (!group) return;
  group.scrollIntoView({ behavior: smooth(), block: 'start' });
  const head = group.querySelector('.day-head');
  head.classList.remove('flash');
  void head.offsetWidth;
  head.classList.add('flash');
});
