// Google Sheets sync on screen: linking, what is and isn't synced yet, and what to do when the two sides disagree.
import { makeBackup } from '../domain/backup.js';
import { uid } from '../domain/ids.js';
import { plural } from '../domain/text.js';
import { forget, parseJSON, read, write } from '../storage/browser-storage.js';
import { catchUp, onRecovering, saving } from '../storage/ledger.js';
import { state } from '../state.js';
import { createSync, OLD_SYNC_KEY, SYNC_KEY } from '../sync/engine.js';
import { callSheet, deviceCode, sheetUrlOk } from '../sync/sheets-client.js';
import { buildVersion, els, h } from './dom.js';
import { copyText } from './export.js';
import { ago } from './format.js';
import { clearErrors, fieldError, validate } from './forms.js';
import { restoreBackup } from './import.js';
import { render, renderFooter } from './redraw.js';
import { closeSheet, openSheet, sheetIsOpen } from './sheet.js';
import { hideToast, toast } from './toast.js';

// A copy of the page opened from somewhere else can't reach other sites, so sync only shows in the published app.
const available = Boolean(buildVersion);
export const SYNC_KEYS = [SYNC_KEY, OLD_SYNC_KEY];

export const sync = createSync({
  call: callSheet,
  urlOk: sheetUrlOk,
  deviceCode,
  newId: uid,
  store: { get: (k) => (available ? parseJSON(read(k)) : null), set: (k, v) => write(k, JSON.stringify(v)), remove: (k) => forget([k]) },
  // Only what is saved on this phone is ever sent. Never the examples, and never while a damaged ledger is waiting.
  ledger: () => ({
    ready: !state.examples && !state.recovery && saving.durable,
    rev: state.rev,
    text: () => JSON.stringify(makeBackup({ expenses: state.expenses, bills: state.bills, settings: state.settings, currency: state.currency, today: new Date() })),
  }),
  // Two windows of the app take turns, and each starts from what the other one saved.
  withLock: (fn) => {
    const go = () => {
      if (catchUp()) render();
      return fn();
    };
    return navigator.locks ? navigator.locks.request(SYNC_KEY, { ifAvailable: true }, (lock) => (lock ? go() : undefined)) : go();
  },
  onChange: () => {
    renderSheet();
    renderFooter();
    tell();
  },
});
// A repaired ledger may hold less than the sheet does, so it is never sent by itself.
onRecovering(() => sync.hold('recovered'));

const had = (v) => (v.held ? plural(v.held.entries || 0, 'entry', 'entries') : 'its own copy');
const HOLD_TEXT = {
  restore: (v) => `The sheet already has ${had(v)}, and they aren't on this phone yet. Nothing has been sent, so both copies are as they were.`,
  conflict: (v) => `The sheet has changed since this phone last synced: it now has ${had(v)}. Nothing was sent, so both copies are as they were.`,
  behind: () => "The ledger on this phone is older than the one it last synced. Nothing was sent, so both copies are as they were.",
  recovered: () => 'The ledger on this phone was damaged, so it may have less than the sheet does. Nothing has been sent since.',
  'would-erase': (v) => `The sheet has ${had(v)} and this phone has none, so nothing was sent.`,
  'stored-damaged': () => "The sheet's own copy can't be read. Look through its earlier copies, or send what's on this phone.",
  'other-device': () => 'This sheet is now linked to another phone. To use it from this one again, choose Pocket Ledger > Link a phone in the sheet.',
  'not-linked': () => 'The sheet no longer accepts this phone. To link it again, choose Pocket Ledger > Link a phone in the sheet.',
  'bad-data': () => "The sheet's script didn't accept something in this ledger. Your entries are safe on this phone. Check that the script in the sheet is the latest one.",
  'too-large': () => 'This ledger is too large for the sheet. Your entries are safe on this phone.',
  'bad-request': () => "The sheet's script didn't understand the app. Paste the latest script over it, then deploy a new version.",
  'old-app': () => 'The sheet has a newer script than this copy of the app. Close the app and open it again to update it.',
  version: () => 'The sheet has a newer script than this copy of the app. Close the app and open it again to update it.',
};
// What a request that failed means, in words.
export function sheetProblem(err) {
  const code = err && err.code;
  if (code === 'offline') return "You're offline.";
  if (code === 'busy') return 'The sheet was busy.';
  if (code === 'timeout') return 'The sheet took too long to answer.';
  if (code === 'script-error') return "The sheet's script had a problem.";
  if (code === 'copy-gone') return 'That copy is no longer in the sheet.';
  if (code === 'no-key') return 'This browser is blocking storage, so the link to the sheet can\'t be kept.';
  if (code === 'old-script') return 'That sheet runs the earlier setup script. Copy the new script into it and deploy a new version, then connect.';
  if (HOLD_TEXT[code]) return HOLD_TEXT[code]({ held: err.data && err.data.stored });
  return "Couldn't reach your sheet. Check the web app URL, and that Who has access is set to Anyone.";
}

