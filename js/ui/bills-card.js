// The Bills card: what is due, marking paid, and offering a repeating expense as a bill.
import { planMarkPaid, repeatingBills } from '../domain/bills.js';
import { total } from '../domain/categories.js';
import { isoDate } from '../domain/dates.js';
import { uid } from '../domain/ids.js';
import { ordinal, plural } from '../domain/text.js';
import { persistEntries } from '../storage/ledger.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { forgetLearned, money, plain, state } from '../state.js';
import { openBillSheet } from './bill-form.js';
import { els, h, ICON, svgNode } from './dom.js';
import { monthShort, shortDate } from './format.js';
import { render } from './redraw.js';
import { toast } from './toast.js';

export function renderBills() {
  const rows = state.dash.billRows;
  const monthlyTotal = total(state.bills.filter((x) => x.freq !== 'yearly'));
  const setAside = Math.round(total(state.bills.filter((x) => x.freq === 'yearly')) / 12);
  els.billsSummary.textContent = rows.length
    ? `${money(monthlyTotal)} a month${setAside ? `, plus ${money(setAside)} a month set aside for yearly bills` : ''}.`
    : 'Add rent, utilities and subscriptions. They are kept out of your daily allowance, and you can mark each one paid in a tap.';
  const order = { overdue: 0, today: 1, soon: 2, later: 3, paid: 4, upcoming: 5 };
  const sorted = [...rows].sort((a, c) => order[a.status] - order[c.status] || a.dueISO.localeCompare(c.dueISO));
  const open = sorted.filter((x) => x.dueThisMonth && !x.paid);
  const rest = sorted.filter((x) => !(x.dueThisMonth && !x.paid));
  const items = open.map(billRow);
  if (!open.length && rows.length) items.push(h('li', { class: 'bills-clear' }, 'Every bill due this month is paid.'));
  if (rest.length) {
    const paid = rest.filter((x) => x.paid).length;
    const parts = [paid ? `${paid} paid` : '', rest.length - paid ? `${rest.length - paid} yearly` : ''].filter(Boolean).join(' and ');
    items.push(h('li', { class: 'bills-toggle' }, h('button', { type: 'button', class: 'link-btn', 'aria-expanded': String(state.billsOpen), data: { toggle: 'bills' } }, `${state.billsOpen ? 'Hide' : 'Show'} ${parts}`)));
    if (state.billsOpen) items.push(...rest.map(billRow));
  }
  els.billsList.replaceChildren(...items);
  renderBillSuggest();
}

let suggestShown = null;
function renderBillSuggest() {
  const sg = state.examples ? null : repeatingBills(state.expenses, state.bills, new Date(), prefs.notBills)[0] || null;
  suggestShown = sg;
  els.billSuggest.hidden = !sg;
  if (!sg) return;
  els.billSuggestText.textContent = sg.billsCat
    ? `${sg.name} is logged under Bills every month, ${sg.months} months running. Set it up as a bill to see when it's due and mark it paid in a tap.`
    : `${sg.name} looks like a monthly bill: ${money(sg.cents)} around the ${ordinal(sg.day)}, ${sg.months} months running.`;
}

function billRow(x) {
      let when;
      let level = 'none';
      if (x.status === 'paid') { when = `Paid ${shortDate(x.paidDate)}`; level = 'good'; }
      else if (x.status === 'overdue') { when = `Overdue since ${shortDate(x.dueISO)}`; level = 'alert'; }
      else if (x.status === 'today') { when = 'Due today'; level = 'watch'; }
      else if (x.status === 'soon') { when = `Due in ${plural(x.daysUntil, 'day', 'days')}`; level = x.daysUntil <= 3 ? 'watch' : 'steady'; }
      else if (x.status === 'later') when = `Due ${shortDate(x.dueISO)}`;
      else when = `Yearly, next ${monthShort({ y: +x.dueISO.slice(0, 4), m: +x.dueISO.slice(5, 7) })} ${x.dueISO.slice(0, 4)}`;
      const side = x.status === 'paid'
        ? h('span', { class: 'bill-done' }, svgNode(ICON.check), 'Paid')
        : x.status === 'upcoming'
          ? h('span', { class: 'bill-done' }, '')
          : h('button', { type: 'button', class: 'bill-pay', data: { pay: x.id }, 'aria-label': `Mark ${x.name} paid` }, 'Mark paid');
      return h(
        'li',
        { class: 'bill' },
        h('button', { type: 'button', class: 'bill-main', data: { bill: x.id }, 'aria-label': `Edit ${x.name}` }, h('span', { class: 'bill-name' }, x.name), h('span', { class: `bill-when lv-${level}` }, h('i'), when)),
        h('span', { class: 'bill-amt' }, plain(x.cents)),
        side
      );
}

function markPaid(billId) {
  const b = state.bills.find((x) => x.id === billId);
  if (!b) return;
  const plan = planMarkPaid(state.bills, state.expenses, b.id, new Date());
  if (plan && plan.kind !== 'add') {
    // Already paid, for example by an entry brought over from another copy: link it, never add a second one.
    const paid = state.expenses.find((x) => x.id === plan.id);
    if (plan.kind === 'link' && paid) {
      paid.billId = b.id;
      forgetLearned();
      persistEntries();
    }
    render();
    return toast(`${b.name} is already paid: ${money(paid ? paid.cents : b.cents)} on ${shortDate(plan.date)}.`);
  }
  const entry = { id: uid(), created: Date.now(), date: isoDate(new Date()), note: b.name, cat: 'bills', cents: b.cents, billId: b.id };
  state.expenses.push(entry);
  forgetLearned();
  const saved = persistEntries();
  render();
  toast(`${b.name} marked paid, ${money(b.cents)}.${saved ? '' : ' Storage is blocked.'}`, {
    label: 'Undo',
    run: () => {
      state.expenses = state.expenses.filter((e) => e.id !== entry.id);
      forgetLearned();
      persistEntries();
      render();
    },
  });
}

els.addBill.addEventListener('click', () => openBillSheet(null));
els.billsList.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-toggle="bills"]')) {
    state.billsOpen = !state.billsOpen;
    return renderBills();
  }
  const pay = ev.target.closest('[data-pay]');
  if (pay) return markPaid(pay.dataset.pay);
  const edit = ev.target.closest('[data-bill]');
  if (edit) openBillSheet(edit.dataset.bill);
});

els.billSuggestYes.addEventListener('click', () => {
  if (suggestShown) openBillSheet(null, suggestShown);
});
els.billSuggestNo.addEventListener('click', () => {
  const sg = suggestShown;
  if (!sg) return;
  prefs.notBills.push(sg.key);
  savePrefs();
  renderBillSuggest();
  toast(`Okay, ${sg.name} won't be suggested again.`, {
    label: 'Undo',
    run: () => {
      prefs.notBills = prefs.notBills.filter((k) => k !== sg.key);
      savePrefs();
      renderBillSuggest();
    },
  });
});
