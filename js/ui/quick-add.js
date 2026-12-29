// Logging: the typed line, its chips, Log again, and undo. A line can also take money back (refund.js) or ask (afford.js).
import { askLater, notAsked } from '../domain/afford.js';
import { linkPayment, openBillFor } from '../domain/bills.js';
import { CAT_LABEL, CATEGORIES, OUTSIDE_CATS } from '../domain/categories.js';
import { addDays, isoDate, isValidISO } from '../domain/dates.js';
import { uid } from '../domain/ids.js';
import { frequentItems, hintFor, parseQuick, quickPickApplies } from '../domain/quick-entry.js';
import { normalize, plural } from '../domain/text.js';
import { applySortOther, backToExamples, leaveExamples, persist, restoreCats } from '../storage/ledger.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { decimals, forgetLearned, learnedNow, money, plain, state } from '../state.js';
import { barIn, showAnswer } from './afford.js';
import { els, h, ICON, mqFine, mqNarrow, mqReduce, svgNode } from './dom.js';
import { notSaved, weekdayDate } from './format.js';
import { coin } from './icons.js';
import { draw, drop, glide, leave, play, pop, rise, shake, soften, stop } from './motion.js';
import { entrance } from './opening.js';
import { render } from './redraw.js';
import { paintRefund, refundProblem, takeOff } from './refund.js';
import { landOn } from './rings.js';
import { toast } from './toast.js';

// While the "Logged" line is up, the chips stay exactly as they were (the same chips, in the same
// places), so a quick second tap lands where you aimed, and the one you tapped shows a tick.
let repeatShown = [];
let repeatFrozen = null;
let repeatDone = null;
const repeatKey = (it) => `${normalize(it.note)}|${it.cents}|${it.cat}`;
const chipsIn = entrance(els.repeats, { ms: 850 }); // on opening they come in from the side they scroll in from (CSS)
export function renderRepeats() {
  if (chipsIn.playing) chipsIn.done(); // new ones would start all over
  const items = repeatFrozen || frequentItems(state.expenses, new Date());
  repeatShown = items;
  // The same chips in another order slide to their places.
  glide(() => els.repeats.replaceChildren(
    ...items.map((it, i) => {
      const done = repeatDone === repeatKey(it);
      return h(
        'button',
        { type: 'button', class: `repeat${done ? ' is-done' : ''}`, style: `--i: ${Math.min(i, 6)}`, data: { note: it.note, cents: String(it.cents), cat: it.cat }, 'aria-label': `Log ${it.note}, ${money(it.cents)}, again today${done ? '. Just logged' : ''}` },
        done ? h('span', { class: 'coin is-done', 'aria-hidden': 'true' }, svgNode(ICON.check)) : coin(it.cat),
        h('span', null, it.note),
        h('span', { class: 'repeat-amt' }, plain(it.cents))
      );
    })
  ), { of: () => [...els.repeats.children], key: (b) => `${b.dataset.note}|${b.dataset.cents}|${b.dataset.cat}`, base: els.repeats });
  els.repeatsWrap.hidden = isTyping() || !items.length;
  // Another example each day and after each entry. Whoever is new starts with the plain one.
  els.quickInput.placeholder = hintFor(state.examples || !state.expenses.length ? 0 : new Date().getDate() + logs, mqNarrow.matches);
}
const isTyping = () => els.quickInput.value.trim() !== '';
// With the rest of the page: what is typed may read differently now (another budget, another purchase).
export const drawQuick = () => (isTyping() ? paintQuick(true) : renderRepeats());

// The choices under the preview: what opens each, and the list itself.
const choices = [[els.qpCat, els.qpCats], [els.qpDate, els.qpDates], [els.qpFrom, els.qpFroms]];
function shut([btn, list]) {
  list.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
}
// A tapped date chip beats a date word typed in the field.
function whenOf(parsed) {
  return state.quick.picked ? state.quick.when : parsed.when || state.quick.when;
}
function dateFor(when) {
  if (when === 'yesterday') return isoDate(addDays(new Date(), -1));
  if (when === 'other' && isValidISO(state.quick.other)) return state.quick.other;
  return isoDate(new Date());
}
function whenLabel(when) {
  if (when === 'yesterday') return 'Yesterday';
  if (when === 'other' && isValidISO(state.quick.other)) return weekdayDate(state.quick.other);
  return 'Today';
}

