// By category: the list under the donut, limits, and the Everyday / With bills / Everything switch.
import { catName } from '../domain/categories.js';
import { parseISO } from '../domain/dates.js';
import { categorySummary, limitRows, scopeHasBills, scopeHasJoint, SCOPES } from '../domain/insights.js';
import { plural } from '../domain/text.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { effLimits, money, state, whole } from '../state.js';
import { renderCalendar } from './calendar.js';
import { els, h } from './dom.js';
import { arrowPct, monthLong, range, scopeName, shareText } from './format.js';
import { coin, shades } from './icons.js';
import { glide, play, pop } from './motion.js';
import { entrance } from './opening.js';
import { renderReview } from './redraw.js';
import { paintScope } from './rows.js';
import { showEntries } from './tabs.js';
import { whyLine } from './why.js';
import { renderDonut, setCenter } from '../charts/donut.js';

// The bars grow one after the other on opening (CSS). After that a bar goes from its last length to the new one, and
// rows that change places slide there.
const barsIn = entrance(els.breakdown, { ms: 950, threshold: 0.12 });
const rowKey = (li) => {
  const row = li.querySelector('.cat-row');
  return row ? row.dataset.cat : `after ${li.className} ${state.filter}`;
};
const bars = () => new Map([...els.breakdown.querySelectorAll('.cat-row')].map((row) => [row.dataset.cat, row.querySelector('.meter span')]).filter(([, bar]) => bar));
function redrawRows(items) {
  const was = barsIn.idle ? new Map([...bars()].map(([cat, bar]) => [cat, bar.getBoundingClientRect().width])) : new Map();
  glide(() => els.breakdown.replaceChildren(...items), { of: () => [...els.breakdown.children], key: rowKey, base: els.catCard, ms: 360, far: 100 });
  for (const [cat, bar] of was.size ? bars() : []) {
    const before = was.get(cat) || 0;
    const now = bar.getBoundingClientRect().width;
    if (now && Math.abs(before - now) >= 1) play(bar, [{ transform: `scaleX(${(before / now).toFixed(4)})` }, { transform: 'none' }], { ms: 560, kind: 'bar' });
  }
}

function catRow(c, outside, lim) {
  const { cat, cents, share, change, before, now, count } = c;
  const label = catName(cat);
  const active = state.filter === cat;
  let delta = '';
  let cls = 'cat-delta';
  if (change != null && Math.abs(change) >= 0.005) {
    delta = arrowPct(change);
    // Colour only the moves worth acting on (at least 30 and at least 25%), the same rule as the focus card.
    // The joint account is a set amount going in, not spending, so its moves stay neutral.
    if (cat !== 'joint' && Math.abs(now - before) >= 3000 && Math.abs(change) >= 0.25) cls += change > 0 ? ' up' : ' down';
  } else if (change != null) delta = 'Same';
  else if (!outside && before === 0) delta = 'New';
  const entries = c.auto ? 'monthly amount' : plural(count, 'entry', 'entries');
  let sub = outside ? `${entries}, not in the chart` : `${shareText(share)} · ${entries}`;
  let limText = '';
  const capped = Boolean(lim && !outside);
  if (capped) {
    limText = lim.left < 0 ? `${whole(-lim.left)} over ${whole(lim.limit)} limit` : `${whole(lim.left)} left of ${whole(lim.limit)}`;
    sub = [count ? `${shareText(share)} · ` : '', h('span', { class: `lv-${lim.level}` }, limText)];
  }
  const of = scopeName(state.catScope).toLowerCase();
  return h(
    'button',
    {
      type: 'button',
      class: `cat-row${capped ? ' has-limit' : ''}`,
      'aria-pressed': String(active),
      data: { cat },
      'aria-label': `${label}, ${money(cents)}${outside ? '' : `, ${shareText(share)} of ${of}`}, ${entries}${limText ? `, ${limText}` : ''}. ${active ? 'Show all entries' : 'Show only these entries'}`,
    },
    coin(cat),
    h('span', { class: 'cat-name' }, label),
    h('span', { class: 'cat-amt' }, money(cents)),
    h('span', { class: cls }, delta),
    h('span', { class: 'cat-sub' }, sub),
    outside
      ? null
      : capped
        ? h('span', { class: `meter is-limit lv-${lim.level}`, 'aria-hidden': 'true' }, h('span', { style: `--w: ${(Math.min(1, lim.used) * 100).toFixed(2)}%` }))
        : h('span', { class: 'meter', 'aria-hidden': 'true' }, h('span', { class: 'is-cat', style: `--w: ${(share * 100).toFixed(2)}%; ${shades(cat)}` }))
  );
}

