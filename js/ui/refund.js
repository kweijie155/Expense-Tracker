// Money back, typed as "refund uniqlo 39.90": the preview shows which purchase it comes off, and + takes it off there.
import { isoDate } from '../domain/dates.js';
import { purchasesFor, takeBack } from '../domain/refunds.js';
import { normalize } from '../domain/text.js';
import { forgetLearned, money, state } from '../state.js';
import { persist } from '../storage/ledger.js';
import { els, h } from './dom.js';
import { notSaved, weekdayDate } from './format.js';
import { coin } from './icons.js';

const today = () => isoDate(new Date());
const dayOf = (e) => `${weekdayDate(e.date)}${e.date.slice(0, 4) === today().slice(0, 4) ? '' : ` ${e.date.slice(0, 4)}`}`;

// The purchases it may come off, and the one that was picked, or else the likeliest. why: there is none.
function planOf(p) {
  if (state.examples) return { list: [], from: null, why: 'Nothing of yours is logged yet', more: ', so there is nothing to take it off.' };
  const { list, most } = purchasesFor(state.expenses, p, today());
  const from = list.find((e) => e.id === state.quick.from) || list[0] || null;
  if (from) return { list, from, why: '', more: '' };
  if (most) return { list, from, why: `The biggest one was ${money(most.cents)}`, more: `. ${money(p.cents)} is more than any ${p.note} purchase here.` };
  if (p.note) return { list, from, why: `No purchase called "${p.note}" here`, more: '. If you paid this, leave out the word refund.' };
  return p.cents ? { list, from, why: `No purchase of exactly ${money(p.cents)} here`, more: '. Add what it was, like "refund uniqlo 39.90".' } : { list, from, why: '', more: '' };
}

export function paintRefund(p) {
  const { list, from, why } = planOf(p);
  const rest = !from || !p.cents ? why : p.cents === from.cents ? 'All of it, so the entry is removed' : `${money(from.cents)} becomes ${money(from.cents - p.cents)}`;
  els.qpNote.textContent = from ? from.note : p.note;
  els.qpSum.textContent = [p.sum, rest].filter(Boolean).join(' · ');
  els.quickAdd.setAttribute('aria-label', from && p.cents ? `Take ${money(p.cents)} off ${from.note}, ${dayOf(from)}` : 'Take it off the purchase');
  els.qpFrom.hidden = !from;
  if (!from) {
    els.qpFroms.hidden = true;
    return;
  }
  const label = (e) => `${dayOf(e)}, ${money(e.cents)}`;
  els.qpFromCoin.replaceChildren(coin(from.cat));
  els.qpFromLabel.textContent = label(from);
  els.qpFrom.disabled = list.length < 2;
  els.qpFrom.setAttribute('aria-label', `Comes off the purchase of ${label(from)}${list.length > 1 ? '. Change' : ''}`);
  if (list.length < 2) els.qpFroms.hidden = true;
  // The likeliest six, and always the one that was picked. A long name gives way, never its day or price.
  const shown = list.slice(0, 6);
  if (!shown.includes(from)) shown[5] = from;
  els.qpFroms.replaceChildren(...shown.map((e) => h('button', { type: 'button', class: 'chip-btn', data: { from: e.id }, 'aria-pressed': String(e === from) }, coin(e.cat), normalize(e.note) === normalize(from.note) ? null : h('span', { class: 'qp-long' }, `${e.note},`), h('span', null, label(e)))));
}

// Why it can't be taken off, in full, or nothing.
export function refundProblem(p) {
  const { from, why, more } = planOf(p);
  if (p.problem) return p.problem;
  if (why) return `${why}${more}`;
  return p.cents ? '' : from ? 'How much came back? Add the amount, like "refund uniqlo 39.90".' : 'What came back? Write it like "refund uniqlo 39.90".';
}
// Takes it off. Whoever calls this draws the page. was: the purchase before, for Undo.
export function takeOff(p) {
  const { from } = planOf(p);
  state.expenses = takeBack(state.expenses, state.bills, from.id, p.cents, today());
  forgetLearned();
  const saved = persist();
  const what = `${from.note}, ${dayOf(from)}`;
  const text = p.cents === from.cents ? `Removed ${what}: all ${money(p.cents)} came back.` : `Took ${money(p.cents)} off ${what}. It's ${money(from.cents - p.cents)} now.`;
  return { text: saved ? text : `${text} ${notSaved()}`, saved, was: from };
}