// The preview comes in with the first letter and goes with the last. In between, only a category that was just
// recognised draws the eye: typing itself never waits for or sets off anything else.
function updateQuick() {
  const has = isTyping();
  if (has === !els.quickPreview.hidden) return paintQuick(has);
  if (has) for (const path of plusAndTick) stop(path, 'took'); // on to the next one: it is a + again
  glide(() => paintQuick(has));
  if (has) rise(els.quickPreview);
  return undefined;
}
function paintQuick(has) {
  const text = els.quickInput.value;
  els.quickPreview.hidden = !has;
  if (!has) {
    state.quick = { cat: null, catNote: '', when: 'today', whenNote: '', other: '', picked: false, from: null };
    for (const choice of choices) shut(choice);
    els.qpAsk.hidden = true;
    does('add');
    renderRepeats();
    return;
  }
  if (!els.quickDone.hidden) hideQuickDone();
  const p = readQuick(text);
  // A different description is a different entry: picks made for the last one don't carry over.
  if (state.quick.cat && !quickPickApplies(state.quick.catNote, p.note)) state.quick.cat = null;
  if (state.quick.picked && !quickPickApplies(state.quick.whenNote, p.note)) Object.assign(state.quick, { when: 'today', other: '', picked: false });
  const cat = state.quick.cat || p.cat;
  const when = whenOf(p);
  const wasMissing = els.qpAmount.classList.contains('is-missing');
  els.qpAmount.textContent = p.cents != null ? `${money(p.cents)}${p.refund ? ' back' : ''}` : p.problem ? 'Check the amount' : 'Add an amount';
  if (els.qpAmount.classList.toggle('is-missing', p.cents == null) !== wasMissing) soften(els.qpAmount);
  els.qpNote.textContent = p.note || CAT_LABEL[cat];
  els.qpSum.textContent = p.sum;
  does(p.refund ? 'back' : p.ask ? 'ask' : 'add');
  // Money back belongs to a purchase, which has its own category and day. A question is about today.
  els.qpCat.hidden = p.refund;
  els.qpDate.hidden = p.refund || p.ask;
  if (p.refund) paintRefund(p);
  else els.qpFrom.hidden = true;
  els.qpSum.hidden = !els.qpSum.textContent;
  for (const choice of choices) if (choice[0].hidden) shut(choice);
  const asked = !els.qpAsk.hidden;
  els.qpAsk.hidden = !p.ask || p.cents == null;
  if (!els.qpAsk.hidden) showAnswer(els.qpAnswer, els.qpBar, itemOf(p));
  if (!els.qpAsk.hidden && !asked) {
    rise(els.qpAsk);
    barIn(els.qpBar);
  }
  const unmatched = !p.refund && !state.quick.cat && p.source === 'default' && Boolean(p.note);
  const newCat = els.qpCatLabel.textContent !== CAT_LABEL[cat];
  els.qpCatLabel.textContent = CAT_LABEL[cat];
  if (newCat) {
    els.qpCatCoin.replaceChildren(coin(cat));
    draw(els.qpCatCoin, { ms: 380 });
    pop(els.qpCat, 0.94);
  }
  els.qpCat.classList.toggle('is-guess', unmatched);
  els.qpGuess.hidden = !unmatched || p.ask;
  els.qpCat.setAttribute('aria-label', `Category: ${CAT_LABEL[cat]}${unmatched ? ', no match yet' : ''}. Change`);
  els.qpDateLabel.textContent = whenLabel(when);
  els.qpDate.setAttribute('aria-label', `Date: ${whenLabel(when)}. Change`);
  for (const b of els.qpCats.querySelectorAll('[data-cat]')) b.setAttribute('aria-pressed', String(b.dataset.cat === cat));
  for (const b of els.qpDates.querySelectorAll('[data-when]')) b.setAttribute('aria-pressed', String(b.dataset.when === when));
  renderRepeats();
}

const readQuick = (text) => parseQuick(text, learnedNow(), decimals(), state.currency);
const quickNote = () => readQuick(els.quickInput.value).note;
const itemOf = (p) => {
  const cat = state.quick.cat || p.cat;
  return { note: p.note || CAT_LABEL[cat], cat, cents: p.cents };
};
// What the round button does with the line: adds it (+), takes money back off a purchase (−), or answers it (?).
function does(what) {
  els.quickAdd.dataset.does = what;
  if (what !== 'back') els.quickAdd.setAttribute('aria-label', what === 'ask' ? 'Show the answer' : 'Add expense');
}
// Done with the field: a phone's keyboard makes room for what there is to see.
function letGo() {
  if (mqFine.matches) els.quickInput.focus();
  else els.quickInput.blur();
}
function emptyField() {
  els.quickInput.value = '';
  updateQuick();
}