export function renderBreakdown() {
  const rv = state.review;
  const scope = state.catScope;
  const all = scope !== 'everyday';
  const sum = categorySummary(rv, scope);
  els.catMeta.textContent = `vs ${rv.partial ? range(rv.cutoff, rv.prev) : monthLong(rv.prev)}`;
  paintScope(els.catCard);
  els.breakdown.classList.toggle('is-filtered', Boolean(state.filter));
  renderDonut(sum);
  const t = parseISO(state.today);
  const limits = rv.isFuture ? [] : limitRows(state.expenses, effLimits(), state.view, t);
  const limOf = new Map(limits.map((r) => [r.cat, r]));
  const items = [];
  // Right under the row you picked: why it moved, and the way to its entries, further down the Month tab.
  const showLink = (c) => {
    if (state.filter !== c.cat || !c.count) return;
    const what = c.cat === 'bills' ? ['bill payment', 'bill payments'] : [`${catName(c.cat)} entry`, `${catName(c.cat)} entries`];
    const text = c.count === 1 ? `See the ${what[0]}` : `See ${c.count} ${what[1]}`;
    const why = rv.isFuture ? null : whyLine(c.cat, { ...rv, ...state.view }, false);
    items.push(h('li', { class: 'cat-show' }, why && h('p', { class: 'cat-why explain' }, ...why), h('button', { type: 'button', id: 'catShow', class: 'link-btn' }, text, h('span', { 'aria-hidden': 'true' }, ' ↓'))));
  };
  for (const c of sum.rows) {
    items.push(h('li', null, catRow(c, false, limOf.get(c.cat))));
    showLink(c);
  }
  // A capped category with nothing spent yet still shows, so the whole limit is visible as left.
  const shown = new Set(sum.rows.map((r) => r.cat));
  for (const r of limits) {
    if (shown.has(r.cat)) continue;
    items.push(h('li', null, catRow({ cat: r.cat, cents: 0, share: 0, change: null, before: 1, now: 0, count: 0 }, false, r)));
  }
  if (!items.length) items.push(h('li', { class: 'cat-empty' }, all ? `Nothing spent in ${monthLong(state.view)}.` : `No everyday spending in ${monthLong(state.view)}.`));
  if (!scopeHasBills(scope) && rv.bills.cents) {
    items.push(h('li', { class: 'bills-line' }, catRow(rv.bills, true)));
    showLink(rv.bills);
  }
  if (!scopeHasJoint(scope) && rv.joint.cents) items.push(h('li', { class: 'bills-line' }, catRow(rv.joint, true)));
  redrawRows(items);
}

function setScope(scope) {
  state.catScope = SCOPES.includes(scope) ? scope : 'everyday';
  prefs.catScope = state.catScope;
  savePrefs();
  glide(() => {
    renderCalendar();
    renderBreakdown();
  });
}

// Tapping the picked one lets go of it.
function pickCategory(cat) {
  state.filter = state.filter === cat ? null : cat;
  glide(renderReview);
  if (state.filter) pop(els.breakdown.querySelector(`[data-cat="${state.filter}"] .coin`), 0.75);
}
els.breakdown.addEventListener('click', (ev) => {
  if (ev.target.closest('#catShow')) return showEntries();
  const row = ev.target.closest('.cat-row');
  if (!row) return;
  pickCategory(row.dataset.cat);
});
for (const chip of [els.filterChip, els.calFilter]) {
  chip.addEventListener('click', () => {
    pickCategory(null);
  });
}

for (const box of [els.calScope, els.catCard]) {
  box.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-scope]');
    if (b) setScope(b.dataset.scope);
  });
}
els.donutWrap.addEventListener('click', (ev) => {
  const slice = ev.target.closest && ev.target.closest('.slice');
  if (!slice) return;
  pickCategory(slice.dataset.cat);
});
els.donutWrap.addEventListener('pointerover', (ev) => {
  const slice = ev.pointerType === 'mouse' && ev.target.closest && ev.target.closest('.slice');
  if (slice) setCenter(slice.dataset.cat);
});
els.donutWrap.addEventListener('pointerleave', () => setCenter(state.filter));
els.breakdown.addEventListener('pointerover', (ev) => {
  const row = ev.pointerType === 'mouse' && ev.target.closest && ev.target.closest('.cat-row');
  if (row) setCenter(row.dataset.cat);
});
els.breakdown.addEventListener('pointerleave', () => setCenter(state.filter));
els.breakdown.addEventListener('focusin', (ev) => {
  const row = ev.target.closest('.cat-row');
  if (row) setCenter(row.dataset.cat);
});
els.breakdown.addEventListener('focusout', () => setCenter(state.filter));
