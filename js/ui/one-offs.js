// Big one-offs.
import { bigOneOffs } from '../domain/insights.js';
import { plural } from '../domain/text.js';
import { state, whole } from '../state.js';
import { els, h } from './dom.js';
import { openEntrySheet } from './entry-form.js';
import { monthLong, shareText } from './format.js';
import { entrance } from './opening.js';
import { entryButton } from './rows.js';

entrance(els.oneOffs, { ms: 600, threshold: 0.1 }); // its rows come in one after the other (CSS)

// Big one-offs: the month's large everyday entries under a name no other month has, right before the entries.
export function renderOneOffs() {
  const { items, more, total: sum, share } = bigOneOffs(state.expenses, state.view);
  els.oneOffCard.hidden = !items.length;
  if (!items.length) return;
  els.oneOffMeta.textContent = whole(sum);
  const month = monthLong(state.view);
  const which = more ? `The ${items.length} biggest of ${items.length + more} new items in ${month}` : `${plural(items.length, 'new item', 'new items')} in ${month}`;
  els.oneOffNote.textContent = `${which}, ${shareText(share)} of everyday spending.`;
  els.oneOffs.replaceChildren(...items.map((e) => h('li', null, entryButton(e, true))));
}

els.oneOffs.addEventListener('click', (ev) => {
  const row = ev.target.closest('.entry');
  if (row) openEntrySheet(row.dataset.id, row.querySelector('.coin'));
});
