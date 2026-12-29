// The Bills card: what is due, marking paid, and offering a repeating expense as a bill.
import { linkPayment, planMarkPaid, repeatingBills } from '../domain/bills.js';
import { total } from '../domain/categories.js';
import { isoDate } from '../domain/dates.js';
import { uid } from '../domain/ids.js';
import { joinAnd, ordinal, plural } from '../domain/text.js';
import { persist } from '../storage/ledger.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { forgetLearned, money, plain, state } from '../state.js';
import { openBillSheet } from './bill-form.js';
import { els, h, ICON, svgNode } from './dom.js';
import { monthShort, notSaved, shortDate } from './format.js';
import { draw, glide, leave, play, rise, soften } from './motion.js';
import { entrance } from './opening.js';
import { render } from './redraw.js';
import { toast } from './toast.js';

// On opening, the rows come in one after the other (CSS).
entrance(els.billsList, { ms: 850, threshold: 0.1 });
// How long the rows wait before they close up behind one that is being ticked off.
let hold = 0;
const rowKey = (li) => {
  const main = li.querySelector('.bill-main');
  return main ? main.dataset.bill : li.className;
};
const FADE = [{ opacity: 1 }, { opacity: 0 }];
const paidLeaf = () => h('span', { class: 'leaf lv-good is-paid', 'aria-hidden': 'true' }, svgNode(ICON.check));
// The next leaf falls open, and its tick is drawn.
function turnLeaf(leaf, delay = 0) {
  play(leaf, [{ transform: 'perspective(200px) rotateX(-85deg)' }, { transform: 'none' }], { ms: 420, delay });
  draw(leaf, { ms: 300, delay: delay + 130 });
}
const rowOf = (id) => { const main = els.billsList.querySelector(`[data-bill="${CSS.escape(id)}"]`); return main && main.closest('li'); };

export function renderBills() {
  const rows = state.dash.billRows;
  const monthlyTotal = total(state.bills.filter((x) => x.freq !== 'yearly'));
  const setAside = Math.round(total(state.bills.filter((x) => x.freq === 'yearly')) / 12);
  els.billsSummary.textContent = rows.length
    ? `${money(monthlyTotal)} a month${setAside ? `, plus ${money(setAside)} a month set aside for yearly bills` : ''}.`
    : 'Add rent, utilities and subscriptions. They are kept out of your daily allowance, and you can mark each one paid in a tap.';
  const order = { overdue: 0, today: 1, soon: 2, later: 3, scheduled: 4, paid: 5, upcoming: 6 };
  const sorted = [...rows].sort((a, c) => order[a.status] - order[c.status] || a.dueISO.localeCompare(c.dueISO));
  const isOpen = (x) => order[x.status] < order.scheduled;
  const open = sorted.filter(isOpen);
  const rest = sorted.filter((x) => !isOpen(x));
  const count = (status) => rest.filter((x) => x.status === status).length;
  const items = open.map(billRow);
  if (!open.length && rows.length) items.push(h('li', { class: 'bills-clear' }, paidLeaf(), count('scheduled') ? 'Every bill due this month is paid or scheduled.' : 'Every bill due this month is paid.'));
  const wasClear = !els.billsList.childElementCount || els.billsList.querySelector('.bills-clear');
  if (rest.length) {
    const parts = joinAnd([['scheduled', 'scheduled'], ['paid', 'paid'], ['upcoming', 'yearly']].filter(([s]) => count(s)).map(([s, word]) => `${count(s)} ${word}`));
    items.push(h('li', { class: 'bills-toggle' }, h('button', { type: 'button', class: 'link-btn', 'aria-expanded': String(state.billsOpen), data: { toggle: 'bills' } }, `${state.billsOpen ? 'Hide' : 'Show'} ${parts}`)));
    if (state.billsOpen) items.push(...rest.map(billRow));
  }
  glide(() => els.billsList.replaceChildren(...items), { of: () => [...els.billsList.children], key: rowKey, base: els.billsList, delay: hold });
  const clear = wasClear ? null : els.billsList.querySelector('.bills-clear');
  if (clear) {
    const at = hold ? hold + 200 : 0; // after the row that was here
    rise(clear, at);
    turnLeaf(clear.querySelector('.leaf'), at + 60);
  }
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
      else if (x.status === 'scheduled') when = `Dated ${shortDate(x.paidDate)}`;
      else if (x.status === 'overdue') { when = `Overdue since ${shortDate(x.dueISO)}`; level = 'alert'; }
      else if (x.status === 'today') { when = 'Due today'; level = 'watch'; }
      else if (x.status === 'soon') { when = `Due in ${plural(x.daysUntil, 'day', 'days')}`; level = x.daysUntil <= 3 ? 'watch' : 'steady'; }
      else if (x.status === 'later') when = `Due ${shortDate(x.dueISO)}`;
      else when = `Yearly, next ${monthShort({ y: +x.dueISO.slice(0, 4), m: +x.dueISO.slice(5, 7) })} ${x.dueISO.slice(0, 4)}`;
      const quiet = x.status === 'paid' || x.status === 'upcoming';
      const side = quiet
        ? h('span', { class: 'sr-only' }, x.status === 'paid' ? 'Paid' : '')
        : x.status === 'scheduled'
          ? h('span', { class: 'bill-done' }, 'Scheduled')
          : h('button', { type: 'button', class: 'bill-pay', data: { pay: x.id }, 'aria-label': x.part ? `Pay the rest of ${x.name}, ${money(x.left)}` : `Mark ${x.name} paid` }, x.part ? 'Pay rest' : 'Mark paid');
      const part = x.part && x.dueThisMonth ? h('span', { class: 'bill-part' }, `${plain(x.paidCents + x.laterCents)} of ${plain(x.cents)} paid`) : null;
      // The day it is due, as a leaf of a calendar. Paid: a tick.
      const paid = x.status === 'paid';
      const leaf = paid ? paidLeaf() : h('span', { class: `leaf lv-${level}`, 'aria-hidden': 'true' }, String(Number(x.dueISO.slice(8))));
      return h(
        'li',
        { class: `bill${quiet ? ' is-quiet' : ''}` },
        leaf,
        h('button', { type: 'button', class: 'bill-main', data: { bill: x.id }, 'aria-label': `Edit ${x.name}` }, h('span', { class: 'bill-name' }, x.name), h('span', { class: `bill-when lv-${level}` }, when), part),
        h('span', { class: 'bill-amt' }, plain(part ? x.left : x.cents)),
        side
      );
}

