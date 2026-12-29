// Getting the ledger out: CSV, backup file, or text to copy.
import { makeBackup } from '../domain/backup.js';
import { toCSV } from '../domain/csv.js';
import { isoDate } from '../domain/dates.js';
import { joinAnd, plural } from '../domain/text.js';
import { state } from '../state.js';
import { $, els, h } from './dom.js';
import { clearErrors } from './forms.js';
import { nudge } from './motion.js';
import { openSheet } from './sheet.js';
import { toast } from './toast.js';

// Inside the Claude viewer, files go through the downloads capability; a saved copy of this file uses a normal download.
const host = window.claude && typeof window.claude.use === 'function' ? window.claude : null;
let downloads = host ? undefined : false; // false: plain browser, undefined: still asking, null: unavailable here
const refused = new Set(); // file types this view won't save ('csv', 'json'); those are copied instead
const downloadsReady = host
  ? host.use('downloads').then((d) => { downloads = d || null; }, () => { downloads = null; }).then(updateExportButtons)
  : Promise.resolve();
const copies = (kind) => downloads === null || refused.has(kind);

function updateExportButtons() {
  const label = copies('csv') ? 'Copy CSV' : 'Export CSV';
  $('exportLabel').textContent = label;
  els.exportBtn.setAttribute('aria-label', label);
  els.exportBtn.title = copies('csv') ? 'Copy every entry as CSV text' : 'Download every entry as a CSV file';
  els.sExport.textContent = label;
  els.sBackup.textContent = copies('json') ? 'Copy backup' : 'Back up everything';
}
function browserDownload(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
// A normal download. The phone build replaces this to use the share sheet on iPhone and iPad.
async function downloadFile(filename, text, type) {
  // iPhone, iPod, and iPad (which says MacIntel but has a touch screen) save through the share sheet.
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const file = apple && typeof File === 'function' ? new File([text], filename, { type: type.split(';')[0] }) : null;
  let shareable = false;
  try {
    shareable = Boolean(file && navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (err) {
    shareable = false;
  }
  if (shareable) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }
  // Android, computers, and anything the share sheet refuses: a normal download (Chrome puts it in Downloads).
  browserDownload(filename, text, type);
  return 'saved';
}
// Copying is blocked: show the text so it can be selected and copied by hand.
function showText(title, text) {
  els.pText.value = text;
  els.pText.readOnly = true;
  els.pLabel.textContent = 'Select all of this and copy it';
  els.pHint.textContent = "Copying is blocked here, so copy it by hand: press and hold the text, then Select All and Copy. In the new app: Settings > Paste data.";
  els.pImport.hidden = true;
  els.pSelect.hidden = false;
  clearErrors(els.pasteForm);
  openSheet(els.pasteForm, title, null, 'csv');
}
function selectShown() {
  const ta = els.pText;
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (err) {
    ok = false;
  }
  if (ok) toast('Copied. In the new app: Settings > Paste data.');
}
// True once it is copied; false when it is only shown, to be copied by hand.
export function copyText(text, okMessage, title) {
  const fallback = () => {
    const ta = h('textarea', { class: 'sr-only', readonly: true, 'aria-hidden': 'true' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    ta.remove();
    if (ok) toast(okMessage);
    else showText(title, text);
    return ok;
  };
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => { toast(okMessage); return true; }, fallback);
  return Promise.resolve(fallback());
}
// Hands a file over the best way this view allows: the viewer's downloads inside claude.ai, a normal download
// in a browser, and otherwise the clipboard. True once it has left the app.
export async function offerFile(f) {
  if (downloads === false) {
    const result = await downloadFile(f.filename, f.text, f.type);
    toast(result === 'cancelled' ? f.cancelled : f.done);
    return result !== 'cancelled';
  }
  if (downloads === undefined) await downloadsReady;
  if (downloads && !refused.has(f.kind)) {
    try {
      await downloads.save({ filename: f.filename, data: f.text });
      toast(f.savedAs);
      return true;
    } catch (err) {
      const code = err && err.code;
      const copyLabel = f.kind === 'csv' ? 'Copy CSV' : 'Copy backup';
      if (code === 'declined') toast(f.cancelled);
      else if (code === 'rate_limited') toast('A save prompt is already open.');
      else if (code === 'too_large') toast('The file is too large to save here.');
      else if (code === 'bad_request' || code === 'transform_error') toast("Couldn't build the file. Try again.");
      else if (code === 'extension_not_enabled' || code === 'rejected_extension') {
        // Only this file type is off here: the other one may still save.
        refused.add(f.kind);
        updateExportButtons();
        toast(`${f.kind === 'csv' ? 'CSV files' : 'Backup files'} can't be saved in this view. Use ${copyLabel} instead.`);
      } else {
        downloads = null;
        updateExportButtons();
        toast(`Downloads are off in this view. Use ${copyLabel} instead.`);
      }
    }
    return false;
  }
  return copyText(f.text.replace(/^\uFEFF/, ''), f.copied, f.title);
}
async function exportCSV() {
  const count = state.expenses.length;
  if (!count) return toast('Nothing to export yet. Log an expense first.');
  const what = `${plural(count, 'entry', 'entries')}${state.examples ? ' (examples)' : ''}`;
  // Examples get their own name, so a test export can't be mistaken for a real one later.
  const filename = `${state.examples ? 'pocket-ledger-examples' : 'expenses'}-${isoDate(new Date())}.csv`;
  return offerFile({
    kind: 'csv',
    filename,
    text: toCSV(state.expenses, state.currency),
    type: 'text/csv;charset=utf-8',
    done: `Exported ${what}.`,
    savedAs: `Saved ${filename} with ${what}.`,
    cancelled: 'Export cancelled.',
    copied: `Copied ${what}. In the new app: Settings > Paste data.`,
    title: 'Copy your entries',
  });
}
async function backupAll() {
  if (state.examples) return toast('Nothing to back up yet. These are examples.');
  const today = new Date();
  const filename = `pocket-ledger-backup-${isoDate(today)}.json`;
  const what = joinAnd([plural(state.expenses.length, 'entry', 'entries'), plural(state.bills.length, 'bill', 'bills'), 'your settings']);
  return offerFile({
    kind: 'json',
    filename,
    text: JSON.stringify(makeBackup({ expenses: state.expenses, bills: state.bills, settings: state.settings, currency: state.currency, today })),
    type: 'application/json',
    done: `Backed up ${what}.`,
    savedAs: `Saved ${filename} with ${what}.`,
    cancelled: 'Backup cancelled.',
    copied: 'Copied your backup. In the new app: Settings > Paste data.',
    title: 'Copy your backup',
  });
}

els.exportBtn.addEventListener('click', () => {
  nudge(els.exportBtn.querySelector('path'), 'translateY(3px)');
  exportCSV();
});
els.sExport.addEventListener('click', exportCSV);
els.sBackup.addEventListener('click', backupAll);

els.pSelect.addEventListener('click', selectShown);

els.storageBackup.addEventListener('click', backupAll);
