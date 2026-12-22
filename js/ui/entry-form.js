// Editing one expense.
import { CAT_LABEL, CATEGORIES } from '../domain/categories.js';
import { categorize, similarEntries } from '../domain/categorize.js';
import { isValidISO } from '../domain/dates.js';
import { parseAmount } from '../domain/money.js';
import { normalize, plural } from '../domain/text.js';
import { applySortOther, persistEntries, restoreCats } from '../storage/ledger.js';
import { amountForInput, decimals, forgetLearned, learnedNow, state } from '../state.js';
import { els, h, mqFine } from './dom.js';
import { clearErrors, fieldError, firstInvalid, radio, setRadio } from './forms.js';
import { render } from './redraw.js';
import { flash } from './rows.js';
import { closeSheet, openSheet } from './sheet.js';
import { toast } from './toast.js';

function moveFollowers(ids, cat) {
  const moved = [];
  for (const e of state.expenses) {
    if (!ids.includes(e.id) || e.cat === cat) continue;
    moved.push({ id: e.id, cat: e.cat, catSource: e.catSource });
    e.cat = cat;
    e.catSource = 'user';
  }
  forgetLearned();
  persistEntries();
  render();
  toast(`Moved ${plural(moved.length, 'entry', 'entries')} to ${CAT_LABEL[cat]}.`, {
    label: 'Undo',
    run: () => {
      restoreCats(moved);
      persistEntries();
      render();
    },
  });
}

export function openEntrySheet(id) {
  const e = state.expenses.find((x) => x.id === id);
  if (!e) return;
  state.editingId = id;
  state.editCatTouched = false;
  state.editOrig = { cat: e.cat, note: e.note, user: e.catSource === 'user' };
  clearErrors(els.entryForm);
  els.eAmount.value = amountForInput(e.cents);
  els.eNote.value = e.note;
  setRadio('eCat', e.cat);
  els.eDate.value = e.date;
  const bill = e.billId ? state.bills.find((b) => b.id === e.billId) : null;
  els.eBillNote.hidden = !e.billId;
  els.eBillNote.textContent = bill ? `Logged from the ${bill.name} bill. Deleting it marks that bill unpaid again.` : 'Logged from a bill.';
  openSheet(els.entryForm, 'Edit expense', mqFine.matches ? els.eAmount : null);
}
function onEntrySubmit(ev) {
  ev.preventDefault();
  clearErrors(els.entryForm);
  const cents = parseAmount(els.eAmount.value, decimals());
  const date = els.eDate.value;
  if (cents == null) fieldError(els.eAmount, els.eAmountBox, els.eAmountError, 'Enter an amount above 0, like 12.50.');
  if (!isValidISO(date)) fieldError(els.eDate, null, els.eDateError, 'Pick a date.');
  const bad = firstInvalid(els.entryForm);
  if (bad) return bad.focus();
  const e = state.expenses.find((x) => x.id === state.editingId);
  if (!e) {
    closeSheet();
    render();
    return toast('That entry no longer exists.');
  }
  const cat = radio('eCat') || e.cat;
  const note = els.eNote.value.trim().replace(/\s+/g, ' ').slice(0, 80) || CAT_LABEL[cat];
  const orig = state.editOrig || { cat: e.cat, note: e.note };
  // Picking a different category yourself is a correction, and it is remembered for next time.
  const corrected = state.editCatTouched && cat !== orig.cat;
  Object.assign(e, { cents, date, cat, note });
  if (corrected) e.catSource = 'user';
  forgetLearned();
  const sorted = corrected ? applySortOther() : [];
  const followers = corrected && normalize(note) === normalize(orig.note) ? similarEntries(state.expenses, e, orig.cat) : [];
  const saved = persistEntries();
  closeSheet();
  const [y, m] = date.split('-').map(Number);
  state.view = { y, m };
  if (state.filter && state.filter !== cat) state.filter = null;
  render();
  flash(e.id, true);
  if (!saved) return toast('Changed here, but storage is blocked.');
  if (!corrected) return toast('Changes saved.');
  if (followers.length) {
    const n = followers.length;
    const msg = `Saved as ${CAT_LABEL[cat]}. ${n} other “${note}” ${n === 1 ? 'entry is' : 'entries are'} still in ${CAT_LABEL[orig.cat]}.`;
    return toast(msg, { label: n === 1 ? 'Move it' : 'Move them', run: () => moveFollowers(followers.map((x) => x.id), cat) });
  }
  let msg = `Saved as ${CAT_LABEL[cat]}. It's picked automatically next time.`;
  if (sorted.length) msg += ` ${plural(sorted.length, 'entry', 'entries')} sorted out of Other.`;
  toast(msg, sorted.length ? { label: 'Undo', run: () => { restoreCats(sorted, true); persistEntries(); render(); toast('Kept in Other.'); } } : undefined);
}
function onEntryDelete() {
  const i = state.expenses.findIndex((x) => x.id === state.editingId);
  closeSheet();
  if (i < 0) return render();
  const [removed] = state.expenses.splice(i, 1);
  forgetLearned();
  const saved = persistEntries();
  render();
  toast(`Deleted ${removed.note}.${saved ? '' : ' Storage is blocked.'}`, {
    label: 'Undo',
    run: () => {
      state.expenses.push(removed);
      forgetLearned();
      persistEntries();
      render();
      flash(removed.id);
    },
  });
}

els.eCats.replaceChildren(...CATEGORIES.map(([id, label]) => h('label', { class: 'chip' }, h('input', { type: 'radio', name: 'eCat', id: `eCat-${id}`, value: id }), h('span', null, label))));

els.entryForm.addEventListener('submit', onEntrySubmit);
els.eDelete.addEventListener('click', onEntryDelete);
// While editing, a new description picks its category too, until you pick one yourself.
els.eNote.addEventListener('input', () => {
  if (state.editCatTouched || !state.editOrig || state.editOrig.user) return;
  const r = categorize(els.eNote.value, learnedNow());
  if (r) setRadio('eCat', r.cat);
});
els.eCats.addEventListener('change', () => {
  state.editCatTouched = true;
});