function complain(text) {
  glide(() => { els.quickError.textContent = text; });
  rise(els.quickError);
}
// The line as it was read: logged, taken off a purchase, or, when it is a question, left standing with its answer.
function send(p) {
  const wrong = p.refund ? refundProblem(p) : p.cents != null ? '' : p.problem || (p.ask ? 'Add a price, like "jacket 120?".' : isTyping() ? 'Add an amount, like "kopi 1.80".' : 'Type what you spent, like "kopi 1.80".');
  if (wrong) {
    complain(wrong);
    shake(els.quickAdd.parentElement);
    els.quickInput.setAttribute('aria-invalid', 'true');
    els.quickInput.focus();
    return;
  }
  els.quickError.textContent = '';
  els.quickInput.removeAttribute('aria-invalid');
  if (p.ask) {
    soften(els.qpAnswer);
    letGo();
    return;
  }
  // A category you picked or tagged is yours, and it outranks the automatic one from then on.
  const chosen = Boolean(state.quick.cat) || p.source === 'tag';
  const item = { ...itemOf(p), date: dateFor(whenOf(p)), catSource: chosen ? 'user' : null };
  glide(() => {
    if (p.refund) refunded(p);
    else logEntries([item]);
    emptyField();
    if (!p.refund) falls(item, els.quickAdd);
  });
  logged();
  took();
  letGo();
}
// Logged from another card. Where everything logged is said, and undone, is still here.
export function logFrom(item) {
  glide(() => {
    logEntries([item]);
    falls(item, els.quickAdd);
  });
  logged();
  took();
}

// ---- "jacket 120?": not now ----
function putOff() {
  const item = itemOf(readQuick(els.quickInput.value));
  const typed = els.quickInput.value;
  const { waiting } = prefs;
  prefs.waiting = askLater(waiting, item, state.currency, isoDate(new Date()));
  if (!savePrefs()) {
    prefs.waiting = waiting;
    complain("PL can't remember this: nothing can be saved on this phone right now.");
    return;
  }
  const { again } = prefs.waiting[prefs.waiting.length - 1];
  glide(() => {
    emptyField();
    render();
    showQuickDone(`PL asks about ${item.note} again on ${weekdayDate(again)}.`, { ids: [], cleared: false, sorted: [], typed, waited: waiting.filter((w) => !notAsked([w], item.note).length), note: item.note });
  });
  logged();
  took();
  letGo();
}
function dropIt() {
  const { note } = itemOf(readQuick(els.quickInput.value));
  const { waiting } = prefs;
  prefs.waiting = notAsked(waiting, note);
  if (prefs.waiting.length < waiting.length) savePrefs();
  glide(() => {
    emptyField();
    render();
  });
  letGo();
}

// The money falls into the ring that counts it, which answers with a ripple.
function falls(item, from) {
  const today = isoDate(new Date());
  const ring = item.cat === 'bills' ? els.ringBills : OUTSIDE_CATS.includes(item.cat) ? null : item.date === today ? els.ringToday : item.date.slice(0, 7) === today.slice(0, 7) ? els.ringMonth : null;
  const ms = ring && drop(from, ring.querySelector('.gauge-viz'));
  if (ms) landOn(ring, ms - 40);
}
const warned = () => els.quickDone.classList.contains('is-warn');
function logged() {
  rise(els.quickDone);
  draw(els.quickDone.querySelector(warned() ? '.qd-warn' : '.qd-ok'), { delay: 90, ms: 280 });
}
// It took it: the + turns into a tick for a moment. Never when it couldn't be saved.
const plusAndTick = [...els.quickAdd.querySelectorAll('.qa-plus, .qa-tick')];
function took() {
  if (warned() || mqReduce.matches) return;
  const [plus, tick] = plusAndTick;
  const gone = { opacity: 0, transform: 'rotate(90deg) scale(0.6)' };
  play(plus, [{ opacity: 1, transform: 'none', easing: 'ease-out' }, { ...gone, offset: 0.12 }, { ...gone, offset: 0.82, easing: 'ease-out' }, { opacity: 1, transform: 'rotate(180deg)' }], { ms: 1300, ease: 'linear', kind: 'took' });
  play(tick, [
    { opacity: 0, strokeDashoffset: '1' },
    { opacity: 0, strokeDashoffset: '1', offset: 0.07 },
    { opacity: 1, strokeDashoffset: '1', offset: 0.07, easing: 'ease-out' },
    { opacity: 1, strokeDashoffset: '0', offset: 0.26 },
    { opacity: 1, strokeDashoffset: '0', offset: 0.78 },
    { opacity: 0, strokeDashoffset: '0', offset: 0.86 },
    { opacity: 0, strokeDashoffset: '0' },
  ], { ms: 1300, ease: 'linear', kind: 'took' });
}

