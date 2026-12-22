// Bringing in a backup or a CSV, from a file or pasted.
import { parseBackup, planRestore } from '../domain/backup.js';
import { learnCategories } from '../domain/categorize.js';
import { parseCSV, rowsToEntries } from '../domain/csv.js';
import { dupKey, hasLimits } from '../domain/records.js';
import { joinAnd, plural } from '../domain/text.js';
import { forget } from '../storage/browser-storage.js';
import {
  applySortOther, KEYS, leaveExamples, loadState, persistBills, persistEntries, persistSettings, putSnapshot,
  restoreCats, snapshot,
} from '../storage/ledger.js';
import { decimals, forgetLearned, learnedNow, state } from '../state.js';
import { els, mqFine } from './dom.js';
import { clearErrors, fieldError, syncSymbols } from './forms.js';
import { render } from './redraw.js';
import { closeSheet, openSheet } from './sheet.js';
import { toast } from './toast.js';

// Restore from file and Paste data both land here. A backup starts with "{"; anything else is read as CSV.
// Returns a message when nothing could be brought in, or null once it is in.
function importText(text) {
  const t = String(text || '').replace(/^\uFEFF/, '').trim();
  return t[0] === '{' || t[0] === '[' ? restoreBackup(t) : importCSV(t);
}

async function onImport() {
  const file = els.sImport.files && els.sImport.files[0];
  if (!file) return;
  let text = '';
  try {
    text = await file.text();
  } catch (err) {
    toast("Couldn't read that file.");
    return;
  } finally {
    els.sImport.value = '';
  }
  const problem = text.replace(/^\uFEFF/, '').trim() ? importText(text) : 'That file is empty.';
  if (problem) toast(problem);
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

export function restoreBackup(text, opts = {}) {
  const parsed = parseBackup(text);
  if (parsed.error) return parsed.error;
  const b = parsed.backup;
  if (!b.expenses.length && !b.bills.length && b.settings.budget == null && b.settings.income == null && b.settings.joint == null && !hasLimits(b.settings.limits)) return 'That backup has nothing in it.';
  const before = snapshot();
  const plan = planRestore(state, b);
  state.examples = false;
  state.expenses = plan.expenses;
  state.bills = plan.bills;
  state.settings = plan.settings;
  state.currency = plan.currency;
  state.filter = null;
  forgetLearned();
  applySortOther();
  const saved = [persistEntries(), persistBills(), persistSettings()].every(Boolean);
  syncSymbols();
  closeSheet();
  render();
  const parts = [];
  if (plan.added.entries) parts.push(plural(plan.added.entries, 'entry', 'entries'));
  if (plan.added.bills) parts.push(plural(plan.added.bills, 'bill', 'bills'));
  if (plan.filled.length === 2) parts.push('your budget and take-home pay');
  else if (plan.filled[0] === 'budget') parts.push('your budget');
  else if (plan.filled[0] === 'income') parts.push('your take-home pay');
  if (plan.jointFilled) parts.push('your joint account amount');
  if (plan.limitsFilled) parts.push('your category limits');
  let msg = parts.length ? `Restored ${joinAnd(parts)}.` : 'Nothing new to restore.';
  if (plan.already) msg += ` ${plural(plan.already, 'entry was', 'entries were')} already here.`;
  if (b.unreadable > 0) msg += ` ${plural(b.unreadable, 'entry', 'entries')} couldn't be read.`;
  if (plan.currency !== before.currency) msg += ` Currency set to ${plan.currency}.`;
  if (plan.otherCurrency) msg += ` The backup was in ${plan.otherCurrency}. Your currency stays ${plan.currency}.`;
  if (!saved) msg += ' Storage is blocked.';
  const changed = before.examples || parts.length || plan.currency !== before.currency;
  // A restore from the Google Sheet only adds, and undoing it would sync the sheet's own entries away, so it has no Undo.
  toast(msg, changed && opts.undo !== false ? {
    label: 'Undo',
    run: () => {
      putSnapshot(before);
      syncSymbols();
      render();
      toast('Restore undone.');
    },
  } : undefined, 10000);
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
      persistSettings();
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
  const saved = persistEntries();
  closeSheet();
  render();
  const unmatched = fresh.filter((e) => e.cat === 'other' && e.catSource !== 'user').length;
  let msg = `Imported ${plural(added, 'entry', 'entries')}${result.incoming ? `, ${plural(result.incoming, 'incoming payment', 'incoming payments')} skipped` : ''}${result.credits ? `, ${plural(result.credits, 'payment or refund', 'payments or refunds')} skipped` : ''}.`;
  if (dup) msg += ` ${dup} matched ${dup === 1 ? 'an entry' : 'entries'} already here and ${dup === 1 ? 'was' : 'were'} skipped.`;
  if (result.skipped) msg += ` ${plural(result.skipped, 'row', 'rows')} had no date or amount.`;
  if (added) msg += unmatched ? ` ${plural(unmatched, 'entry', 'entries')} had no match and went to Other.` : ' Every entry got a category.';
  if (older.length) msg += ` ${plural(older.length, 'older entry', 'older entries')} sorted out of Other too.`;
  msg += currencyNote + (saved ? '' : ' Storage is blocked.');
  const undo = { cleared, ids: freshIds, sorted: older, currency: prevCurrency };
  toast(msg, added || older.length || prevCurrency ? { label: 'Undo', run: () => undoImport(undo) } : undefined, 10000);
  return null;
}
// Takes the import back out: its entries, the older ones it sorted out of Other, and a currency it set.
function undoImport(u) {
  if (u.currency) {
    state.currency = u.currency;
    persistSettings();
  }
  if (u.cleared) {
    forget([KEYS.expenses, KEYS.bills]);
    loadState();
  } else {
    state.expenses = state.expenses.filter((e) => !u.ids.has(e.id));
    restoreCats(u.sorted);
    forgetLearned();
    persistEntries();
  }
  syncSymbols();
  render();
  toast('Import undone.');
}

els.sImport.addEventListener('change', onImport);
els.sPaste.addEventListener('click', openPaste);
els.pasteForm.addEventListener('submit', onPasteSubmit);
