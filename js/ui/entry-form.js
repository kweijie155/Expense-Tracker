// Editing one expense.
import { keepUntied, linkPayment, paymentPeriod, periodAt, settlesBill } from '../domain/bills.js';
import { CAT_LABEL, CATEGORIES } from '../domain/categories.js';
import { categorize, similarEntries } from '../domain/categorize.js';
import { isoDate, isValidISO, monthKey, shiftMonth } from '../domain/dates.js';
import { amountProblem, parseAmount } from '../domain/money.js';
import { unlinkBill } from '../domain/records.js';
import { correctAmount } from '../domain/refunds.js';
import { normalize, plural } from '../domain/text.js';
import { applySortOther, persist, restoreCats } from '../storage/ledger.js';
import { amountForInput, decimals, forgetLearned, learnedNow, money, state } from '../state.js';
import { els, h, mqFine } from './dom.js';
import { notSaved } from './format.js';
import { clearErrors, radio, setRadio, validate } from './forms.js';
import { coin } from './icons.js';
import { leave } from './motion.js';
import { render } from './redraw.js';
import { flash } from './rows.js';
import { closeSheet, openSheet, sheetIcon } from './sheet.js';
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
  persist();
  render();
  toast(`Moved ${plural(moved.length, 'entry', 'entries')} to ${CAT_LABEL[cat]}.`, {
    label: 'Undo',
    run: () => {
      restoreCats(moved);
      persist();
      render();
    },
  });
}

// The bill part of the form: which bill an entry under Bills pays, for which month, and whether that settles it.
let forTouched = false;
const billById = (id) => state.bills.find((b) => b.id === id) || null;
const periodName = (p, month = 'long') => (p.length === 4 ? p : new Date(Number(p.slice(0, 4)), Number(p.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month, year: 'numeric' }));
function drawPeriods(keep) {
  const bill = billById(els.eBill.value);
  if (!bill) return;
  const at = periodAt(bill, isValidISO(els.eDate.value) ? els.eDate.value : isoDate(new Date()));
  const step = (p, n) => (p.length === 4 ? String(Number(p) + n) : monthKey(shiftMonth({ y: Number(p.slice(0, 4)), m: Number(p.slice(5)) }, n)));
  const list = [...new Set([step(at, -1), at, step(at, 1), keep || at])].sort();
  els.eFor.replaceChildren(...list.map((p) => h('option', { value: p }, periodName(p, 'short'))));
  els.eFor.value = keep || at;
}
function drawBillPart() {
  const e = state.expenses.find((x) => x.id === state.editingId);
  if (!e) return;
  const inBills = radio('eCat') === 'bills';
  const bill = inBills ? billById(els.eBill.value) : null;
  const was = billById(e.billId);
  els.eBillWrap.hidden = !inBills || !state.bills.length;
  els.eForWrap.hidden = !bill;
  const cents = parseAmount(els.eAmount.value, decimals(), state.currency);
  const less = Boolean(bill) && cents != null && cents < bill.cents;
  els.eSettlesWrap.hidden = !less;
  if (less) els.eSettlesText.textContent = `Counts as fully paid, though the bill is usually ${money(bill.cents)}`;
  // Leaving Bills lets go of the bill. Say so before it is saved.
  const leaving = Boolean(was) && !bill;
  els.eBillNote.hidden = !was;
  els.eBillNote.classList.toggle('is-warn', leaving);
  if (was) {
    const what = `the ${was.name} payment for ${periodName(paymentPeriod(was, e))}`;
    els.eBillNote.textContent = leaving ? `Once saved, this no longer counts as ${what}.` : `This is ${what}. Deleting it marks that bill unpaid again.`;
  }
}
// What the form says about the bill, put on the entry. True when it let go of one.
function applyBillPart(e) {
  const was = e.billId;
  const bill = e.cat === 'bills' ? billById(els.eBill.value) : null;
  if (bill) linkPayment(e, bill.id, els.eFor.value, e.cents >= bill.cents || els.eSettles.checked);
  else if (was && e.cat === 'bills') keepUntied(e);
  else if (was || e.cat !== 'bills') unlinkBill(e);
  return Boolean(was) && !bill;
}

