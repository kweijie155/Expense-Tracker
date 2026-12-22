// The ledger on screen and the saved one: loading, saving, and leaving the examples behind.
import { planSortOther } from '../domain/categorize.js';
import { isoDate } from '../domain/dates.js';
import { makeExamples } from '../domain/examples.js';
import { forgetLearned, learnedNow, state } from '../state.js';
import { area } from './browser-storage.js';
import { createStore } from './store.js';

const store = createStore({ area });
export const LEDGER_KEYS = store.keys;

// Two different questions. `readable`: could this phone's storage be read. `durable`: is what's on screen saved.
// Only saving the ledger itself can answer the second one with yes; a preference that saved fine says nothing about it.
export const saving = { readable: true, durable: true, why: null };

const saveListeners = [];
export const onSaved = (fn) => saveListeners.push(fn);
// Told just before a repaired or restored ledger takes the place of a damaged one.
const recoverListeners = [];
export const onRecovering = (fn) => recoverListeners.push(fn);

function show(ledger) {
  state.examples = !ledger.started;
  state.settings = ledger.settings;
  state.currency = ledger.currency;
  if (state.examples) {
    // Shown, marked as examples, and never saved.
    const ex = makeExamples(new Date());
    state.expenses = ex.entries;
    state.bills = ex.bills;
  } else {
    state.expenses = ledger.expenses;
    state.bills = ledger.bills;
  }
  forgetLearned();
}
const onScreen = () => ({
  started: !state.examples,
  currency: state.currency,
  settings: state.settings,
  bills: state.examples ? [] : state.bills,
  expenses: state.examples ? [] : state.expenses,
});

export function loadState() {
  const r = store.load();
  state.recovery = null;
  Object.assign(saving, { readable: r.kind !== 'blocked', durable: r.kind === 'first' || r.kind === 'ok', why: r.kind === 'blocked' ? 'blocked' : null });
  if (r.kind === 'damaged' || r.kind === 'newer') {
    // Nothing is shown as if it were the ledger, and nothing is saved, until the owner decides (see ui/recovery.js).
    state.recovery = { kind: r.kind, readable: r.ledger || null, lost: r.lost || null, kept: false };
    show({ started: true, currency: r.ledger ? r.ledger.currency : 'SGD', settings: { budget: null, income: null, joint: null, jointSince: null, limits: {} }, bills: [], expenses: [] });
    state.rev = 0;
    return;
  }
  show(r.ledger);
  state.rev = r.rev;
  if (state.settings.joint && !state.settings.jointSince) {
    state.settings.jointSince = isoDate(new Date()).slice(0, 7);
    if (r.kind === 'ok') persist();
  }
}

// Saves everything on screen in one step. True only when it is really on this phone. Every save is announced, saved
// or not: Google Sheets sync listens, and what's on screen has changed either way.
export function persist() {
  if (state.recovery) return false;
  const r = store.save(onScreen(), state.rev);
  state.rev = r.rev;
  if (r.merged) show(r.merged);
  Object.assign(saving, { readable: r.ok || r.why !== 'blocked', durable: r.ok, why: r.ok ? null : r.why });
  for (const fn of saveListeners) fn();
  return r.ok;
}
// All or nothing: makes the change and saves it, or puts everything back as it was.
export function commit(change) {
  const before = snapshot();
  const { durable } = saving;
  const { rev } = state;
  change();
  if (persist()) return true;
  putBack(before);
  if (durable) {
    // What's on screen is what's saved again.
    saving.durable = true;
    state.rev = rev;
  }
  return false;
}
// A restore swaps the whole ledger at once. While a damaged one waits for a decision, this is that decision.
// Null when it is saved, otherwise why not; nothing has changed then.
export function replaceLedger(ledger) {
  if (state.recovery) return carryOnWith(ledger, state.recovery.kept);
  return commit(() => {
    show(ledger);
    state.filter = null;
  }) ? null : saving.why || 'full';
}
// Another window, or an older copy of the app, saved something. Changes here that couldn't be saved yet are kept.
export function refresh() {
  if (saving.durable || state.recovery) loadState();
  else persist();
}
// True when another window had saved something this one hadn't heard of yet, and it is on screen here now.
export function catchUp() {
  if (state.recovery || !store.moved()) return false;
  refresh();
  return true;
}
// A change that couldn't be saved is tried again when there may be room for it.
export function saveAgain() {
  if (!saving.durable && !state.recovery && !state.examples) return persist();
  return saving.durable;
}

// The first real entry, bill or import replaces the examples. Whoever calls this saves.
export function leaveExamples() {
  if (!state.examples) return false;
  state.examples = false;
  state.expenses = [];
  state.bills = [];
  state.filter = null;
  forgetLearned();
  return true;
}
// Undoing that first entry brings them back.
export function backToExamples() {
  show({ started: false, currency: state.currency, settings: state.settings });
  return persist();
}

// Entries sitting in Other only because nothing matched get placed once your history says where.
export function applySortOther() {
  const plan = planSortOther(state.expenses, learnedNow());
  if (!plan.length) return [];
  const byId = new Map(state.expenses.map((e) => [e.id, e]));
  const moved = [];
  for (const { id, cat } of plan) {
    const e = byId.get(id);
    moved.push({ id, cat: e.cat, catSource: e.catSource });
    e.cat = cat;
  }
  forgetLearned();
  return moved;
}
// Put categories back. With keep, they stay put for good: you chose that.
export function restoreCats(list, keep = false) {
  if (!list || !list.length) return;
  const byId = new Map(state.expenses.map((e) => [e.id, e]));
  for (const m of list) {
    const e = byId.get(m.id);
    if (!e) continue;
    e.cat = m.cat;
    if (keep) e.catSource = 'user';
    else if (m.catSource) e.catSource = m.catSource;
    else delete e.catSource;
  }
  forgetLearned();
}

// Everything that is saved, so a restore or a delete can be undone exactly.
export function snapshot() {
  return {
    examples: state.examples,
    expenses: state.expenses.map((e) => ({ ...e })),
    bills: state.bills.map((b) => ({ ...b })),
    settings: { ...state.settings, limits: { ...state.settings.limits } },
    currency: state.currency,
  };
}
function putBack(s) {
  state.examples = s.examples;
  state.expenses = s.expenses;
  state.bills = s.bills;
  state.settings = s.settings;
  state.currency = s.currency;
  state.filter = null;
  forgetLearned();
}
export function putSnapshot(s) {
  putBack(s);
  return persist();
}
export function eraseAll() {
  const ok = store.erase();
  loadState();
  return ok;
}

export const damagedCopy = () => store.damagedCopy();
export const setAsideCopies = () => store.setAside();
// The end of recovery: carry on with this ledger. Returns why not when the damaged one couldn't be set aside first.
export function carryOnWith(ledger, kept) {
  for (const fn of recoverListeners) fn();
  const r = store.replaceDamaged(ledger, { kept });
  if (!r.ok) return r.why;
  loadState();
  for (const fn of saveListeners) fn();
  return null;
}
