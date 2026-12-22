// Where the entries are kept, said at the foot of the page.
import { plural } from '../domain/text.js';
import { saving } from '../storage/ledger.js';
import { state } from '../state.js';
import { els } from './dom.js';
import { sheetNote } from './sync-panel.js';

// Where entries are kept. The phone build names its own address here, so two copies can be told apart.
const savedWhere = () => `on this phone for ${location.host}`;
const WHY = {
  blocked: 'This browser is blocking storage, so anything you log here disappears when the app closes.',
  full: "Your latest changes aren't saved yet: this phone's storage for the app is full. They disappear if the app closes before they are.",
  newer: 'A newer Pocket Ledger is open in another window, so changes here can\'t be saved. Close the app and open it again.',
  damaged: "Your latest changes aren't saved: the ledger on this phone was damaged while the app was open. Back up what's here, then open the app again.",
};
export function storageText() {
  if (!saving.durable) return `${WHY[saving.why] || WHY.full} Back up everything to keep them.`;
  if (state.examples) return `Showing examples. Your own entries are saved ${savedWhere()} as you add them.`;
  return `${plural(state.expenses.length, 'entry', 'entries')} and ${plural(state.bills.length, 'bill', 'bills')} saved ${savedWhere()}.${sheetNote()}`;
}
export function drawFooter() {
  const warn = !saving.durable && !state.recovery;
  els.storageNote.textContent = state.recovery ? '' : storageText();
  els.storageNote.classList.toggle('is-warn', warn);
  els.storageBannerText.textContent = warn ? WHY[saving.why] || WHY.full : '';
  els.storageBanner.hidden = !warn;
}
