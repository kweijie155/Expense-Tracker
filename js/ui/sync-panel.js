// Google Sheets sync: when to send, what to say about it, and its sheet.
import { makeBackup } from '../domain/backup.js';
import { plural } from '../domain/text.js';
import { forget, parseJSON, read, write } from '../storage/browser-storage.js';
import { state } from '../state.js';
import { callSheet, deviceCode, sheetUrlOk } from '../sync/sheets-client.js';
import { buildVersion, els } from './dom.js';
import { copyText } from './export.js';
import { ago } from './format.js';
import { clearErrors, fieldError } from './forms.js';
import { restoreBackup } from './import.js';
import { renderFooter } from './redraw.js';
import { closeSheet, openSheet, sheetIsOpen } from './sheet.js';
import { toast } from './toast.js';

// The claude.ai copy can't reach other sites, so sync lives in the phone build. A few seconds after each
// change, a full copy goes to a script the owner deployed on their own Google Sheet; nothing else sees it.
export const SHEET_KEY = 'pocket-ledger:sheet';

const sheetAvailable = Boolean(buildVersion);
export const sheet = { config: null, busy: false, again: false, timer: 0, error: null, paused: false, warned: false };
export function sheetLoad() {
  const raw = sheetAvailable ? parseJSON(read(SHEET_KEY)) : null;
  sheet.config = raw && typeof raw === 'object' && sheetUrlOk(raw.url) && typeof raw.code === 'string' && raw.code.length >= 20 ? raw : null;
}
export function sheetSave(cfg) {
  sheet.config = cfg;
  if (cfg) write(SHEET_KEY, JSON.stringify(cfg));
  else {
    clearTimeout(sheet.timer);
    forget([SHEET_KEY]);
  }
}

function sheetProblem(err) {
  const code = err && err.code;
  if (code === 'offline') return "You're offline. It syncs when you're back online.";
  if (code === 'busy') return 'The sheet was busy. It tries again with your next change.';
  if (code === 'other-device') return 'This sheet is linked to another phone. In the sheet, choose Pocket Ledger > Link a new phone, then try again.';
  if (code === 'would-erase') {
    const n = (err.data && err.data.stored && err.data.stored.entries) || 0;
    return `The sheet has ${plural(n, 'entry', 'entries')} and this phone has none, so nothing was sent. Restore from the sheet first.`;
  }
  if (code === 'bad-request' || code === 'script-error') return "The sheet's script had a problem. Paste the whole script again, then deploy a new version.";
  return "Couldn't reach your sheet. Check the web app URL, and that Who has access is set to Anyone.";
}
// Every saved change lands here: a few seconds of quiet, then one sync with everything.
export function sheetSoon() {
  if (!sheet.config || state.examples || state.recovery) return;
  if (!sheet.config.pending) {
    sheet.config.pending = true;
    write(SHEET_KEY, JSON.stringify(sheet.config));
  }
  clearTimeout(sheet.timer);
  if (!sheet.paused) sheet.timer = setTimeout(() => sheetPush(), 2500);
  renderSheet();
}
export async function sheetPush(manual = false) {
  if (!sheet.config || state.examples || state.recovery) return false;
  if (sheet.busy) {
    sheet.again = true;
    return false;
  }
  clearTimeout(sheet.timer);
  sheet.busy = true;
  renderSheet();
  const cfg = sheet.config;
  const backup = makeBackup({ expenses: state.expenses, bills: state.bills, settings: state.settings, currency: state.currency, today: new Date() });
  let ok = false;
  try {
    const r = await callSheet(cfg, 'push', { backup });
    if (sheet.config === cfg) {
      cfg.last = Date.now();
      cfg.pending = false;
      if (typeof r.sheet === 'string' && r.sheet) cfg.name = r.sheet.slice(0, 120);
      sheetSave(cfg);
    }
    sheet.error = null;
    sheet.paused = false;
    sheet.warned = false;
    ok = true;
  } catch (err) {
    if (sheet.config === cfg) {
      sheet.error = err;
      sheet.paused = err.code === 'other-device' || err.code === 'would-erase';
      // Say so once, not on every change. Being offline is expected, so it only shows in the status line.
      // With the Google Sheets sheet open, its status line already says it: no second message.
      const inSync = sheetIsOpen() && !els.syncForm.hidden;
      if (!inSync && (manual || (!sheet.warned && err.code !== 'offline' && err.code !== 'busy'))) {
        sheet.warned = true;
        toast(`Not synced. ${sheetProblem(err)}`, err.code === 'would-erase' ? { label: 'Restore', run: sheetRestore } : undefined, 9000);
      }
    }
  } finally {
    sheet.busy = false;
    if (sheet.again) {
      sheet.again = false;
      sheetSoon();
    }
    renderSheet();
    renderFooter();
  }
  return ok;
}