function statusText(v) {
  if (!v) return 'Not set up. Keep a live copy of your entries in your own Google Sheet.';
  const name = `“${v.name}”`;
  if (v.busy) return `Syncing to ${name}...`;
  if (v.hold) return `Not syncing to ${name} until you choose what to do.`;
  if (state.examples) return `Connected to ${name}. Your first entry will sync.`;
  if (!saving.durable) return `Not synced: your latest change isn't saved on this phone yet.`;
  if (v.error && v.pending) return `Saved on this phone, not in ${name} yet. ${sheetProblem(v.error)}${v.retrying ? ' It tries again by itself.' : ' It tries again with your next change.'}`;
  if (v.pending) return `Saved on this phone. Waiting to sync to ${name}.`;
  return v.last ? `Synced to ${name} ${ago(v.last)}.${v.tabsDue ? " Your copy is safe, but the sheet's tabs couldn't be redrawn yet." : ''}` : `Connected to ${name}.`;
}
export function sheetNote() {
  const v = sync.view();
  if (!v || state.examples) return '';
  if (v.hold) return ' Google Sheets: not syncing, see Settings.';
  if (v.pending || !v.last) return ' Google Sheets: not synced yet.';
  return ` Synced to Google Sheets ${ago(v.last)}.`;
}

// Something that needs the owner is said once, wherever they are. What sorts itself out only shows in the status line.
let told = '';
function tell() {
  const v = sync.view();
  const now = !v ? '' : v.hold ? v.hold : v.error && !v.retrying && v.pending && !v.busy ? v.error.code : v.pending ? told : '';
  const fresh = now && now !== told;
  told = now;
  if (!fresh || now === 'offline' || now === 'recovered' || now === 'restore' || (sheetIsOpen() && !els.syncForm.hidden)) return;
  toast(`Not synced to Google Sheets. ${v.hold ? 'It needs you to choose something.' : sheetProblem(v.error)}`, { label: 'Open', run: openSync }, 9000);
}

const RELINK = ['other-device', 'not-linked'];
const BRING = ['restore', 'conflict', 'behind', 'recovered', 'would-erase'];
const KEEP = [...BRING, 'stored-damaged'];
export function renderSheet() {
  els.sSyncWrap.hidden = !available;
  if (!available) return;
  const v = sync.view();
  const status = statusText(v);
  els.sSyncStatus.textContent = status;
  els.sSync.textContent = v ? 'Sync settings' : 'Set up sync';
  els.gSetup.hidden = Boolean(v);
  els.gLinked.hidden = !v;
  if (els.gStatus.textContent !== status) els.gStatus.textContent = status;
  if (!v) return;
  els.gStatus.classList.toggle('is-warn', Boolean(v.hold || (v.error && v.pending)));
  els.gHold.hidden = !v.hold;
  if (v.hold) els.gHoldText.textContent = HOLD_TEXT[v.hold] ? HOLD_TEXT[v.hold](v) : 'Something went wrong with the last sync.';
  const show = (el, list) => { el.hidden = !list.includes(v.hold); };
  show(els.gRelink, RELINK);
  show(els.gLink2, RELINK);
  show(els.gBring, BRING);
  show(els.gKeep, KEEP);
  els.gRetry.hidden = !v.hold || [...KEEP, ...RELINK].includes(v.hold);
  els.gOld.hidden = !v.oldScript;
  els.gEarlier.hidden = v.oldScript;
  if (v.oldScript) els.gCopies.hidden = true;
  els.gNow.disabled = v.busy || state.examples;
  // While something waits for a decision, the choices above are the only ones that matter.
  els.gNow.hidden = Boolean(v.hold);
  els.gRestore.hidden = Boolean(v.hold);
  els.gOpen.hidden = !v.link;
  if (v.link) els.gOpen.href = v.link;
}