export function openEntrySheet(id, tile = null) {
  const e = state.expenses.find((x) => x.id === id);
  if (!e) return;
  state.editingId = id;
  state.editCatTouched = false;
  state.editOrig = { cat: e.cat, note: e.note, user: e.catSource === 'user' };
  clearErrors(els.entryForm);
  els.eAmount.value = amountForInput(e.cents);
  els.eBackNote.hidden = !e.back;
  if (e.back) els.eBackNote.textContent = `${money(e.back)} of it came back. It was ${money(e.cents + e.back)}.`;
  els.eNote.value = e.note;
  setRadio('eCat', e.cat);
  els.eDate.value = e.date;
  els.eBill.replaceChildren(h('option', { value: '' }, 'None'), ...state.bills.map((b) => h('option', { value: b.id }, b.name)));
  els.eBill.value = e.billId || '';
  els.eSettles.checked = Boolean(e.billId) && settlesBill(e);
  forTouched = false;
  drawPeriods(e.billId ? paymentPeriod(billById(e.billId), e) : null);
  drawBillPart();
  openSheet(els.entryForm, 'Edit expense', mqFine.matches ? els.eAmount : null, e.cat, tile);
}
function onEntrySubmit(ev) {
  ev.preventDefault();
  const readCents = () => parseAmount(els.eAmount.value, decimals(), state.currency);
  if (!validate(els.entryForm, [
    { input: els.eAmount, box: els.eAmountBox, msg: els.eAmountError, check: () => (readCents() == null ? amountProblem(els.eAmount.value, decimals(), state.currency) : '') },
    { input: els.eDate, msg: els.eDateError, check: () => (isValidISO(els.eDate.value) ? '' : 'Pick a date.') },
  ])) return undefined;
  const cents = readCents();
  const date = els.eDate.value;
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
  const before = { ...e };
  Object.assign(correctAmount(e, cents), { date, cat, note });
  const letGo = applyBillPart(e) ? billById(before.billId) : null;
  if (corrected) e.catSource = 'user';
  forgetLearned();
  const sorted = corrected ? applySortOther() : [];
  const followers = corrected && normalize(note) === normalize(orig.note) ? similarEntries(state.expenses, e, orig.cat) : [];
  const saved = persist();
  closeSheet();
  const [y, m] = date.split('-').map(Number);
  state.view = { y, m };
  if (state.filter && state.filter !== cat) state.filter = null;
  render();
  flash(e.id, true);
  if (!saved) return toast(notSaved());
  if (letGo) {
    return toast(`${corrected ? `Saved as ${CAT_LABEL[cat]}` : 'Saved'}. It no longer counts as the ${letGo.name} payment for ${periodName(paymentPeriod(letGo, before))}.`, {
      label: 'Undo',
      run: () => {
        const now = state.expenses.find((x) => x.id === before.id);
        if (!now) return;
        for (const k of Object.keys(now)) delete now[k];
        Object.assign(now, before);
        restoreCats(sorted);
        forgetLearned();
        persist();
        render();
        flash(now.id);
      },
    }, 8000);
  }
  if (!corrected) return toast('Changes saved.');
  if (followers.length) {
    const n = followers.length;
    const msg = `Saved as ${CAT_LABEL[cat]}. ${n} other “${note}” ${n === 1 ? 'entry is' : 'entries are'} still in ${CAT_LABEL[orig.cat]}.`;
    return toast(msg, { label: n === 1 ? 'Move it' : 'Move them', run: () => moveFollowers(followers.map((x) => x.id), cat) });
  }
  let msg = `Saved as ${CAT_LABEL[cat]}. It's picked automatically next time.`;
  if (sorted.length) msg += ` ${plural(sorted.length, 'entry', 'entries')} sorted out of Other.`;
  toast(msg, sorted.length ? { label: 'Undo', run: () => { restoreCats(sorted, true); persist(); render(); toast('Kept in Other.'); } } : undefined);
}
function onEntryDelete() {
  const i = state.expenses.findIndex((x) => x.id === state.editingId);
  closeSheet();
  if (i < 0) return render();
  const row = els.ledger.querySelector(`[data-id="${CSS.escape(state.expenses[i].id)}"]`);
  leave(row && row.closest('li'));
  const [removed] = state.expenses.splice(i, 1);
  forgetLearned();
  const saved = persist();
  render();
  toast(`Deleted ${removed.note}.${saved ? '' : ` ${notSaved()}`}`, {
    label: 'Undo',
    run: () => {
      state.expenses.push(removed);
      forgetLearned();
      persist();
      render();
      flash(removed.id);
    },
  });
}

els.eCats.replaceChildren(...CATEGORIES.map(([id, label]) => h('label', { class: 'chip' }, h('input', { type: 'radio', name: 'eCat', id: `eCat-${id}`, value: id }), h('span', null, coin(id), label))));

els.entryForm.addEventListener('submit', onEntrySubmit);
els.eDelete.addEventListener('click', onEntryDelete);
// While editing, a new description picks its category too, until you pick one yourself.
els.eNote.addEventListener('input', () => {
  if (state.editCatTouched || !state.editOrig || state.editOrig.user || els.eBill.value) return;
  const r = categorize(els.eNote.value, learnedNow());
  if (r) {
    setRadio('eCat', r.cat);
    sheetIcon(r.cat);
  }
  drawBillPart();
});
els.eCats.addEventListener('change', () => {
  state.editCatTouched = true;
  sheetIcon(radio('eCat'));
  drawBillPart();
});
els.eAmount.addEventListener('input', drawBillPart);
els.eBill.addEventListener('change', () => {
  forTouched = false;
  els.eSettles.checked = false;
  drawPeriods(null);
  drawBillPart();
});
els.eFor.addEventListener('change', () => { forTouched = true; });
// The month it counts for follows the date, unless it was picked or already differed from it.
els.eDate.addEventListener('change', () => {
  const e = state.expenses.find((x) => x.id === state.editingId);
  const bill = billById(els.eBill.value);
  if (!e || !bill) return;
  const apart = e.billId === bill.id && paymentPeriod(bill, e) !== periodAt(bill, e.date);
  drawPeriods(forTouched || apart ? els.eFor.value : null);
});
