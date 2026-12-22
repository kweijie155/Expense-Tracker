// Logging: the typed line, its chips, Log again, and undo.
import { CAT_LABEL, CATEGORIES } from '../domain/categories.js';
import { addDays, isoDate, isValidISO } from '../domain/dates.js';
import { uid } from '../domain/ids.js';
import { dashboard } from '../domain/insights.js';
import { frequentItems, parseQuick, quickPickApplies } from '../domain/quick-entry.js';
import { normalize, plural } from '../domain/text.js';
import { forget } from '../storage/browser-storage.js';
import { applySortOther, KEYS, leaveExamples, loadState, persistEntries, restoreCats } from '../storage/ledger.js';
import { decimals, effBudget, effIncome, forgetLearned, learnedNow, money, plain, state } from '../state.js';
import { els, h, ICON, mqFine, svgNode } from './dom.js';
import { weekdayDate } from './format.js';
import { render } from './redraw.js';
import { toast } from './toast.js';

// While the "Logged" line is up, the chips stay exactly as they were (the same chips, in the same
// places), so a quick second tap lands where you aimed, and the one you tapped shows a tick.
let repeatShown = [];
let repeatFrozen = null;
let repeatDone = null;
const repeatKey = (it) => `${normalize(it.note)}|${it.cents}|${it.cat}`;
export function renderRepeats() {
  const items = repeatFrozen || frequentItems(state.expenses, new Date());
  repeatShown = items;
  els.repeats.replaceChildren(
    ...items.map((it) => {
      const done = repeatDone === repeatKey(it);
      return h(
        'button',
        { type: 'button', class: `repeat${done ? ' is-done' : ''}`, data: { note: it.note, cents: String(it.cents), cat: it.cat }, 'aria-label': `Log ${it.note}, ${money(it.cents)}, again today${done ? '. Just logged' : ''}` },
        svgNode(done ? ICON.check : ICON.plus),
        h('span', null, it.note),
        h('span', { class: 'repeat-amt' }, plain(it.cents))
      );
    })
  );
  const typing = els.quickInput.value.trim() !== '';
  els.repeatsWrap.hidden = typing || !items.length;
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

function updateQuick() {
  const text = els.quickInput.value;
  const has = text.trim() !== '';
  els.quickPreview.hidden = !has;
  if (!has) {
    state.quick = { cat: null, catNote: '', when: 'today', whenNote: '', other: '', picked: false };
    els.qpCats.hidden = true;
    els.qpDates.hidden = true;
    els.qpCat.setAttribute('aria-expanded', 'false');
    els.qpDate.setAttribute('aria-expanded', 'false');
    renderRepeats();
    return;
  }
  if (!els.quickDone.hidden) hideQuickDone();
  const p = parseQuick(text, learnedNow(), decimals());
  // A different description is a different entry: picks made for the last one don't carry over.
  if (state.quick.cat && !quickPickApplies(state.quick.catNote, p.note)) state.quick.cat = null;
  if (state.quick.picked && !quickPickApplies(state.quick.whenNote, p.note)) Object.assign(state.quick, { when: 'today', other: '', picked: false });
  const cat = state.quick.cat || p.cat;
  const when = whenOf(p);
  els.qpAmount.textContent = p.cents != null ? money(p.cents) : 'Add an amount';
  els.qpAmount.classList.toggle('is-missing', p.cents == null);
  els.qpNote.textContent = p.note || CAT_LABEL[cat];
  const unmatched = !state.quick.cat && p.source === 'default' && Boolean(p.note);
  els.qpCatLabel.textContent = CAT_LABEL[cat];
  els.qpCat.classList.toggle('is-guess', unmatched);
  els.qpGuess.hidden = !unmatched;
  els.qpCat.setAttribute('aria-label', `Category: ${CAT_LABEL[cat]}${unmatched ? ', no match yet' : ''}. Change`);
  els.qpDateLabel.textContent = whenLabel(when);
  els.qpDate.setAttribute('aria-label', `Date: ${whenLabel(when)}. Change`);
  for (const b of els.qpCats.querySelectorAll('[data-cat]')) b.setAttribute('aria-pressed', String(b.dataset.cat === cat));
  for (const b of els.qpDates.querySelectorAll('[data-when]')) b.setAttribute('aria-pressed', String(b.dataset.when === when));
  renderRepeats();
}

const quickNote = () => parseQuick(els.quickInput.value, learnedNow(), decimals()).note;

function onQuickSubmit(ev) {
  ev.preventDefault();
  const text = els.quickInput.value;
  const p = parseQuick(text, learnedNow(), decimals());
  if (p.cents == null) {
    els.quickError.textContent = text.trim() ? 'Add an amount, like "kopi 1.80".' : 'Type what you spent, like "kopi 1.80".';
    els.quickInput.setAttribute('aria-invalid', 'true');
    els.quickInput.focus();
    return;
  }
  els.quickError.textContent = '';
  els.quickInput.removeAttribute('aria-invalid');
  const cat = state.quick.cat || p.cat;
  // A category you picked or tagged is yours, and it outranks the automatic one from then on.
  const chosen = Boolean(state.quick.cat) || p.source === 'tag';
  logEntries([{ note: p.note || CAT_LABEL[cat], cat, cents: p.cents, date: dateFor(whenOf(p)), catSource: chosen ? 'user' : null }]);
  els.quickInput.value = '';
  updateQuick();
  if (mqFine.matches) els.quickInput.focus();
  else els.quickInput.blur();
}

function findOpenBill(note) {
  const n = normalize(note);
  return state.dash.billRows.find((b) => b.dueThisMonth && !b.paid && normalize(b.name) === n) || null;
}

function logEntries(items, fromChip = null) {
  // After a chip tap the row holds still, so a quick second tap lands on the same chip. A typed entry lets it refresh.
  repeatFrozen = fromChip && repeatShown.length ? repeatShown : null;
  repeatDone = fromChip;
  const cleared = leaveExamples();
  if (cleared) state.dash = dashboard({ entries: state.expenses, bills: state.bills, budget: effBudget(), income: effIncome(), joint: state.settings.joint, today: new Date() });
  const stamp = Date.now();
  const added = items.map((it, k) => {
    const e = { id: uid(), created: stamp + k, date: it.date, note: it.note, cat: it.cat, cents: it.cents };
    if (it.catSource) e.catSource = it.catSource;
    const bill = it.billId ? { id: it.billId } : e.cat === 'bills' ? findOpenBill(e.note) : null;
    if (bill) e.billId = bill.id;
    return e;
  });
  state.expenses.push(...added);
  forgetLearned();
  const sorted = applySortOther();
  const saved = persistEntries();
  render();
  const e = added[0];
  const when = e.date === isoDate(new Date()) ? '' : ` for ${weekdayDate(e.date)}`;
  hintIndex = (hintIndex + 1) % HINTS.length;
  els.quickInput.placeholder = HINTS[hintIndex];
  const also = sorted.length ? ` Also sorted ${plural(sorted.length, 'earlier entry', 'earlier entries')} out of Other.` : '';
  const where = e.note === CAT_LABEL[e.cat] ? '' : ` in ${CAT_LABEL[e.cat]}`;
  const head = saved ? `Logged ${e.note}, ${money(e.cents)}${where}${when}.` : `Logged ${e.note}, ${money(e.cents)}${where}${when}, but not saved: this browser is blocking storage.`;
  showQuickDone(`${head}${also}${cleared ? ' Examples cleared.' : ''}`, { ids: added.map((a) => a.id), cleared, sorted }, !saved);
}

// Rotate the example in the field so the shortcuts get taught over time.
const HINTS = ['e.g. kopi 1.80', 'e.g. grab 14.20 yesterday', 'e.g. taxi 18 #transport', 'e.g. 12.50 lunch'];
let hintIndex = 0;
let doneTimer = 0;
function showQuickDone(text, undo, warn = false) {
  state.lastAdd = undo;
  els.quickDoneText.textContent = text;
  els.quickDone.classList.toggle('is-warn', warn);
  els.quickDone.hidden = false;
  clearTimeout(doneTimer);
  doneTimer = setTimeout(hideQuickDone, 6000);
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
  if (u.cleared) {
    // The add replaced the examples: bring them back exactly as they were.
    forget([KEYS.expenses, KEYS.bills]);
    loadState();
  } else {
    state.expenses = state.expenses.filter((e) => !u.ids.includes(e.id));
    restoreCats(u.sorted);
    forgetLearned();
    persistEntries();
  }
  hideQuickDone();
  render();
  toast('Removed.');
}

els.qpCats.replaceChildren(...CATEGORIES.map(([id, label]) => h('button', { type: 'button', class: 'chip-btn', data: { cat: id }, 'aria-pressed': 'false' }, label)));

els.quickForm.addEventListener('submit', onQuickSubmit);
els.quickInput.addEventListener('input', () => {
  els.quickError.textContent = '';
  els.quickInput.removeAttribute('aria-invalid');
  updateQuick();
});
// Tapping a preview chip keeps focus in the field, so the phone keyboard stays up.
for (const el of [els.quickPreview, els.qpCats, els.qpDates]) {
  el.addEventListener('mousedown', (ev) => {
    if (ev.target.closest('button')) ev.preventDefault();
  });
}
els.qpCat.addEventListener('click', () => {
  const open = els.qpCats.hidden;
  els.qpCats.hidden = !open;
  els.qpDates.hidden = true;
  els.qpCat.setAttribute('aria-expanded', String(open));
  els.qpDate.setAttribute('aria-expanded', 'false');
});
els.qpDate.addEventListener('click', () => {
  const open = els.qpDates.hidden;
  els.qpDates.hidden = !open;
  els.qpCats.hidden = true;
  els.qpDate.setAttribute('aria-expanded', String(open));
  els.qpCat.setAttribute('aria-expanded', 'false');
});
els.qpCats.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cat]');
  if (!b) return;
  state.quick.cat = b.dataset.cat;
  state.quick.catNote = quickNote();
  els.qpCats.hidden = true;
  els.qpCat.setAttribute('aria-expanded', 'false');
  updateQuick();
  els.quickInput.focus({ preventScroll: true });
});
els.qpDates.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-when]');
  if (!b) return;
  state.quick.when = b.dataset.when;
  state.quick.whenNote = quickNote();
  state.quick.picked = true;
  els.qpDates.hidden = true;
  els.qpDate.setAttribute('aria-expanded', 'false');
  updateQuick();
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
  const it = { note: b.dataset.note, cat: b.dataset.cat, cents: Number(b.dataset.cents) };
  logEntries([{ ...it, date: isoDate(new Date()) }], repeatKey(it));
});