// The script is fetched when the sheet opens, because iOS only lets a tap copy text that is already here.
let scriptText = '';
function openSync() {
  hideToast(); // it may be the one that says to come here
  clearErrors(els.syncForm);
  els.gUrl.value = '';
  els.gPin.value = '';
  els.gPin2.value = '';
  els.gCopies.hidden = true;
  els.gEarlier.setAttribute('aria-expanded', 'false');
  disarmKeep();
  const at = new URL('google-sheets-script.txt', location.href).href;
  els.gScriptUrl.textContent = at;
  if (!scriptText) fetch(at).then((r) => (r.ok ? r.text() : '')).then((t) => { if (/function doPost/.test(t)) scriptText = t; }, () => {});
  renderSheet();
  openSheet(els.syncForm, 'Google Sheets', null, 'sheet');
}
function copyScript() {
  if (!scriptText) {
    toast('Open google-sheets-script.txt at this app’s address to get the script.');
    return;
  }
  copyText(`${scriptText.trim()}\n`, 'Setup script copied.', 'Setup script');
}

const pinOf = (input) => input.value.replace(/[\s-]/g, '');
const pinProblem = (input) => (/^\d{6}$/.test(pinOf(input)) ? '' : 'The code has 6 digits.');
function urlProblem() {
  const url = els.gUrl.value.trim();
  if (sheetUrlOk(url)) return '';
  return /\/dev(\?|$)/.test(url)
    ? 'That is the test address. Use the Web app URL that ends in /exec (Deploy > Manage deployments).'
    : 'Paste the Web app URL. It starts with https://script.google.com/ and ends in /exec.';
}
const PIN_PROBLEM = {
  'pair-wrong': "That code isn't the one the sheet shows. Check it and try again.",
  'pair-closed': 'That code has run out. In the sheet, choose Pocket Ledger > Link a phone to get a new one.',
  'not-linked': 'The sheet doesn\'t know this phone yet. In the sheet, choose Pocket Ledger > Link a phone, then type the code here.',
  'other-device': 'The sheet is linked to another phone. In the sheet, choose Pocket Ledger > Link a phone, then type the code here.',
};
async function onConnect(ev) {
  ev.preventDefault();
  if (els.gConnect.disabled || sync.linked) return;
  const url = els.gUrl.value.trim();
  const pin = pinOf(els.gPin);
  if (!validate(els.syncForm, [
    { input: els.gUrl, msg: els.gError, check: urlProblem },
    { input: els.gPin, msg: els.gPinError, check: () => (pinOf(els.gPin) ? pinProblem(els.gPin) : '') },
  ])) return;
  els.gConnect.disabled = true;
  els.gConnect.textContent = 'Connecting...';
  try {
    const { has } = await sync.connect({ url, pin });
    if (has) await bringIn();
    else {
      sync.soon(0);
      closeSheet();
      toast(`Connected to “${sync.view().name}”.${state.examples ? ' Your first entry will sync.' : ''}`);
    }
  } catch (err) {
    if (err.code === 'stale') return;
    if (PIN_PROBLEM[err.code]) fieldError(els.gPin, null, els.gPinError, PIN_PROBLEM[err.code]);
    else fieldError(els.gUrl, null, els.gError, sheetProblem(err));
  } finally {
    els.gConnect.disabled = false;
    els.gConnect.textContent = 'Connect';
    renderSheet();
  }
}