function sheetStatus() {
  const cfg = sheet.config;
  if (!cfg) return 'Not set up. Keep a live copy of your entries in your own Google Sheet.';
  const name = `“${cfg.name || 'your sheet'}”`;
  if (sheet.busy) return `Syncing to ${name}...`;
  if (sheet.error) return `Not synced. ${sheetProblem(sheet.error)}`;
  if (state.examples) return `Connected to ${name}. Your first entry will sync.`;
  if (cfg.pending) return `Connected to ${name}. Changes are waiting to sync.`;
  return cfg.last ? `Synced to ${name} ${ago(cfg.last)}.` : `Connected to ${name}.`;
}
export function sheetNote() {
  if (!sheet.config || state.examples) return '';
  if (sheet.error || sheet.config.pending) return ' Google Sheets: not synced yet.';
  return sheet.config.last ? ` Synced to Google Sheets ${ago(sheet.config.last)}.` : '';
}
export function renderSheet() {
  els.sSyncWrap.hidden = !sheetAvailable;
  if (!sheetAvailable) return;
  const linked = Boolean(sheet.config);
  const status = sheetStatus();
  els.sSyncStatus.textContent = status;
  els.sSync.textContent = linked ? 'Sync settings' : 'Set up sync';
  els.gSetup.hidden = linked;
  els.gLinked.hidden = !linked;
  els.gStatus.textContent = status;
  els.gStatus.classList.toggle('is-warn', Boolean(sheet.error));
  els.gNow.disabled = sheet.busy || state.examples;
  els.gOpen.hidden = !(linked && sheet.config.link);
  if (linked && sheet.config.link) els.gOpen.href = sheet.config.link;
}
function openSync() {
  clearErrors(els.syncForm);
  els.gUrl.value = '';
  els.gScriptUrl.textContent = new URL('google-sheets-script.txt', location.href).href;
  renderSheet();
  openSheet(els.syncForm, 'Google Sheets', null);
}
async function onSheetConnect(ev) {
  ev.preventDefault();
  if (els.gConnect.disabled) return;
  clearErrors(els.syncForm);
  const url = els.gUrl.value.trim();
  if (!sheetUrlOk(url)) {
    const msg = /\/dev(\?|$)/.test(url)
      ? 'That is the test address. Use the Web app URL that ends in /exec (Deploy > Manage deployments).'
      : 'Paste the Web app URL. It starts with https://script.google.com/ and ends in /exec.';
    fieldError(els.gUrl, null, els.gError, msg);
    return;
  }
  const cfg = { url, code: deviceCode(), name: '', link: '', last: 0, pending: true };
  els.gConnect.disabled = true;
  els.gConnect.textContent = 'Connecting...';
  try {
    const hello = await callSheet(cfg, 'hello');
    cfg.name = typeof hello.sheet === 'string' && hello.sheet ? hello.sheet.slice(0, 120) : 'your sheet';
    cfg.link = typeof hello.url === 'string' && /^https:\/\/docs\.google\.com\//.test(hello.url) ? hello.url : '';
    const stored = hello.stored || {};
    // The sheet already has a ledger (from this phone before, or an earlier one): bring it in before
    // anything is sent, so nothing on either side is lost. If that fails, nothing is sent at all.
    const pulled = stored.entries > 0 || stored.bills > 0 ? await callSheet(cfg, 'pull') : null;
    sheet.error = null;
    sheet.paused = false;
    sheet.warned = false;
    sheetSave(cfg);
    if (pulled && pulled.backup) {
      const problem = restoreBackup(JSON.stringify(pulled.backup), { undo: false });
      if (problem) toast(problem);
    } else {
      closeSheet();
      toast(`Connected to “${cfg.name}”.${state.examples ? ' Your first entry will sync.' : ''}`);
    }
    if (!state.examples) await sheetPush(true);
  } catch (err) {
    if (sheet.config === cfg) sheetSave(null);
    fieldError(els.gUrl, null, els.gError, sheetProblem(err));
  } finally {
    els.gConnect.disabled = false;
    els.gConnect.textContent = 'Connect';
    renderSheet();
    renderFooter();
  }
}
export async function sheetRestore() {
  if (!sheet.config) return;
  els.gRestore.disabled = true;
  try {
    const r = await callSheet(sheet.config, 'pull');
    if (!r.backup) {
      toast('The sheet has nothing to restore yet.');
      return;
    }
    sheet.error = null;
    sheet.paused = false;
    const problem = restoreBackup(JSON.stringify(r.backup), { undo: false });
    if (problem) toast(problem);
  } catch (err) {
    toast(`Couldn't restore. ${sheetProblem(err)}`, undefined, 9000);
  } finally {
    els.gRestore.disabled = false;
    renderSheet();
  }
}
function sheetDisconnect() {
  sheetSave(null);
  sheet.error = null;
  sheet.paused = false;
  closeSheet();
  renderSheet();
  renderFooter();
  toast('Disconnected. Your Google Sheet keeps its copy.');
}
function copySheetScript() {
  const node = document.getElementById('sheetScript');
  const text = node ? node.textContent.trim() : '';
  if (!text) {
    toast('Open google-sheets-script.txt at this app’s address to get the script.');
    return;
  }
  copyText(`${text}\n`, 'Setup script copied.', 'Setup script');
}

els.sSync.addEventListener('click', openSync);
els.syncForm.addEventListener('submit', onSheetConnect);
els.gCopy.addEventListener('click', copySheetScript);
els.gNow.addEventListener('click', async () => {
  if (await sheetPush(true)) toast('Synced.');
});
els.gRestore.addEventListener('click', sheetRestore);
els.gOff.addEventListener('click', sheetDisconnect);

export function startSync() {
  // Catch up when the app comes back, when the connection returns, and just before the phone pauses it.
  document.addEventListener('visibilitychange', () => {
    if (sheet.config && sheet.config.pending && !sheet.paused) sheetPush();
  });
  window.addEventListener('online', () => {
    if (sheet.config && sheet.config.pending && !sheet.paused) sheetPush();
  });
  setInterval(() => {
    if (!document.hidden && sheet.config) {
      renderSheet();
      renderFooter();
    }
  }, 30000);
}
