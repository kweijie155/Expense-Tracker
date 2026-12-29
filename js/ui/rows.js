// Rows and chips used by more than one card.
import { CAT_LABEL } from '../domain/categories.js';
import { money, plain, state } from '../state.js';
import { els, h, ICON, smooth, svgNode } from './dom.js';
import { weekdayDate } from './format.js';
import { coin } from './icons.js';

export const contribLi = (r) =>
  h(
    'li',
    { class: 'contrib' },
    coin(r.icon),
    h('div', { class: 'contrib-main' }, h('span', { class: 'contrib-label' }, r.label), h('span', { class: 'contrib-detail' }, r.detail)),
    h('div', { class: 'contrib-side' }, h('span', { class: 'contrib-value' }, r.value), r.status ? h('span', { class: `status lv-${r.status.level}` }, h('i'), r.status.word) : null)
  );

// The Everyday / With bills / Everything switch sits on the calendar and on By category; both show the same choice.
export function paintScope(box) {
  for (const [i, b] of [...box.querySelectorAll('[data-scope]')].entries()) {
    const on = b.dataset.scope === state.catScope;
    b.setAttribute('aria-pressed', String(on));
    if (on) b.parentElement.dataset.at = String(i); // where the marker behind it slides to
  }
}
export function paintFilterChip(chip) {
  chip.hidden = !state.filter;
  if (!state.filter) return;
  const label = CAT_LABEL[state.filter];
  chip.replaceChildren(h('span', null, `Only ${label}`), svgNode(ICON.x));
  chip.setAttribute('aria-label', `Showing only ${label}. Show all entries`);
}

// dated: with its day, for a list that isn't grouped by day.
export function entryButton(e, dated = false) {
  return h(
    'button',
    { type: 'button', class: 'entry', data: { id: e.id }, 'aria-label': `${e.note}, ${CAT_LABEL[e.cat]}, ${dated ? `${weekdayDate(e.date)}, ` : ''}${money(e.cents)}${e.back ? `, ${money(e.back)} came back` : ''}. Edit` },
    coin(e.cat),
    h('span', { class: 'entry-main' }, h('span', { class: 'entry-desc' }, e.note), h('span', { class: 'entry-cat' }, dated ? `${CAT_LABEL[e.cat]} · ${weekdayDate(e.date)}` : CAT_LABEL[e.cat], e.back ? h('span', null, `· ${money(e.back)} back`) : null, e.billId ? h('span', { class: 'tag' }, 'Recurring') : null)),
    h('span', { class: 'entry-amt' }, plain(e.cents))
  );
}

export function flash(id, scroll = false) {
  const el = els.ledger.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  if (scroll) el.scrollIntoView({ behavior: smooth(), block: 'center' });
}
