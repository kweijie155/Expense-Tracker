// When the saved ledger can't be read properly: say so, keep it as it is, and let the owner choose how to carry on.
import { sanitizeSettings } from '../domain/records.js';
import { isoDate } from '../domain/dates.js';
import { joinAnd, plural } from '../domain/text.js';
import { carryOnWith, damagedCopy, setAsideCopies } from '../storage/ledger.js';
import { state } from '../state.js';
import { els } from './dom.js';
import { offerFile } from './export.js';
import { syncSymbols } from './forms.js';
import { restoreFile } from './import.js';
import { render } from './redraw.js';
import { sheetRestore, sync } from './sync-panel.js';
import { toast } from './toast.js';

let armed = 0;
const disarm = () => {
  clearTimeout(armed);
  armed = 0;
  els.recoveryEmpty.classList.remove('is-armed');
  els.recoveryEmpty.textContent = 'Start with an empty ledger';
};

export function drawRecovery() {
  const r = state.recovery;
  document.body.classList.toggle('is-recovering', Boolean(r));
  els.recoveryCard.hidden = !r;
  els.sAsideWrap.hidden = !setAsideCopies();
  if (!r) return;
  const newer = r.kind === 'newer';
  els.recoveryTitle.textContent = newer ? 'This ledger was saved by a newer Pocket Ledger' : "Your saved ledger can't be read properly";
  els.recoveryText.textContent = newer
    ? 'This window is running an older version, so it leaves the ledger alone. Close every Pocket Ledger window and open the app again.'
    : "Part of what's stored on this phone is damaged. Nothing has been changed or deleted, and nothing new is saved until you choose what to do.";
  const n = r.readable ? r.readable.expenses.length : 0;
  const b = r.readable ? r.readable.bills.length : 0;
  const lost = r.lost ? [r.lost.entries ? plural(r.lost.entries, 'entry', 'entries') : '', r.lost.bills ? plural(r.lost.bills, 'bill', 'bills') : ''].filter(Boolean) : [];
  const can = joinAnd([n ? plural(n, 'entry', 'entries') : '', b ? plural(b, 'bill', 'bills') : ''].filter(Boolean));
  els.recoveryFound.hidden = newer;
  els.recoveryFound.textContent = `${n + b ? `${can} can still be read.` : 'No entries can be read from it.'}${lost.length ? ` ${joinAnd(lost)} can't.` : ''}`;
  els.recoveryReload.hidden = !newer;
  els.recoverySave.hidden = newer;
  els.recoveryUse.hidden = newer || !(n + b);
  els.recoveryUse.textContent = `Carry on with ${can}`;
  els.recoveryFile.closest('label').hidden = newer;
  els.recoverySheet.hidden = newer || !sync.linked;
  els.recoveryEmpty.closest('.danger-zone').hidden = newer;
}

function finish(ledger, message) {
  const before = setAsideCopies();
  const why = carryOnWith(ledger, state.recovery.kept);
  if (why) {
    toast(why === 'aside' ? "There's no room to keep the damaged data on this phone. Save a copy of it first." : "This phone couldn't save it. Nothing was changed.", undefined, 8000);
    return;
  }
  syncSymbols();
  render();
  toast(`${message}${setAsideCopies() !== before ? ' The damaged data is kept: see Settings > Your data.' : ''}`, undefined, 8000);
}

els.recoveryReload.addEventListener('click', () => location.reload());
els.recoverySave.addEventListener('click', async () => {
  const ok = await offerFile({
    kind: 'json',
    filename: `pocket-ledger-damaged-${isoDate(new Date())}.json`,
    text: JSON.stringify(damagedCopy()),
    type: 'application/json',
    done: 'Saved a copy of the damaged data.',
    savedAs: 'Saved a copy of the damaged data.',
    cancelled: 'Nothing was saved.',
    copied: 'Copied the damaged data. Paste it somewhere safe.',
    title: 'Copy the damaged data',
  });
  if (ok && state.recovery) state.recovery.kept = true;
});
els.recoveryUse.addEventListener('click', () => {
  const l = state.recovery.readable;
  finish({ ...l, started: true }, `Carrying on with ${plural(l.expenses.length, 'entry', 'entries')}.`);
});
els.recoveryFile.addEventListener('change', () => restoreFile(els.recoveryFile));
els.recoverySheet.addEventListener('click', sheetRestore);
els.recoveryEmpty.addEventListener('click', () => {
  if (!armed) {
    els.recoveryEmpty.classList.add('is-armed');
    els.recoveryEmpty.textContent = 'Tap again to start empty';
    armed = setTimeout(disarm, 5000);
    return;
  }
  disarm();
  finish({ started: true, currency: state.currency, settings: sanitizeSettings(null), bills: [], expenses: [] }, 'Started an empty ledger.');
});
els.sAside.addEventListener('click', () => offerFile({
  kind: 'json',
  filename: `pocket-ledger-damaged-${isoDate(new Date())}.json`,
  text: setAsideCopies() || '[]',
  type: 'application/json',
  done: 'Saved the damaged ledger.',
  savedAs: 'Saved the damaged ledger.',
  cancelled: 'Nothing was saved.',
  copied: 'Copied the damaged ledger.',
  title: 'Copy the damaged ledger',
}));