function logEntries(items, fromChip = null) {
  // After a chip tap the row holds still, so a quick second tap lands on the same chip. A typed entry lets it refresh.
  repeatFrozen = fromChip && repeatShown.length ? repeatShown : null;
  repeatDone = fromChip;
  const cleared = leaveExamples();
  const stamp = Date.now();
  let billLeft = 0;
  const added = items.map((it, k) => {
    const e = { id: uid(), created: stamp + k, date: it.date, note: it.note, cat: it.cat, cents: it.cents };
    if (it.catSource) e.catSource = it.catSource;
    // Under Bills with a bill's name: a payment for it, in the month it's logged for.
    const open = e.cat === 'bills' ? openBillFor(state.bills, state.expenses, e.note, e.date, isoDate(new Date())) : null;
    if (open) {
      linkPayment(e, open.bill.id, open.period, e.cents >= open.left);
      billLeft = open.left - e.cents;
    }
    return e;
  });
  state.expenses.push(...added);
  // Bought after all: PL doesn't ask about it again.
  const waited = prefs.waiting.filter((w) => added.some((e) => !notAsked([w], e.note).length));
  if (waited.length) {
    prefs.waiting = prefs.waiting.filter((w) => !waited.includes(w));
    savePrefs();
  }
  forgetLearned();
  const sorted = applySortOther();
  const saved = persist();
  render();
  const e = added[0];
  const when = e.date === isoDate(new Date()) ? '' : ` for ${weekdayDate(e.date)}`;
  logs += 1;
  const also = sorted.length ? ` Also sorted ${plural(sorted.length, 'earlier entry', 'earlier entries')} out of Other.` : '';
  const where = e.note === CAT_LABEL[e.cat] ? '' : ` in ${CAT_LABEL[e.cat]}`;
  const head = saved ? `Logged ${e.note}, ${money(e.cents)}${where}${when}.` : `Logged ${e.note}, ${money(e.cents)}${where}${when}. ${notSaved()}`;
  const left = billLeft > 0 ? ` ${money(billLeft)} of the bill is left.` : '';
  showQuickDone(`${head}${left}${also}${cleared ? ' Examples cleared.' : ''}`, { ids: added.map((a) => a.id), cleared, sorted, waited }, !saved);
}

function refunded(p) {
  repeatFrozen = null;
  repeatDone = null;
  const { text, saved, was } = takeOff(p);
  render();
  showQuickDone(text, { ids: [], cleared: false, sorted: [], was }, !saved);
}

let logs = 0; // since the app was opened
let doneTimer = 0;
function showQuickDone(text, undo, warn = false) {
  state.lastAdd = undo;
  els.quickDoneText.textContent = text;
  els.quickDone.classList.toggle('is-warn', warn);
  els.quickDone.hidden = false;
  clearTimeout(doneTimer);
  doneTimer = setTimeout(() => {
    leave(els.quickDone, { frames: [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }] });
    glide(hideQuickDone);
  }, 6000);
  renderRepeats();
}
function hideQuickDone() {
  clearTimeout(doneTimer);
  els.quickDone.hidden = true;
  state.lastAdd = null;
  repeatFrozen = null;
  repeatDone = null;
  renderRepeats();
}
function undoLast() {
  const u = state.lastAdd;
  if (!u) return;
  if (u.waited && (u.waited.length || u.typed)) {
    prefs.waiting = [...(u.typed ? notAsked(prefs.waiting, u.note) : prefs.waiting), ...u.waited];
    savePrefs();
  }
  if (u.typed) {
    // A question put off: it is back in the field.
    leave(els.quickDone);
    glide(() => {
      hideQuickDone();
      els.quickInput.value = u.typed;
      updateQuick();
      render();
    });
    return;
  }
  if (u.cleared) {
    // The add replaced the examples: bring them back exactly as they were.
    backToExamples();
  } else {
    state.expenses = state.expenses.filter((e) => !u.ids.includes(e.id));
    if (u.was) {
      // A refund: the purchase as it was, in its old place when some of it had stayed.
      const at = state.expenses.findIndex((e) => e.id === u.was.id);
      state.expenses.splice(at < 0 ? state.expenses.length : at, at < 0 ? 0 : 1, u.was);
    }
    restoreCats(u.sorted);
    forgetLearned();
    persist();
  }
  leave(els.quickDone);
  glide(() => {
    hideQuickDone();
    render();
  });
  toast(u.was ? 'The refund is undone.' : 'Removed.');
}

