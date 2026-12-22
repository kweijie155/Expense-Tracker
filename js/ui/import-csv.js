// Importing a CSV: show what it would do, let the owner say how to read it, and add the entries in one step.
import { total } from '../domain/categories.js';
import { learnCategories } from '../domain/categorize.js';
import { currencyName } from '../domain/money.js';
import { moneySettingsSet, noMoneySettings } from '../domain/records.js';
import { guessColumns, planImport, readTable } from '../domain/statement.js';
import { joinAnd, plural } from '../domain/text.js';
import { applySortOther, commit, leaveExamples, putSnapshot, saving, snapshot } from '../storage/ledger.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { forgetLearned, learnedNow, money, state } from '../state.js';
import { els, h } from './dom.js';
import { notSaved } from './format.js';
import { clearErrors, radio, syncSymbols } from './forms.js';
import { render } from './redraw.js';
import { drawReview, entryRow, openReview } from './review-sheet.js';
import { closeSheet } from './sheet.js';
import { toast } from './toast.js';

const PICKS = [['date', els.iDate], ['desc', els.iDesc], ['out', els.iOut], ['in', els.iIn]];
let table = null;
let map = null;
let include = new Set();

const fileKey = (t) => (t.head && !t.own ? t.head.map((x) => x.toLowerCase()).join('|').slice(0, 300) : '');
const colName = (i) => (i < 0 ? 'None' : table.cols[i].name || `Column ${i + 1}${table.cols[i].sample ? ` (${table.cols[i].sample.slice(0, 18)})` : ''}`);

// Returns a message when the file can't be read at all; otherwise opens the review and returns null.
export function importCSV(text) {
  const t = readTable(text);
  if (t.error === 'empty') return 'That file is empty.';
  if (t.error) return 'No rows with a date and an amount were found. The file needs a Date column and an Amount column.';
  if (!t.rows.length) return 'That file has headings but no rows.';
  table = t;
  map = { ...guessColumns(t), sign: null };
  include = new Set();
  // The same kind of file is read the way it was last time.
  const last = prefs.imports[fileKey(t)];
  if (last) for (const k of ['date', 'desc', 'out', 'in']) if (Number.isInteger(last[k]) && last[k] >= -1 && last[k] < t.cols.length) map[k] = last[k];
  if (last && ['minus', 'plus'].includes(last.sign)) map.sign = last.sign;
  for (const [key, el] of PICKS) {
    el.replaceChildren(...(key === 'desc' || key === 'in' || map[key] < 0 ? [h('option', { value: '-1' }, 'None')] : []), ...t.cols.map((c) => h('option', { value: String(c.index) }, colName(c.index))));
    el.value = String(map[key]);
  }
  for (const r of els.importForm.querySelectorAll('[name="iSign"]')) r.checked = false;
  const plan = makePlan();
  els.iColsBox.open = !t.head || plan.ask === 'date' || plan.ask === 'amount';
  openReview({ title: 'Check this import', map: !t.own, ...describe(plan) });
  return null;
}

const makePlan = () => planImport(table, map, {
  currency: state.currency,
  empty: state.examples || (!state.expenses.length && !state.bills.length),
  existing: state.examples ? [] : state.expenses,
  engine: state.examples ? learnCategories([]) : learnedNow(),
  include,
  stamp: Date.now(),
});

