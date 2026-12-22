// Bringing in a backup or a CSV, from a file or pasted.
import { parseBackup, planRestore } from '../domain/backup.js';
import { total } from '../domain/categories.js';
import { learnCategories } from '../domain/categorize.js';
import { parseCSV, rowsToEntries } from '../domain/csv.js';
import { currencyName } from '../domain/money.js';
import { dupKey, hasLimits } from '../domain/records.js';
import { joinAnd, plural } from '../domain/text.js';
import { applySortOther, backToExamples, leaveExamples, persist, putSnapshot, replaceLedger, restoreCats, snapshot } from '../storage/ledger.js';
import { decimals, forgetLearned, learnedNow, state } from '../state.js';
import { els, mqFine } from './dom.js';
import { notSaved } from './format.js';
import { clearErrors, fieldError, syncSymbols } from './forms.js';
import { render } from './redraw.js';
import { entryRow, openReview } from './review-sheet.js';
import { closeSheet, openSheet } from './sheet.js';
import { toast } from './toast.js';

// Restore from file and Paste data both land here. A backup starts with "{"; anything else is read as CSV.
// Returns a message when nothing could be brought in, or null once it is in or being looked over.
function importText(text) {
  const t = String(text || '').replace(/^\uFEFF/, '').trim();
  return t[0] === '{' || t[0] === '[' ? restoreBackup(t) : importCSV(t);
}

async function textFrom(input) {
  const file = input.files && input.files[0];
  if (!file) return null;
  try {
    return await file.text();
  } catch (err) {
    toast("Couldn't read that file.");
    return null;
  } finally {
    input.value = '';
  }
}
async function onImport() {
  const text = await textFrom(els.sImport);
  if (text == null) return;
  const problem = text.replace(/^\uFEFF/, '').trim() ? importText(text) : 'That file is empty.';
  if (problem) openReview({ title: 'Nothing was imported', lead: problem });
}
// Only a backup will do here: a CSV has no bills or settings to put back.
export async function restoreFile(input) {
  const text = await textFrom(input);
  if (text == null) return;
  const problem = restoreBackup(text);
  if (problem) openReview({ title: 'Nothing was restored', lead: problem });
}

function openPaste() {
  els.pText.readOnly = false;
  els.pText.value = '';
  els.pLabel.textContent = 'Backup or CSV text';
  els.pHint.textContent = 'Paste the text from Copy backup or Copy CSV in your old Pocket Ledger, then tap Import.';
  els.pImport.hidden = false;
  els.pSelect.hidden = true;
  clearErrors(els.pasteForm);
  openSheet(els.pasteForm, 'Paste data', mqFine.matches ? els.pText : null);
}
function onPasteSubmit(ev) {
  ev.preventDefault();
  if (els.pText.readOnly) return;
  clearErrors(els.pasteForm);
  const text = els.pText.value;
  const problem = text.replace(/^\uFEFF/, '').trim() ? importText(text) : 'Paste your backup or CSV text first.';
  if (!problem) return;
  fieldError(els.pText, null, els.pError, problem);
  if (mqFine.matches) els.pText.focus();
}

const SETTING_NAMES = { budget: 'your budget', income: 'your take-home pay', joint: 'your joint account amount', limits: 'your category limits' };