els.qpCats.replaceChildren(...CATEGORIES.map(([id, label]) => h('button', { type: 'button', class: 'chip-btn', data: { cat: id }, 'aria-pressed': 'false' }, coin(id), label)));

els.quickForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  send(readQuick(els.quickInput.value));
});
els.qpLog.addEventListener('click', () => send({ ...readQuick(els.quickInput.value), ask: false }));
els.qpLater.addEventListener('click', putOff);
els.qpDrop.addEventListener('click', dropIt);
els.quickInput.addEventListener('input', () => {
  const clear = () => {
    els.quickError.textContent = '';
    els.quickInput.removeAttribute('aria-invalid');
    updateQuick();
  };
  if (els.quickError.textContent) glide(clear);
  else clear();
});
// Tapping a preview chip keeps focus in the field, so the phone keyboard stays up.
for (const el of [els.quickPreview, els.qpCats, els.qpDates, els.qpFroms, els.qpAsk]) {
  el.addEventListener('mousedown', (ev) => {
    if (ev.target.closest('button')) ev.preventDefault();
  });
}
// One of the lists of choices is open at a time, or none (null).
function showOptions(box) {
  glide(() => {
    for (const [btn, list] of choices) {
      list.hidden = list !== box;
      btn.setAttribute('aria-expanded', String(list === box));
    }
  });
  if (box) [...box.children].forEach((b, i) => rise(b, Math.min(i, 8) * 18));
}
els.qpCat.addEventListener('click', () => showOptions(els.qpCats.hidden ? els.qpCats : null));
els.qpDate.addEventListener('click', () => showOptions(els.qpDates.hidden ? els.qpDates : null));
els.qpFrom.addEventListener('click', () => showOptions(els.qpFroms.hidden ? els.qpFroms : null));
els.qpFroms.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-from]');
  if (!b) return;
  state.quick.from = b.dataset.from;
  showOptions(null);
  updateQuick();
  pop(els.qpFrom, 0.94);
  els.quickInput.focus({ preventScroll: true });
});
els.qpCats.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cat]');
  if (!b) return;
  state.quick.cat = b.dataset.cat;
  state.quick.catNote = quickNote();
  showOptions(null);
  updateQuick();
  els.quickInput.focus({ preventScroll: true });
});
els.qpDates.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-when]');
  if (!b) return;
  state.quick.when = b.dataset.when;
  state.quick.whenNote = quickNote();
  state.quick.picked = true;
  showOptions(null);
  updateQuick();
  pop(els.qpDate, 0.94);
  els.quickInput.focus({ preventScroll: true });
});
els.qpOtherDate.addEventListener('change', () => {
  if (!isValidISO(els.qpOtherDate.value)) return;
  state.quick.when = 'other';
  state.quick.other = els.qpOtherDate.value;
  state.quick.whenNote = quickNote();
  state.quick.picked = true;
  updateQuick();
});
els.quickUndo.addEventListener('click', undoLast);
els.repeats.addEventListener('click', (ev) => {
  const b = ev.target.closest('.repeat');
  if (!b) return;
  const it = { note: b.dataset.note, cat: b.dataset.cat, cents: Number(b.dataset.cents), date: isoDate(new Date()) };
  glide(() => {
    logEntries([{ ...it }], repeatKey(it));
    falls(it, els.repeats.querySelector('.coin.is-done') || els.repeats);
  });
  logged();
  const done = els.repeats.querySelector('.is-done');
  if (done) {
    pop(done, 0.94);
    draw(done.querySelector('svg'), { ms: 280 });
  }
});