// Brings the sheet's ledger into this one. Only once that is saved on this phone does syncing carry on; until then, and
// if anything about it fails, nothing is sent and both copies stay as they are.
async function bringIn(copy) {
  const say = (text) => {
    if (sheetIsOpen() && !els.syncForm.hidden) els.gMsg.textContent = text;
    else toast(text, sync.view() && sync.view().hold ? { label: 'Open', run: openSync } : undefined, 9000);
  };
  els.gMsg.textContent = '';
  const buttons = [els.gRestore, els.gBring, els.recoverySheet];
  for (const b of buttons) b.disabled = true;
  try {
    const got = await sync.pull(copy);
    if (got.text == null) {
      if (!copy && !state.recovery) sync.broughtIn(got);
      return say('The sheet has nothing to restore yet.');
    }
    const wasHeld = Boolean(sync.view().hold);
    const refused = restoreBackup(got.text, { undo: !wasHeld, done: (ok) => { if (ok && !copy) sync.broughtIn(got); } });
    if (refused) say(`Nothing was restored. ${refused}`);
  } catch (err) {
    if (err.code !== 'stale') say(`Couldn't restore. ${sheetProblem(err)}`);
  } finally {
    for (const b of buttons) b.disabled = false;
    renderSheet();
  }
}
export const sheetRestore = () => bringIn();

async function toggleCopies() {
  const open = els.gCopies.hidden;
  els.gCopies.hidden = !open;
  els.gEarlier.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const line = (text) => els.gCopyList.replaceChildren(h('li', { class: 'field-hint' }, text));
  line('Looking...');
  try {
    const list = (await sync.copies()).filter((c) => !c.current);
    if (!list.length) return line('None yet. One is kept from the next sync on.');
    els.gCopyList.replaceChildren(...list.map((c) => {
      const at = new Date(c.syncedAt);
      return h('li', null, h('button', { type: 'button', data: { copy: c.id } }, h('span', null, `${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`), h('span', null, plural(Number(c.entries) || 0, 'entry', 'entries'))));
    }));
  } catch (err) {
    if (err.code !== 'stale') line(sheetProblem(err));
  }
}

// Replacing what the sheet has takes two taps. What it had is still there, under Earlier copies.
let keepArmed = 0;
function disarmKeep() {
  clearTimeout(keepArmed);
  keepArmed = 0;
  els.gKeep.classList.remove('is-armed');
  els.gKeep.textContent = "Keep only this phone's copy";
}
async function onKeep() {
  if (!keepArmed) {
    els.gKeep.classList.add('is-armed');
    els.gKeep.textContent = "Tap again to replace the sheet's copy";
    keepArmed = setTimeout(disarmKeep, 5000);
    return;
  }
  disarmKeep();
  const old = sync.view().oldScript;
  if (await sync.push({ force: true })) toast(old ? 'Synced.' : 'Synced. What the sheet had before is under Earlier copies.');
}
async function onRelink() {
  if (!validate(els.syncForm, [{ input: els.gPin2, msg: els.gPin2Error, check: () => pinProblem(els.gPin2) }])) return;
  els.gLink2.disabled = true;
  try {
    await sync.relink(pinOf(els.gPin2));
    clearErrors(els.syncForm);
  } catch (err) {
    if (err.code !== 'stale') fieldError(els.gPin2, null, els.gPin2Error, PIN_PROBLEM[err.code] || sheetProblem(err));
  } finally {
    els.gLink2.disabled = false;
  }
}
function onDisconnect() {
  sync.disconnect();
  closeSheet();
  toast('Disconnected. Your Google Sheet keeps its copy.');
}

els.sSync.addEventListener('click', openSync);
els.syncForm.addEventListener('submit', onConnect);
els.gCopy.addEventListener('click', copyScript);
els.gCopy2.addEventListener('click', copyScript);
els.gNow.addEventListener('click', async () => {
  if (await sync.push({ manual: true })) toast('Synced.');
});
els.gRestore.addEventListener('click', () => bringIn());
els.gBring.addEventListener('click', () => bringIn());
els.gKeep.addEventListener('click', onKeep);
els.gRetry.addEventListener('click', () => sync.retry());
els.gLink2.addEventListener('click', onRelink);
els.gEarlier.addEventListener('click', toggleCopies);
els.gCopyList.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-copy]');
  if (b) bringIn(b.dataset.copy);
});
els.gOff.addEventListener('click', onDisconnect);

export function startSync() {
  // Catch up when the app comes back, when the connection returns, and just before the phone pauses it.
  document.addEventListener('visibilitychange', () => sync.wake());
  window.addEventListener('online', () => sync.wake());
  setInterval(() => {
    if (!document.hidden && sync.linked) {
      renderSheet();
      renderFooter();
    }
  }, 30000);
}
