// Settings: budget, pay, limits, currency, and deleting everything.
import { CAT_LABEL, LIMIT_CATS } from '../domain/categories.js';
import { isoDate } from '../domain/dates.js';
import { EX } from '../domain/examples.js';
import { CURRENCIES, currencyName, parseAmount } from '../domain/money.js';
import { hasLimits } from '../domain/records.js';
import { joinAnd, plural } from '../domain/text.js';
import { eraseAll, leaveExamples, persist, putSnapshot, snapshot } from '../storage/ledger.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { amountForInput, plain, state, sym, whole } from '../state.js';
import { $, buildVersion, els, h, mqFine, smooth } from './dom.js';
import { storageText } from './footer.js';
import { clearErrors, syncSymbols, validate } from './forms.js';
import { notSaved } from './format.js';
import { coin, lineIcon } from './icons.js';
import { nudge } from './motion.js';
import { render } from './redraw.js';
import { closeSheet, openSheet } from './sheet.js';
import { sync } from './sync-panel.js';
import { toast } from './toast.js';

for (const el of els.settingsForm.querySelectorAll('[data-icon]')) el.append(lineIcon(el.dataset.icon));

const BUDGET_HINT = 'Food, transport, shopping and other day-to-day costs. Bills are tracked separately.';
const INCOME_HINT = "Only used to work out your savings rate, shown when you tap the With bills ring and in each month's recap.";
export function openSettings(focusId) {
  clearErrors(els.settingsForm);
  els.sBudget.value = state.settings.budget != null ? amountForInput(state.settings.budget) : '';
  els.sIncome.value = state.settings.income != null ? amountForInput(state.settings.income) : '';
  els.sJoint.value = state.settings.joint != null ? amountForInput(state.settings.joint) : '';
  // Placeholders stay short enough for a small phone; what the examples use goes in the hint.
  const exBudget = state.examples && state.settings.budget == null;
  const exIncome = state.examples && state.settings.income == null;
  els.sBudget.placeholder = exBudget ? `e.g. ${plain(EX.budget).replace(/\.00$/, '')}` : 'e.g. 1,200';
  els.sIncome.placeholder = exIncome ? `e.g. ${plain(EX.income).replace(/\.00$/, '')}` : 'After tax and CPF';
  els.sBudgetHint.textContent = `${BUDGET_HINT}${exBudget ? ` The examples use ${whole(EX.budget)}.` : ''}`;
  els.sIncomeHint.textContent = `${INCOME_HINT}${exIncome ? ` The examples use ${whole(EX.income)}.` : ''}`;
  els.sCurrency.value = state.currency;
  drawCurrency();
  renderLimitFields();
  disarmClear();
  els.sStorage.textContent = storageText();
  openSheet(els.settingsForm, 'Budget and settings', focusId ? $(focusId) : null, 'settings');
}
function renderLimitFields() {
  const lim = state.settings.limits || {};
  const ex = !hasLimits(lim) && state.examples ? EX.limits : {};
  els.sLimits.replaceChildren(
    ...LIMIT_CATS.map((cat) =>
      h(
        'label',
        { class: 'limit-field' },
        h('span', { class: 'limit-name' }, coin(cat), CAT_LABEL[cat]),
        h(
          'span',
          { class: 'amount amount-sm' },
          h('span', { class: 'amount-prefix', 'data-sym': '', 'aria-hidden': 'true' }, sym()),
          h('input', { type: 'text', inputmode: 'decimal', 'data-limit': cat, value: lim[cat] ? amountForInput(lim[cat]) : '', placeholder: ex[cat] ? plain(ex[cat]) : 'No limit', 'aria-label': `${CAT_LABEL[cat]} limit per month`, 'aria-describedby': 'sLimitsError' })
        )
      )
    )
  );
  const n = Object.keys(lim).length;
  els.sLimitsMeta.textContent = n ? plural(n, 'limit', 'limits') : 'None set';
  els.sLimitsBox.open = n > 0;
}

// Picking another currency only changes the label, so with amounts in the ledger it has to be meant.
const relabels = (code) => code !== state.currency && !state.examples && state.expenses.length + state.bills.length > 0;
function drawCurrency() {
  const code = els.sCurrency.value;
  els.sCurrencyOkWrap.hidden = !relabels(code);
  els.sCurrencyOk.checked = false;
  const what = joinAnd([state.expenses.length ? plural(state.expenses.length, 'entry', 'entries') : '', state.bills.length ? plural(state.bills.length, 'bill', 'bills') : ''].filter(Boolean));
  els.sCurrencyOkText.textContent = `Read all ${what} as ${currencyName(code)}, with the same numbers. This only corrects a wrong label.`;
}

