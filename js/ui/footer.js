// Where the entries are kept, said at the foot of the page.
import { plural } from '../domain/text.js';
import { storage } from '../storage/browser-storage.js';
import { state } from '../state.js';
import { els } from './dom.js';
import { sheetNote } from './sync-panel.js';

// Where entries are kept. The phone build names its own address here, so two copies can be told apart.
const savedWhere = () => `on this phone for ${location.host}`;
export function storageText() {
  if (!storage.ok) return 'This browser is blocking storage, so entries disappear when the page closes. Back up everything to keep them.';
  if (state.examples) return `Showing examples. Your own entries are saved ${savedWhere()} as you add them.`;
  return `${plural(state.expenses.length, 'entry', 'entries')} and ${plural(state.bills.length, 'bill', 'bills')} saved ${savedWhere()}.${sheetNote()}`;
}
export function drawFooter() {
  els.storageNote.textContent = storageText();
  els.storageNote.classList.toggle('is-warn', !storage.ok);
  els.storageBanner.hidden = storage.ok;
}
