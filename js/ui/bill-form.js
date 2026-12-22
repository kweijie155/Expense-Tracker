// Adding or editing a bill.
import { linkPayment, periodAt } from '../domain/bills.js';
import { uid } from '../domain/ids.js';
import { amountProblem, parseAmount } from '../domain/money.js';
import { unlinkBill } from '../domain/records.js';
import { plural } from '../domain/text.js';
import { leaveExamples, persist, restoreCats } from '../storage/ledger.js';
import { amountForInput, decimals, forgetLearned, money, state } from '../state.js';
import { els, h, mqFine } from './dom.js';
import { notSaved } from './format.js';
import { clearErrors, fieldError, firstInvalid, radio, setRadio } from './forms.js';
import { render } from './redraw.js';
import { closeSheet, openSheet } from './sheet.js';
import { toast } from './toast.js';

function syncBillFreq() {
  els.bMonthWrap.hidden = radio('bFreq') !== 'yearly';
}
// from: a repeating entry offered as a bill (see renderBillSuggest). Its entries move to Bills when it's saved.
export function openBillSheet(id, from = null) {
  const b = id ? state.bills.find((x) => x.id === id) : null;
  state.editingBillId = b ? b.id : null;
  state.billFrom = !b && from ? from : null;
  clearErrors(els.billForm);
  els.bName.value = b ? b.name : from ? from.name : '';
  els.bAmount.value = b ? amountForInput(b.cents) : from ? amountForInput(from.cents) : '';
  els.bDay.value = b ? String(b.day) : from ? String(from.day) : '';
  els.bSuggestHint.hidden = !state.billFrom;
  if (state.billFrom) {
    const n = from.ids.length;
    els.bSuggestHint.textContent = from.billsCat
      ? `Its ${n} entries will count as this bill's payments.`
      : `Its ${n} entries move to Bills and count as this bill's payments, so they're no longer in everyday spending.`;
  }
  setRadio('bFreq', b && b.freq === 'yearly' ? 'yearly' : 'monthly');
  els.bMonth.value = String(b && b.month ? b.month : state.dash.m);
  syncBillFreq();
  els.bDelete.hidden = !b;
  const row = b ? state.dash.billRows.find((x) => x.id === b.id) : null;
  els.bPartWrap.hidden = !(row && row.part && row.dueThisMonth);
  if (!els.bPartWrap.hidden) els.bPartText.textContent = `${money(row.paidCents + row.laterCents)} paid so far, ${money(row.left)} left. If the bill came to less this time, that's all of it.`;
  openSheet(els.billForm, b ? 'Edit bill' : 'Add a bill', mqFine.matches ? els.bName : null);
}
function onBillSubmit(ev) {
  ev.preventDefault();
  clearErrors(els.billForm);
  const name = els.bName.value.trim().replace(/\s+/g, ' ').slice(0, 60);
  const cents = parseAmount(els.bAmount.value, decimals(), state.currency);
  const day = Number(els.bDay.value.trim());
  const freq = radio('bFreq') === 'yearly' ? 'yearly' : 'monthly';
  const month = Number(els.bMonth.value);
  if (!name) fieldError(els.bName, null, els.bNameError, 'Give the bill a name.');
  if (cents == null) fieldError(els.bAmount, els.bAmountBox, els.bAmountError, amountProblem(els.bAmount.value, decimals(), state.currency));
  if (!Number.isInteger(day) || day < 1 || day > 31) fieldError(els.bDay, null, els.bDayError, 'Pick a day from 1 to 31.');
  const bad = firstInvalid(els.billForm);
  if (bad) return bad.focus();
  const fields = { name, cents, day, freq, month: freq === 'yearly' ? month : null };
  const existing = state.editingBillId ? state.bills.find((x) => x.id === state.editingBillId) : null;
  const from = existing ? null : state.billFrom;
  state.billFrom = null;
  let bill = existing;
  if (existing) Object.assign(existing, fields);
  else {
    leaveExamples();
    bill = { id: uid(), created: Date.now(), ...fields };
    state.bills.push(bill);
  }
  // From a repeating entry: its past entries become this bill's payments.
  const moved = [];
  if (from) {
    for (const id of from.ids) {
      const e = state.expenses.find((x) => x.id === id);
      if (!e || e.billId) continue;
      moved.push({ id: e.id, cat: e.cat, catSource: e.catSource });
      e.cat = 'bills';
      linkPayment(e, bill.id, periodAt(bill, e.date), true);
      delete e.catSource;
    }
    if (moved.length) forgetLearned();
  }
  const saved = persist();
  closeSheet();
  render();
  if (!moved.length) return toast(saved ? `${name} saved.` : `${name}: ${notSaved()}`);
  toast(`${name} is now a bill${from.billsCat ? `, with ${plural(moved.length, 'payment', 'payments')} so far` : `. ${plural(moved.length, 'entry', 'entries')} moved to Bills`}.${saved ? '' : ` ${notSaved()}`}`, {
    label: 'Undo',
    run: () => {
      state.bills = state.bills.filter((x) => x.id !== bill.id);
      // By id: another tab may have saved since, which reloads every entry.
      const ids = new Set(moved.map((m) => m.id));
      for (const e of state.expenses) if (ids.has(e.id) && e.billId === bill.id) unlinkBill(e);
      restoreCats(moved);
      persist();
      render();
    },
  }, 8000);
}
function onBillDelete() {
  const i = state.bills.findIndex((x) => x.id === state.editingBillId);
  closeSheet();
  if (i < 0) return render();
  const [removed] = state.bills.splice(i, 1);
  // Its payments stay as Bills entries, tied to nothing.
  const were = new Map(state.expenses.filter((e) => e.billId === removed.id).map((e) => [e.id, { billFor: e.billFor, settles: e.settles }]));
  for (const e of state.expenses) if (were.has(e.id)) unlinkBill(e);
  persist();
  render();
  toast(`${removed.name} removed. Past payments stay in your entries.`, {
    label: 'Undo',
    run: () => {
      state.bills.push(removed);
      for (const e of state.expenses) if (were.has(e.id) && !e.billId && e.cat === 'bills') Object.assign(e, { billId: removed.id }, were.get(e.id));
      persist();
      render();
    },
  });
}

els.bMonth.replaceChildren(...Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1) }, new Date(2026, i, 1).toLocaleDateString('en-GB', { month: 'long' }))));

els.billForm.addEventListener('submit', onBillSubmit);
els.billForm.addEventListener('change', (ev) => {
  if (ev.target.name === 'bFreq') syncBillFreq();
});
els.bDelete.addEventListener('click', onBillDelete);
// The bill came to less than usual: what has been paid is all of it.
els.bSettle.addEventListener('click', () => {
  const row = state.dash.billRows.find((x) => x.id === state.editingBillId);
  closeSheet();
  if (!row) return render();
  const list = state.expenses.filter((e) => row.paidIds.includes(e.id));
  const before = list.map((e) => ({ ...e }));
  for (const e of list) linkPayment(e, row.id, row.period, true);
  const saved = persist();
  render();
  toast(saved ? `${row.name} counts as fully paid.` : notSaved(), {
    label: 'Undo',
    run: () => {
      for (const old of before) {
        const e = state.expenses.find((x) => x.id === old.id);
        if (!e) continue;
        unlinkBill(e);
        if (old.billId) linkPayment(e, old.billId, old.billFor, old.settles);
      }
      persist();
      render();
    },
  });
});