function markPaid(billId) {
  const b = state.bills.find((x) => x.id === billId);
  if (!b) return;
  const plan = planMarkPaid(state.bills, state.expenses, b.id, new Date());
  // Payments that are already here, for example brought over from another copy, get tied to the bill.
  for (const e of state.expenses) if (plan.link.includes(e.id)) linkPayment(e, b.id, plan.period, plan.cents == null);
  if (plan.cents == null) {
    if (plan.link.length) persist();
    render();
    return toast(plan.scheduled ? `${b.name} already has a payment dated ${shortDate(plan.date)}.` : `${b.name} is already paid: ${money(plan.paidCents)} on ${shortDate(plan.date)}.`);
  }
  const entry = { id: uid(), created: Date.now(), date: isoDate(new Date()), note: b.name, cat: 'bills', cents: plan.cents };
  linkPayment(entry, b.id, plan.period, true);
  state.expenses.push(entry);
  forgetLearned();
  const saved = persist();
  // Its tick draws where the button was. Then it goes, and the rows under it close up. With the paid ones showing, it
  // slides down to them instead.
  if (!state.billsOpen) {
    leave(rowOf(b.id), {
      key: b.id,
      delay: 480,
      ms: 240,
      dress: (copy) => {
        const pay = copy.querySelector('.bill-pay');
        const tick = h('span', { class: 'bill-done' }, svgNode(ICON.check));
        if (pay) pay.replaceWith(tick);
        draw(tick, { ms: 300 });
        const leaf = paidLeaf();
        copy.querySelector('.leaf').replaceWith(leaf);
        turnLeaf(leaf);
        const when = copy.querySelector('.bill-when');
        when.replaceWith(h('span', { class: 'bill-when lv-good' }, `Paid ${shortDate(entry.date)}`));
        soften(copy.querySelector('.bill-when'));
      },
    });
    hold = 480;
  }
  glide(render, { delay: hold });
  hold = 0;
  if (state.billsOpen) turnLeaf(rowOf(b.id) && rowOf(b.id).querySelector('.leaf'), 60);
  toast(`${b.name} marked paid, ${money(entry.cents)}${plan.paidCents ? ' more' : ''}.${saved ? '' : ` ${notSaved()}`}`, {
    label: 'Undo',
    run: () => {
      state.expenses = state.expenses.filter((e) => e.id !== entry.id);
      forgetLearned();
      persist();
      render();
    },
  });
}

els.addBill.addEventListener('click', () => openBillSheet(null));
els.billsList.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-toggle="bills"]')) {
    if (state.billsOpen) for (const li of [...els.billsList.querySelectorAll('.bills-toggle ~ .bill')].slice(0, 8)) leave(li, { frames: FADE, ms: 140 });
    state.billsOpen = !state.billsOpen;
    return glide(renderBills);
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
  leave(els.billSuggest);
  glide(renderBillSuggest);
  toast(`Okay, ${sg.name} won't be suggested again.`, {
    label: 'Undo',
    run: () => {
      prefs.notBills = prefs.notBills.filter((k) => k !== sg.key);
      savePrefs();
      glide(renderBillSuggest);
    },
  });
});