// The amounts typed here are in the currency picked here.
const pickedCurrency = () => (CURRENCIES[els.sCurrency.value] ? els.sCurrency.value : 'SGD');
const readField = (input) => (input.value.trim() ? parseAmount(input.value.trim(), CURRENCIES[pickedCurrency()][1], pickedCurrency()) : null);
function onSettingsSubmit(ev) {
  ev.preventDefault();
  const limitInputs = [...els.sLimits.querySelectorAll('input[data-limit]')];
  const optional = (input, box, msg, text = 'Enter an amount above 0, or leave it blank.') => ({ input, box, msg, check: () => (input.value.trim() && readField(input) == null ? text : '') });
  const limitChecks = limitInputs.map((input) => optional(input, input.parentElement, els.sLimitsError, 'Each limit needs an amount above 0, or leave the box blank.'));
  if (limitChecks.some((f) => f.check())) els.sLimitsBox.open = true;
  if (!validate(els.settingsForm, [
    optional(els.sBudget, els.sBudgetBox, els.sBudgetError),
    optional(els.sIncome, els.sIncomeBox, els.sIncomeError),
    optional(els.sJoint, els.sJointBox, els.sJointError),
    ...limitChecks,
    { input: els.sCurrencyOk, box: null, msg: els.sCurrencyError, check: () => (relabels(els.sCurrency.value) && !els.sCurrencyOk.checked ? 'Tick the box to confirm, or pick the old currency again.' : '') },
  ])) return;
  const code = pickedCurrency();
  const [budget, income, joint] = [els.sBudget, els.sIncome, els.sJoint].map(readField);
  const limits = Object.fromEntries(limitInputs.map((input) => [input.dataset.limit, readField(input)]).filter(([, cents]) => cents != null));
  // A new amount counts from this month; changing an amount keeps the month it started.
  const jointSince = joint ? state.settings.jointSince || isoDate(new Date()).slice(0, 7) : null;
  state.settings = { budget, income, joint, jointSince, limits };
  state.currency = code;
  const saved = persist();
  closeSheet();
  syncSymbols();
  render();
  toast(saved ? 'Settings saved.' : notSaved());
}

let clearTimer = 0;
let armedAt = 0;
export function disarmClear() {
  clearTimeout(clearTimer);
  armedAt = 0;
  els.sClear.classList.remove('is-armed');
  els.sClear.textContent = state.examples ? 'Clear examples' : 'Delete all data';
}
function clearQuestion() {
  const parts = [];
  if (state.expenses.length) parts.push(plural(state.expenses.length, 'entry', 'entries'));
  if (state.bills.length) parts.push(plural(state.bills.length, 'bill', 'bills'));
  if (state.settings.budget != null || state.settings.income != null || hasLimits(state.settings.limits)) parts.push('your budget');
  return parts.length ? `Delete ${joinAnd(parts)}?` : 'Delete everything?';
}
function clearExamples() {
  leaveExamples();
  const saved = persist();
  render();
  toast(saved ? 'Examples cleared. Log your first expense at the top.' : `Examples cleared. ${notSaved()}`);
  window.scrollTo({ top: 0, behavior: smooth() });
  if (mqFine.matches) els.quickInput.focus({ preventScroll: true });
}
function onClear() {
  if (state.examples) {
    closeSheet();
    clearExamples();
    return;
  }
  if (!armedAt) {
    armedAt = performance.now();
    els.sClear.classList.add('is-armed');
    els.sClear.textContent = clearQuestion();
    clearTimeout(clearTimer);
    clearTimer = setTimeout(disarmClear, 5000);
    return;
  }
  // Both taps of a double tap land within a second, so the second one doesn't count.
  if (performance.now() - armedAt < 1000) return;
  const before = snapshot();
  // A fresh start must never overwrite the sheet's copy, so sync is switched off with it (Undo brings it back).
  const sheetBefore = sync.disconnect();
  // Names you said aren't bills are your data too, and so is what you wanted to be asked about again.
  const { recapSeen, notBills, waiting } = prefs;
  Object.assign(prefs, { recapSeen: '', notBills: [], waiting: [] });
  savePrefs();
  eraseAll();
  state.filter = null;
  state.search = '';
  els.search.value = '';
  closeSheet();
  syncSymbols();
  render();
  toast(sheetBefore ? 'All data deleted. Your Google Sheet keeps its copy.' : 'All data deleted. Showing the examples again.', {
    label: 'Undo',
    run: () => {
      sync.reconnect(sheetBefore);
      Object.assign(prefs, { recapSeen, notBills, waiting });
      savePrefs();
      const saved = putSnapshot(before);
      syncSymbols();
      render();
      toast(saved ? 'Everything is back.' : `Everything is back. ${notSaved()}`);
    },
  }, 10000);
}

els.sCurrency.replaceChildren(...Object.entries(CURRENCIES).map(([code, [s]]) => h('option', { value: code }, `${code} (${s})`)));

els.clearExamples.addEventListener('click', clearExamples);

els.settingsBtn.addEventListener('click', () => {
  openSettings();
  els.settingsBtn.querySelectorAll('circle').forEach((knob, i) => nudge(knob, `translateX(${i ? 5 : -5}px)`, 640)); // its knobs slide
});

els.sClear.addEventListener('click', onClear);
els.sCurrency.addEventListener('change', drawCurrency);

els.settingsForm.addEventListener('submit', onSettingsSubmit);

els.sVersion.hidden = !buildVersion;
els.sVersion.textContent = buildVersion ? `Version ${buildVersion.replace(/^pocket-ledger-/, '')}` : '';