function describe(plan) {
  const { groups: g } = plan;
  els.iColsSummary.textContent = `Columns: ${joinAnd([map.date, map.desc, map.out, map.in].filter((i) => i >= 0).map((i) => (table.cols[i].name ? table.cols[i].name : `column ${i + 1}`)))}`;
  els.iSignBox.hidden = !(plan.signed || plan.ask === 'sign') || Boolean(plan.blocked);
  for (const r of els.importForm.querySelectorAll('[name="iSign"]')) r.checked = r.value === plan.sign;
  const eg = (r) => (r ? `${r.note.slice(0, 24) || 'e.g.'} ${r.negative ? '−' : ''}${money(r.cents)}` : 'none in this file');
  els.iSignMinus.textContent = plan.examples ? eg(plan.examples.minus) : '';
  els.iSignPlus.textContent = plan.examples ? eg(plan.examples.plus) : '';
  els.iSignHint.textContent = plan.ask === 'sign' ? "The file has both, and it isn't clear which is which. Pick the one that means you paid." : '';
  if (plan.blocked) return { lead: blockedText(plan.blocked), groups: [] };
  const what = `${plural(table.rows.length, 'row', 'rows')} in this file.`;
  if (plan.ask) {
    const missing = { date: ['Pick the column with the date.', els.iDate], amount: ['Pick the column with the amount.', els.iOut], sign: ['Pick how the money you spent is written.', els.importForm.querySelector('[name="iSign"]')] }[plan.ask];
    return { lead: `${what} Nothing is added yet.`, groups: [bad(g)], go: 'Import', run: () => null, missing: { text: missing[0], input: missing[1] } };
  }
  const lead = [what, 'Nothing is added until you tap Import.', table.open ? 'The file ends in the middle of a row, so it may be cut short.' : '', plan.numericDates ? `Dates are read ${plan.monthFirst ? 'month' : 'day'} first.` : ''].filter(Boolean).join(' ');
  const cleared = plan.adopts ? moneySettingsSet(state.settings).length : 0;
  const confirm = plan.adopts
    ? `Set this ledger to ${currencyName(plan.currency)}, the currency of this file${cleared ? `. The budget and other amounts in Settings are in ${currencyName(state.currency)}, so they are cleared` : ''}`
    : plan.stated ? null : `The amounts in this file are in ${currencyName(state.currency)}`;
  const n = plan.entries.length;
  return {
    lead,
    groups: [
      { key: 'add', label: 'Will be added', count: n, total: total(g.add), rows: g.add.map(entryRow), always: true },
      { key: 'maybe', label: 'Reads like money coming in', count: g.maybe.length, total: total(g.maybe), rows: g.maybe.map(entryRow), open: true, include: 'Add these as expenses too', included: include.has('maybe') },
      { key: 'in', label: 'Money in and refunds, left out', count: g.in.length, total: total(g.in), rows: g.in.map(entryRow) },
      { key: 'dup', label: 'Already here, left out', count: g.dup.length, total: total(g.dup), rows: g.dup.map(entryRow) },
      bad(g),
    ],
    confirm: n ? confirm : null,
    go: n ? `Import ${plural(n, 'entry', 'entries')}` : null,
    run: () => apply(plan),
    onInclude: (key, on) => {
      if (on) include.add(key);
      else include.delete(key);
      redraw();
    },
  };
}
const bad = (g) => ({ key: 'bad', label: "Can't be read, left out", count: g.bad.length, rows: g.bad.map((r) => ({ title: `Line ${r.line}: ${r.why}`, detail: r.raw })) });

function blockedText(b) {
  const here = currencyName(state.currency);
  if (b.why === 'mixed') return `This file has amounts in ${joinAnd(b.codes.map(currencyName))}. This ledger keeps one currency and doesn't convert, so the file can't be imported. Split it by currency first.`;
  if (b.why === 'unknown') return `This file has amounts in ${b.code.slice(0, 12)}, a currency the app doesn't have. Nothing was changed.`;
  return `This file is in ${currencyName(b.code)} and this ledger is in ${here}. Amounts aren't converted, so adding them together would give wrong totals. Nothing was changed.`;
}

const redraw = () => drawReview(describe(makePlan()));

function apply(plan) {
  const before = snapshot();
  const ids = new Set(plan.entries.map((e) => e.id));
  let older = 0;
  const ok = commit(() => {
    leaveExamples();
    if (plan.adopts) {
      if (moneySettingsSet(state.settings).length) state.settings = noMoneySettings();
      state.currency = plan.currency;
    }
    state.expenses.push(...plan.entries);
    forgetLearned();
    older = applySortOther().filter((m) => !ids.has(m.id)).length;
  });
  if (!ok) return `${saving.why === 'blocked' ? 'This browser is blocking storage' : "This phone couldn't save the entries"}, so nothing was imported.`;
  const key = fileKey(table);
  if (key) {
    delete prefs.imports[key];
    prefs.imports[key] = { date: map.date, desc: map.desc, out: map.out, in: map.in, sign: plan.signed ? plan.sign : null };
    prefs.imports = Object.fromEntries(Object.entries(prefs.imports).slice(-8));
    savePrefs();
  }
  syncSymbols();
  closeSheet();
  render();
  const g = plan.groups;
  const other = plan.entries.filter((e) => e.cat === 'other' && e.catSource !== 'user').length;
  const leftOut = g.in.length + (include.has('maybe') ? 0 : g.maybe.length);
  let msg = `Imported ${plural(ids.size, 'entry', 'entries')}.`;
  if (leftOut) msg += ` ${plural(leftOut, 'row', 'rows')} of money coming in left out.`;
  if (g.dup.length) msg += ` ${g.dup.length} already here.`;
  if (g.bad.length) msg += ` ${g.bad.length} couldn't be read.`;
  if (other) msg += ` ${plural(other, 'entry', 'entries')} had no match and went to Other.`;
  if (older) msg += ` ${plural(older, 'older entry', 'older entries')} sorted out of Other too.`;
  if (plan.adopts) msg += ` Currency set to ${state.currency}.`;
  if (before.examples) msg += ' Examples cleared.';
  toast(msg, {
    label: 'Undo',
    run: () => {
      const saved = putSnapshot(before);
      syncSymbols();
      render();
      toast(saved ? 'Import undone.' : `Import undone. ${notSaved()}`);
    },
  }, 10000);
  return null;
}

for (const [key, el] of PICKS) {
  el.addEventListener('change', () => {
    map[key] = Number(el.value);
    clearErrors(els.importForm);
    redraw();
  });
}
els.iSignBox.addEventListener('change', () => {
  map.sign = radio('iSign') || null;
  clearErrors(els.importForm);
  redraw();
});
