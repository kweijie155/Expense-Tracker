// The list of entries, with search.
import { CAT_LABEL, total } from '../domain/categories.js';
import { addDays, isoDate, parseISO } from '../domain/dates.js';
import { normalize } from '../domain/text.js';
import { money, plain, state } from '../state.js';
import { els, h, mqNarrow } from './dom.js';
import { openEntrySheet } from './entry-form.js';
import { monthLong, monthShort, weekdayDate } from './format.js';
import { renderReview } from './redraw.js';
import { entryButton, paintFilterChip } from './rows.js';

export function renderLedger() {
  const rv = state.review;
  const month = monthLong(state.view);
  const q = normalize(state.search);
  const all = state.searchAll;
  let rows = all ? state.expenses : rv.inMonth;
  els.searchAll.setAttribute('aria-pressed', String(all));
  els.search.placeholder = mqNarrow.matches ? 'Search' : all ? 'Search all months' : `Search ${monthShort(state.view)}`;
  if (state.filter) rows = rows.filter((e) => e.cat === state.filter);
  if (q) rows = rows.filter((e) => normalize(e.note).includes(q) || normalize(CAT_LABEL[e.cat]).includes(q));
  els.entryCount.textContent = rows.length ? String(rows.length) : '';
  paintFilterChip(els.filterChip);
  els.exampleNote.hidden = !state.examples;
  els.ledgerHint.hidden = rows.length === 0;

  if (!rows.length) {
    const what = state.filter ? `${CAT_LABEL[state.filter]} entries` : 'entries';
    const where = all ? 'any month' : month;
    const title = q ? `No ${what} match "${state.search.trim()}"` : state.filter ? `No ${what} in ${where}` : all ? 'Nothing logged yet' : `Nothing logged in ${month} yet`;
    const body = q || state.filter
      ? h('button', { type: 'button', class: 'link-btn', 'data-action': 'clear-filter' }, 'Show all entries')
      : rv.isFuture ? 'This month has not started.' : 'Log one at the top of the page. It is saved in this browser straight away.';
    els.ledger.replaceChildren(h('div', { class: 'empty' }, h('p', { class: 'empty-title' }, title), h('p', { class: 'empty-body' }, body)));
    return;
  }

  const sorted = [...rows].sort((a, c) => c.date.localeCompare(a.date) || c.created - a.created);
  const groups = [];
  for (const e of sorted) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.date === e.date) lastGroup.items.push(e);
    else groups.push({ date: e.date, items: [e] });
  }
  const frag = document.createDocumentFragment();
  const yesterday = isoDate(addDays(parseISO(state.today), -1));
  for (const g of groups) {
    const text = g.date.slice(0, 4) === state.today.slice(0, 4) ? weekdayDate(g.date) : `${weekdayDate(g.date)} ${g.date.slice(0, 4)}`;
    const label = g.date === state.today ? `Today · ${text}` : g.date === yesterday ? `Yesterday · ${text}` : text;
    frag.append(
      h(
        'div',
        { class: 'day', data: { date: g.date } },
        h('h3', { class: 'day-head' }, h('span', null, label), h('span', { class: 'day-sum' }, plain(total(g.items)))),
        h('ul', null, g.items.map((e) => h('li', null, entryButton(e))))
      )
    );
  }
  const shownLabel = state.filter ? `${state.filter === 'bills' ? 'Bills' : CAT_LABEL[state.filter]} total${all ? ', all months' : ''}` : q ? 'Matching total' : all ? 'Total, all months' : `${month} total`;
  frag.append(h('div', { class: 'footing' }, h('span', { class: 'footing-label' }, shownLabel), h('span', { class: 'footing-amt' }, money(total(rows)))));
  els.ledger.replaceChildren(frag);
}

els.searchAll.addEventListener('click', () => {
  state.searchAll = !state.searchAll;
  renderLedger();
});

els.search.addEventListener('input', () => {
  state.search = els.search.value;
  renderLedger();
});
els.ledger.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-action="clear-filter"]')) {
    state.filter = null;
    state.search = '';
    els.search.value = '';
    renderReview();
    return;
  }
  const row = ev.target.closest('.entry');
  if (row) openEntrySheet(row.dataset.id);
});