// Checks the whole restore first. A clean backup goes straight in, with Undo; one with something missing is shown first.
// Returns a message when nothing changed. `done` hears how it ended: true once it is saved on this phone.
export function restoreBackup(text, { undo = true, done = () => {} } = {}) {
  const parsed = parseBackup(text);
  if (parsed.error) return parsed.error;
  const { backup, issues } = parsed;
  const s = backup.settings;
  if (!backup.expenses.length && !backup.bills.length && s.budget == null && s.income == null && s.joint == null && !hasLimits(s.limits)) {
    return issues.entries + issues.bills ? "Nothing in that backup can be read. Nothing was changed." : 'That backup has nothing in it.';
  }
  const plan = planRestore(state, backup);
  if (plan.blocked) return `That backup is in ${currencyName(plan.currency)} and this ledger is in ${currencyName(state.currency)}. Amounts aren't converted, so adding them together would give wrong totals. Nothing was changed.`;
  if (!parsed.needsOk) return applyRestore(plan, issues, undo, done);

  const adding = joinAnd([plan.added.entries ? plural(plan.added.entries, 'entry', 'entries') : '', plan.added.bills ? plural(plan.added.bills, 'bill', 'bills') : ''].filter(Boolean)) || 'the settings';
  const lost = [issues.entries ? plural(issues.entries, 'entry', 'entries') : '', issues.bills ? plural(issues.bills, 'bill', 'bills') : '', issues.settings ? plural(issues.settings, 'setting', 'settings') : ''].filter(Boolean);
  const added = plan.ledger.expenses.slice(plan.ledger.expenses.length - plan.added.entries);
  openReview({
    title: 'Check this backup',
    lead: lost.length ? `This backup is damaged. ${joinAnd(lost)} in it can't be read. The rest can still be restored.` : "This backup doesn't say which currency it is in.",
    groups: [
      { key: 'add', label: 'Will be added', count: plan.added.entries, total: total(added), rows: added.map(entryRow) },
      { key: 'dup', label: 'Already here', count: plan.already },
      { key: 'bad', label: "Can't be read", count: issues.entries + issues.bills },
    ],
    confirm: issues.currency ? `The amounts in this backup are in ${currencyName(state.currency)}` : `Restore without the ${lost.length ? 'part that can\'t be read' : 'rest'}`,
    go: `Restore ${adding}`,
    run: () => applyRestore(plan, issues, undo, done),
  });
  return null;
}
function applyRestore(plan, issues, undo, done) {
  const before = snapshot();
  const recovering = Boolean(state.recovery);
  const why = replaceLedger(plan.ledger);
  if (why) {
    done(false);
    return why === 'aside'
      ? "There's no room to keep the damaged data on this phone. Save a copy of it first, then restore."
      : "This phone couldn't save the restored ledger, so nothing was changed. Free up some space, or allow storage for this site, and try again.";
  }
  // The names in the restored entries may sort older ones out of Other.
  if (applySortOther().length) persist();
  syncSymbols();
  closeSheet();
  render();
  const parts = [];
  if (plan.added.entries) parts.push(plural(plan.added.entries, 'entry', 'entries'));
  if (plan.added.bills) parts.push(plural(plan.added.bills, 'bill', 'bills'));
  if (plan.filled.length === 2) parts.push('your budget and take-home pay');
  else if (plan.filled.length) parts.push(SETTING_NAMES[plan.filled[0]]);
  if (plan.jointFilled) parts.push(SETTING_NAMES.joint);
  if (plan.limitsFilled) parts.push(SETTING_NAMES.limits);
  let msg = parts.length ? `Restored ${joinAnd(parts)}.` : 'Nothing new to restore.';
  if (plan.already) msg += ` ${plural(plan.already, 'entry was', 'entries were')} already here${plan.differ ? `, ${plan.differ} with changes: this phone's version was kept` : ''}.`;
  if (issues.entries + issues.bills) msg += ` ${plural(issues.entries + issues.bills, 'record', 'records')} couldn't be read.`;
  if (issues.twins) msg += ` ${plural(issues.twins, 'record was', 'records were')} in the backup twice and came in once.`;
  if (plan.currencyChanged) msg += ` Currency set to ${state.currency}.`;
  if (plan.cleared.length) msg += ` ${joinAnd(plan.cleared.map((k) => SETTING_NAMES[k])).replace(/^y/, 'Y')} ${plan.cleared.length === 1 && plan.cleared[0] !== 'limits' ? 'was' : 'were'} in the old currency, so set ${plan.cleared.length === 1 && plan.cleared[0] !== 'limits' ? 'it' : 'them'} again.`;
  const changed = before.examples || parts.length || plan.currencyChanged;
  // Undo isn't offered for a restore from the Google Sheet (it would sync the sheet's own entries away), nor after a
  // damaged ledger, which there is no going back to.
  toast(msg, changed && undo && !recovering ? {
    label: 'Undo',
    run: () => {
      const saved = putSnapshot(before);
      syncSymbols();
      render();
      toast(saved ? 'Restore undone.' : `Restore undone. ${notSaved()}`);
    },
  } : undefined, 10000);
  done(true);
  return null;
}

