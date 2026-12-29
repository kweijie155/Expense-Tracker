// What is on screen now, and the figures worked out from it with this ledger's currency.
import { learnCategories } from './domain/categorize.js';
import { isoDate } from './domain/dates.js';
import { EX } from './domain/examples.js';
import { CURRENCIES, formatMoney, formatWhole } from './domain/money.js';
import { hasLimits } from './domain/records.js';

const now = new Date();
export const state = {
  expenses: [],
  bills: [],
  examples: false,
  recovery: null, // set while a ledger that can't be read properly waits for the owner's decision
  rev: 0, // goes up with every change; sync uses it to tell which one the sheet has
  settings: { budget: null, income: null, joint: null, jointSince: null, limits: {} },
  currency: 'SGD',
  searchAll: false,
  view: { y: now.getFullYear(), m: now.getMonth() + 1 },
  filter: null,
  catScope: 'everyday',
  search: '',
  ring: null,
  billsOpen: false,
  editingId: null,
  editingBillId: null,
  billFrom: null,
  editCatTouched: false,
  editOrig: null,
  // A pick remembers the description it was made for (catNote, whenNote): see quickPickApplies.
  quick: { cat: null, catNote: '', when: 'today', whenNote: '', other: '', picked: false, from: null },
  tab: 'today',
  lastAdd: null,
  today: isoDate(now),
  dash: null,
  review: null,
};
let learned = null;
// The entries changed, so the next guess learns from them again.
export const forgetLearned = () => { learned = null; };
export const learnedNow = () => learned || (learned = learnCategories(state.expenses));

export const money = (c) => formatMoney(c, state.currency);
export const plain = (c) => formatMoney(c, state.currency, false);
export const whole = (c) => formatWhole(c, state.currency);
export const sym = () => (CURRENCIES[state.currency] || CURRENCIES.SGD)[0];
export const decimals = () => (CURRENCIES[state.currency] || CURRENCIES.SGD)[1];
export const effBudget = () => (state.settings.budget != null ? state.settings.budget : state.examples ? EX.budget : null);
export const effIncome = () => (state.settings.income != null ? state.settings.income : state.examples ? EX.income : null);
export const jointPlan = () => (state.settings.joint ? { set: state.settings.joint, since: state.settings.jointSince } : null);
export const effLimits = () => (hasLimits(state.settings.limits) ? state.settings.limits : state.examples ? EX.limits : {});

export function amountForInput(cents) {
  return decimals() === 0 && cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
