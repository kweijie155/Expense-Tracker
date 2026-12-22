// Loading and saving the ledger, and leaving the examples behind.
import { planSortOther } from '../domain/categorize.js';
import { isoDate } from '../domain/dates.js';
import { makeExamples } from '../domain/examples.js';
import { CURRENCIES } from '../domain/money.js';
import { sanitize, sanitizeBills, sanitizeSettings } from '../domain/records.js';
import { forget, parseJSON, read, write } from './browser-storage.js';
import { forgetLearned, learnedNow, state } from '../state.js';

export const KEYS = {
  expenses: 'pocket-ledger:expenses',
  currency: 'pocket-ledger:currency',
  bills: 'pocket-ledger:bills',
  settings: 'pocket-ledger:settings',
};

export function loadState() {
  const settings = parseJSON(read(KEYS.settings)) || {};
  const cur = read(KEYS.currency);
  const rawEntries = parseJSON(read(KEYS.expenses));
  const rawBills = parseJSON(read(KEYS.bills));
  state.settings = sanitizeSettings(settings);
  if (state.settings.joint && !state.settings.jointSince) {
    state.settings.jointSince = isoDate(new Date()).slice(0, 7);
    write(KEYS.settings, JSON.stringify(state.settings));
  }
  state.currency = CURRENCIES[cur] ? cur : 'SGD';
  if (rawEntries === undefined) {
    // Nothing saved yet: show marked examples. They are never written to storage.
    const ex = makeExamples(new Date());
    state.examples = true;
    state.expenses = ex.entries;
    state.bills = ex.bills;
  } else {
    state.examples = false;
    state.expenses = sanitize(rawEntries);
    state.bills = sanitizeBills(rawBills);
  }
  forgetLearned();
}
export const persistEntries = () => (state.examples ? true : saved(write(KEYS.expenses, JSON.stringify(state.expenses))));
export const persistBills = () => (state.examples ? true : saved(write(KEYS.bills, JSON.stringify(state.bills))));
export const persistSettings = () => saved(write(KEYS.settings, JSON.stringify(state.settings)) && write(KEYS.currency, state.currency));
// Every saved change is announced: Google Sheets sync listens for it.
const saveListeners = [];
export const onSaved = (fn) => saveListeners.push(fn);
function saved(ok) {
  for (const fn of saveListeners) fn();
  return ok;
}

// The first real entry, bill or import replaces the examples.
export function leaveExamples() {
  if (!state.examples) return false;
  state.examples = false;
  state.expenses = [];
  state.bills = sanitizeBills(parseJSON(read(KEYS.bills)));
  state.filter = null;
  forgetLearned();
  write(KEYS.expenses, '[]');
  write(KEYS.bills, JSON.stringify(state.bills));
  return true;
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
    settings: { ...state.settings },
    currency: state.currency,
  };
}
export function putSnapshot(s) {
  state.examples = s.examples;
  state.expenses = s.expenses;
  state.bills = s.bills;
  state.settings = s.settings;
  state.currency = s.currency;
  state.filter = null;
  forgetLearned();
  let ok = persistSettings();
  if (s.examples) forget([KEYS.expenses, KEYS.bills]);
  else ok = write(KEYS.expenses, JSON.stringify(s.expenses)) && write(KEYS.bills, JSON.stringify(s.bills)) && ok;
  return ok;
}