function importCSV(text) {
  const result = rowsToEntries(parseCSV(text), Date.now(), decimals(), state.examples ? learnCategories([]) : learnedNow());
  if (result.error) return result.error;
  if (!result.entries.length) {
    if (result.incoming) return `No spending found. ${plural(result.incoming, 'incoming payment was', 'incoming payments were')} skipped.`;
    if (result.credits) return `No spending found. ${plural(result.credits, 'payment or refund was', 'payments or refunds were')} skipped.`;
    return `No usable rows found${result.skipped ? `, ${result.skipped} skipped` : ''}.`;
  }
  const firstEntries = state.examples || !state.expenses.length;
  const cleared = leaveExamples();
  // The app's own file says which currency it was in. An app with no entries yet switches to it.
  let prevCurrency = null;
  let currencyNote = '';
  if (result.currency && result.currency !== state.currency) {
    if (firstEntries) {
      prevCurrency = state.currency;
      state.currency = result.currency;
      syncSymbols();
      currencyNote = ` Currency set to ${result.currency}.`;
    } else currencyNote = ` This file was in ${result.currency}. Your currency stays ${state.currency}.`;
  }
  // Rows already here are matched one for one, so two identical coffees on the same day both come in.
  const have = new Map();
  for (const e of state.expenses) have.set(dupKey(e), (have.get(dupKey(e)) || 0) + 1);
  const fresh = [];
  let dup = 0;
  for (const e of result.entries) {
    const k = dupKey(e);
    const left = have.get(k) || 0;
    if (left) {
      have.set(k, left - 1);
      dup += 1;
      continue;
    }
    state.expenses.push(e);
    fresh.push(e);
  }
  const added = fresh.length;
  forgetLearned();
  const freshIds = new Set(fresh.map((e) => e.id));
  const older = applySortOther().filter((m) => !freshIds.has(m.id));
  const saved = persist();
  closeSheet();
  render();
  const unmatched = fresh.filter((e) => e.cat === 'other' && e.catSource !== 'user').length;
  let msg = `Imported ${plural(added, 'entry', 'entries')}${result.incoming ? `, ${plural(result.incoming, 'incoming payment', 'incoming payments')} skipped` : ''}${result.credits ? `, ${plural(result.credits, 'payment or refund', 'payments or refunds')} skipped` : ''}.`;
  if (dup) msg += ` ${dup} matched ${dup === 1 ? 'an entry' : 'entries'} already here and ${dup === 1 ? 'was' : 'were'} skipped.`;
  if (result.skipped) msg += ` ${plural(result.skipped, 'row', 'rows')} had no date or amount.`;
  if (added) msg += unmatched ? ` ${plural(unmatched, 'entry', 'entries')} had no match and went to Other.` : ' Every entry got a category.';
  if (older.length) msg += ` ${plural(older.length, 'older entry', 'older entries')} sorted out of Other too.`;
  msg += currencyNote + (saved ? '' : ` ${notSaved()}`);
  const undo = { cleared, ids: freshIds, sorted: older, currency: prevCurrency };
  toast(msg, added || older.length || prevCurrency ? { label: 'Undo', run: () => undoImport(undo) } : undefined, 10000);
  return null;
}
// Takes the import back out: its entries, the older ones it sorted out of Other, and a currency it set.
function undoImport(u) {
  if (u.currency) state.currency = u.currency;
  if (u.cleared) backToExamples();
  else {
    state.expenses = state.expenses.filter((e) => !u.ids.has(e.id));
    restoreCats(u.sorted);
    forgetLearned();
    persist();
  }
  syncSymbols();
  render();
  toast('Import undone.');
}

els.sImport.addEventListener('change', onImport);
els.sPaste.addEventListener('click', openPaste);
els.pasteForm.addEventListener('submit', onPasteSubmit);
