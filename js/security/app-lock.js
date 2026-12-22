// The lock screen: PIN pad, Face ID, and locking when the app is left.
import { plural } from '../domain/text.js';
import { forget, parseJSON, read, write } from '../storage/browser-storage.js';
import { b64u, bioName, BioName, clientOk, fromB64u } from './passkey.js';
import { canHash, fromB64, LOCK_ITER, pinHash, toB64 } from './pin.js';
import { $, els, mqReduce } from '../ui/dom.js';
import { toast } from '../ui/toast.js';
import { sofarCue } from '../charts/so-far.js';

// A privacy lock for this phone: a 4-digit PIN in front of the ledger. Only a salted PBKDF2 hash is kept,
// under its own key, so it is never in backups, never synced to Google Sheets, and survives Delete all data.
// The ledger itself is not encrypted, so the PIN keeps out a curious glance, not a determined expert.
const LOCK_KEY = 'pocket-ledger:lock';

const LOCK_RESET_SECS = 60;
const lockEls = {};
['lock', 'lockInner', 'lockCancel', 'lockTitle', 'lockMsg', 'lockEntry', 'lockDots', 'lockPad', 'lockForgotBtn', 'lockDel', 'lockForgot', 'lockMeterWrap', 'lockMeter', 'lockReset', 'lockBack',
  'sLockWrap', 'sLockState', 'sLockSet', 'sLockChange', 'sLockOff', 'sLockAfterWrap', 'sLockHint', 'lockHero', 'lockBio', 'sLockBioWrap', 'sLockBio', 'sLockBioOff', 'sLockBioHint'].forEach((id) => { lockEls[id] = $(id); });

const lk = { rec: null, mode: null, step: 0, digits: '', first: '', busy: false, done: null, back: null, coolTimer: 0, resetTimer: 0, hiddenAt: 0, hold: 0, bioBusy: false, bioHid: false, bioStop: null };

function lockLoad() {
  const r = parseJSON(read(LOCK_KEY));
  lk.rec = r && typeof r.hash === 'string' && typeof r.salt === 'string'
    ? { v: 1, salt: r.salt, hash: r.hash, iter: Number(r.iter) || LOCK_ITER, after: [0, 60, 300].includes(r.after) ? r.after : 0, fails: Number(r.fails) || 0, until: Number(r.until) || 0, bio: r.bio && typeof r.bio.id === 'string' ? { id: r.bio.id } : undefined }
    : null;
}
const lockStore = () => (lk.rec ? write(LOCK_KEY, JSON.stringify(lk.rec)) : (forget([LOCK_KEY]), true));

async function pinMatches(pin) {
  try {
    return (await pinHash(pin, fromB64(lk.rec.salt), lk.rec.iter)) === lk.rec.hash;
  } catch (err) {
    return false;
  }
}

function lockMsg(text, error = false) {
  lockEls.lockMsg.textContent = text;
  lockEls.lockMsg.classList.toggle('is-error', error);
}
function paintDots() {
  lockEls.lockDots.querySelectorAll('.lock-seg').forEach((d, i) => d.classList.toggle('is-on', i < lk.digits.length));
  lockEls.lockDots.setAttribute('aria-label', `${lk.digits.length} of 4 digits entered`);
}
const coolLeft = () => (lk.rec && lk.rec.until > Date.now() ? Math.ceil((lk.rec.until - Date.now()) / 1000) : 0);
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function setPadDisabled(off) {
  for (const b of lockEls.lockPad.querySelectorAll('[data-digit], #lockDel')) b.disabled = off;
}
function paintCooldown() {
  clearInterval(lk.coolTimer);
  const left = coolLeft();
  if (!left || (lk.mode !== 'unlock' && lk.mode !== 'verify')) {
    setPadDisabled(false);
    return false;
  }
  setPadDisabled(true);
  const tick = () => {
    const s = coolLeft();
    if (!s) {
      clearInterval(lk.coolTimer);
      setPadDisabled(false);
      lockMsg(lk.mode === 'unlock' ? 'Try again.' : 'Enter your current PIN.');
      return;
    }
    lockMsg(`Too many wrong tries. Try again in ${mmss(s)}.`, true);
  };
  tick();
  lk.coolTimer = setInterval(tick, 1000);
  return true;
}

const TITLES = {
  unlock: ['Enter your PIN', ''],
  verify: ['Enter your current PIN', ''],
  set: ['Choose a 4-digit PIN', "You'll enter it when you open Pocket Ledger."],
  confirm: ['Enter it again', 'Just to make sure.'],
};
function setStep(key, msg) {
  const [title, sub] = TITLES[key];
  lockEls.lockTitle.textContent = title;
  lockMsg(msg != null ? msg : sub, false);
  lk.digits = '';
  paintDots();
}

let bioAvail = false;
const bioOn = () => Boolean(lk.rec && lk.rec.bio && lk.rec.bio.id);

async function bioProbe() {
  try {
    bioAvail = Boolean(window.isSecureContext && window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
  } catch (err) {
    bioAvail = false;
  }
  renderLockSettings();
}
function paintBio() {
  const on = bioOn() && lk.mode === 'unlock' && lockEls.lockForgot.hidden;
  lockEls.lockBio.hidden = !on;
  lockEls.lockBio.setAttribute('aria-label', `Unlock with ${bioName}`);
  lockEls.lockHero.classList.toggle('has-bio', on);
  lockEls.lockHero.classList.toggle('is-asking', on && lk.bioBusy);
}

async function bioRegister() {
  if (!lk.rec || !bioAvail || lk.bioBusy) return;
  lk.bioBusy = true;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        rp: { name: 'Pocket Ledger', id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Pocket Ledger', displayName: 'Pocket Ledger app lock' },
        challenge,
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        attestation: 'none',
        timeout: 60000,
      },
    });
    if (!cred || !clientOk(cred.response, 'webauthn.create', challenge)) throw new Error('unexpected answer');
    lk.rec.bio = { id: b64u(cred.rawId) };
    const ok = lockStore();
    renderLockSettings();
    toast(ok ? `${BioName} is on. The PIN still works too.` : 'This browser is blocking storage, so this is forgotten when the app closes.');
  } catch (err) {
    toast(err && err.name === 'NotAllowedError' ? `${BioName} wasn't turned on.` : `${BioName} couldn't be set up in this browser.`);
  } finally {
    lk.bioBusy = false;
  }
}
function bioOff() {
  if (!lk.rec) return;
  delete lk.rec.bio;
  lockStore();
  renderLockSettings();
  toast(`${BioName} is off. The PIN unlocks the app.${/ID/.test(bioName) ? ' You can delete the Pocket Ledger passkey in the Passwords app.' : ''}`, null, 6000);
}
// auto: tried by itself when the lock comes up; a refusal then stays quiet (Safari may want a tap first).
async function bioUnlock(auto = false) {
  if (!bioOn() || lk.mode !== 'unlock' || lk.bioBusy) return;
  lk.bioBusy = true;
  paintBio();
  lk.bioStop = window.AbortController ? new AbortController() : null;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  try {
    const a = await navigator.credentials.get({
      signal: lk.bioStop ? lk.bioStop.signal : undefined,
      publicKey: { challenge, rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: fromB64u(lk.rec.bio.id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 },
    });
    const flags = a ? new Uint8Array(a.response.authenticatorData)[32] : 0;
    if (!a || b64u(a.rawId) !== lk.rec.bio.id || !clientOk(a.response, 'webauthn.get', challenge) || !(flags & 0x04)) throw new Error('unexpected answer');
    if (lk.mode !== 'unlock') return;
    lk.rec.fails = 0;
    lk.rec.until = 0;
    lockStore();
    lockEls.lockDots.classList.add('is-ok');
    setTimeout(() => hideLock(), 160);
  } catch (err) {
    if (lk.mode === 'unlock' && !(auto && err && err.name === 'NotAllowedError')) lockMsg(`${BioName} didn't unlock it. Tap the ring to try again, or enter your PIN.`);
  } finally {
    lk.bioBusy = false;
    paintBio();
    lk.bioStop = null;
  }
}

// mode: 'unlock' (app start or return), 'verify' (before change or turn off), 'set' (new PIN).
function showLock(mode, done) {
  clearInterval(lk.resetTimer);
  lk.mode = mode;
  lk.done = done || null;
  lk.step = 0;
  lk.first = '';
  lk.busy = false;
  lockEls.lockDots.className = 'lock-dots';
  lockEls.lockForgot.hidden = true;
  lockEls.lockEntry.hidden = false;
  lockEls.lockEntry.style.display = 'contents';
  lockEls.lockCancel.hidden = mode === 'unlock';
  lockEls.lockForgotBtn.classList.toggle('is-blank', mode === 'set');
  lockEls.lockForgotBtn.tabIndex = mode === 'set' ? -1 : 0;
  setStep(mode === 'set' ? 'set' : mode);
  paintCooldown();
  if (lockEls.lock.hidden) {
    lk.back = document.activeElement;
    lockEls.lock.classList.remove('is-leaving');
    lockEls.lock.hidden = false;
    for (const el of [document.querySelector('.shell'), els.sheet, els.toast, els.tabbar]) el.inert = true;
  }
  if (mode === 'unlock') document.documentElement.classList.add('is-locked');
  paintBio();
  requestAnimationFrame(() => lockEls.lockInner.focus({ preventScroll: true }));
  if (mode === 'unlock' && bioOn() && document.visibilityState === 'visible') setTimeout(() => bioUnlock(true), 300);
}
function hideLock(animate = true) {
  clearInterval(lk.coolTimer);
  clearInterval(lk.resetTimer);
  if (lk.bioStop) lk.bioStop.abort(); // the PIN got there first
  const mode = lk.mode;
  lk.mode = null;
  lk.digits = '';
  document.documentElement.classList.remove('is-locked');
  for (const el of [document.querySelector('.shell'), els.sheet, els.toast, els.tabbar]) el.inert = false;
  const finish = () => {
    lockEls.lock.hidden = true;
    lockEls.lock.classList.remove('is-leaving');
  };
  if (animate && !mqReduce.matches) {
    lockEls.lock.classList.add('is-leaving');
    setTimeout(finish, 230);
  } else finish();
  if (mode === 'unlock') sofarCue();
  const back = lk.back;
  lk.back = null;
  if (back && document.contains(back) && !back.closest('.lock')) back.focus({ preventScroll: true });
}
function lockNow() {
  if (!lk.rec || lk.mode === 'unlock') return;
  showLock('unlock');
}

function wrongPin() {
  lk.rec.fails += 1;
  if (lk.rec.fails >= 5) lk.rec.until = Date.now() + Math.min(300, 30 * 2 ** (lk.rec.fails - 5)) * 1000;
  lockStore();
  if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
  const dots = lockEls.lockDots;
  dots.classList.remove('is-shake');
  void dots.offsetWidth;
  dots.classList.add('is-shake', 'is-error');
  const left = Math.max(0, 5 - lk.rec.fails);
  lockMsg(left && left <= 2 ? `Wrong PIN. ${plural(left, 'try', 'tries')} left before a short wait.` : 'Wrong PIN. Try again.', true);
  setTimeout(() => {
    dots.classList.remove('is-shake', 'is-error');
    lk.digits = '';
    paintDots();
    lk.busy = false;
    paintCooldown();
  }, 480);
}
async function submitPin() {
  const pin = lk.digits;
  if (lk.mode === 'unlock' || lk.mode === 'verify') {
    lk.busy = true;
    if (!(await pinMatches(pin))) {
      wrongPin();
      return;
    }
    lk.rec.fails = 0;
    lk.rec.until = 0;
    lockStore();
    lockEls.lockDots.classList.add('is-ok');
    if (lk.mode === 'unlock') {
      setTimeout(() => hideLock(), 160);
      return;
    }
    const next = lk.done;
    setTimeout(() => {
      lockEls.lockDots.classList.remove('is-ok');
      lk.busy = false;
      if (next) next();
    }, 200);
    return;
  }
  // Choosing a new PIN: enter it, then once more to confirm.
  if (lk.step === 0) {
    lk.first = pin;
    lk.step = 1;
    setTimeout(() => setStep('confirm'), 140);
    return;
  }
  if (pin !== lk.first) {
    if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
    lk.busy = true;
    const dots = lockEls.lockDots;
    dots.classList.add('is-shake', 'is-error');
    setTimeout(() => {
      dots.classList.remove('is-shake', 'is-error');
      lk.busy = false;
      lk.step = 0;
      lk.first = '';
      setStep('set');
      lockMsg("Those didn't match. Choose a PIN again.", true);
    }, 480);
    return;
  }
  lk.busy = true;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  let hash = '';
  try {
    hash = await pinHash(pin, salt, LOCK_ITER);
  } catch (err) {
    lk.busy = false;
    setStep('set', "Couldn't save the PIN on this browser.");
    return;
  }
  const had = Boolean(lk.rec);
  lk.rec = { v: 1, salt: toB64(salt), hash, iter: LOCK_ITER, after: lk.rec ? lk.rec.after : 0, fails: 0, until: 0, bio: lk.rec ? lk.rec.bio : undefined };
  const ok = lockStore();
  lockEls.lockDots.classList.add('is-ok');
  setTimeout(() => {
    hideLock();
    renderLockSettings();
    if (!ok) toast('This browser is blocking storage, so the PIN will be forgotten when the app closes.');
    else toast(had ? 'PIN changed.' : 'App lock is on. Pocket Ledger will ask for your PIN when you open it.');
  }, 200);
}
function padDigit(d) {
  if (!lk.mode || lk.busy || coolLeft() || lk.digits.length >= 4 || !lockEls.lockForgot.hidden) return;
  lk.digits += d;
  paintDots();
  if (lk.digits.length === 4) {
    lk.busy = true;
    setTimeout(() => {
      lk.busy = false;
      submitPin();
    }, 120);
  }
}
function padDelete() {
  if (!lk.mode || lk.busy || !lk.digits) return;
  lk.digits = lk.digits.slice(0, -1);
  paintDots();
}
function cancelLock() {
  if (!lk.mode || lk.mode === 'unlock') return;
  hideLock();
}

// Forgot the PIN: wait out a minute with the screen open, then only the PIN is removed. No data is touched.
function showForgot() {
  if (lk.mode === 'set') return;
  if (lk.mode === 'verify') {
    hideLock();
    toast('Forgot your PIN? Close and reopen the app, then tap Forgot? on the lock screen.');
    return;
  }
  lockEls.lockEntry.hidden = true;
  lockEls.lockEntry.style.display = 'none';
  lockEls.lockForgot.hidden = false;
  paintBio();
  lockEls.lockMeterWrap.hidden = true;
  lockEls.lockReset.hidden = false;
  lockEls.lockTitle.textContent = 'Forgot your PIN?';
  lockMsg('');
  lockEls.lockReset.focus({ preventScroll: true });
}
function backToPad() {
  clearInterval(lk.resetTimer);
  showLock('unlock');
}
function startReset() {
  const end = Date.now() + LOCK_RESET_SECS * 1000;
  lockEls.lockReset.hidden = true;
  lockEls.lockMeterWrap.hidden = false;
  lockEls.lockMeter.style.setProperty('--w', '0%');
  const tick = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    lockEls.lockMeter.style.setProperty('--w', `${(((LOCK_RESET_SECS - left) / LOCK_RESET_SECS) * 100).toFixed(1)}%`);
    lockMsg(left ? `Removing your PIN in ${mmss(left)}. Keep this screen open.` : '');
    if (left) return;
    clearInterval(lk.resetTimer);
    lk.rec = null;
    lockStore();
    hideLock();
    renderLockSettings();
    toast('PIN removed. All your data is here. You can set a new PIN in Settings.', null, 8000);
  };
  tick();
  lk.resetTimer = setInterval(tick, 1000);
}

function renderLockSettings() {
  const on = Boolean(lk.rec);
  const st = lockEls.sLockState;
  st.className = `status ${on ? 'lv-good' : 'lv-none'}`;
  st.lastElementChild.textContent = on ? 'On' : 'Off';
  lockEls.sLockSet.hidden = on;
  lockEls.sLockSet.disabled = !canHash;
  lockEls.sLockChange.hidden = !on;
  lockEls.sLockOff.hidden = !on;
  lockEls.sLockAfterWrap.hidden = !on;
  for (const r of document.querySelectorAll('input[name="sLockAfter"]')) r.checked = on && Number(r.value) === lk.rec.after;
  lockEls.sLockBioWrap.hidden = !(on && bioAvail);
  lockEls.sLockBio.hidden = bioOn();
  lockEls.sLockBioOff.hidden = !bioOn();
  lockEls.sLockBio.textContent = `Use ${bioName} too`;
  lockEls.sLockBioOff.textContent = `Stop using ${bioName}`;
  lockEls.sLockBioHint.hidden = lockEls.sLockBioWrap.hidden;
  lockEls.sLockBioHint.textContent = `${BioName} uses a passkey ${/ID/.test(bioName) ? 'kept in your Passwords app' : 'kept by this device'}, named Pocket Ledger. Backups don't include it. ${/ID/.test(bioName) ? `The phone may accept its own passcode instead, and your` : 'Your'} PIN here always works.`;
  if (!canHash) lockEls.sLockHint.textContent = 'App lock needs the app opened from its https address, such as the GitHub Pages link.';
}

lockEls.lockPad.addEventListener('click', (ev) => {
  const key = ev.target.closest('.lock-key');
  if (!key) return;
  if (key.dataset.digit) padDigit(key.dataset.digit);
  else if (key === lockEls.lockDel) padDelete();
  else if (key === lockEls.lockForgotBtn) showForgot();
});
lockEls.lockCancel.addEventListener('click', cancelLock);
lockEls.lockBio.addEventListener('click', () => bioUnlock(false));
lockEls.sLockBio.addEventListener('click', bioRegister);
lockEls.sLockBioOff.addEventListener('click', bioOff);
lockEls.lockReset.addEventListener('click', startReset);
lockEls.lockBack.addEventListener('click', backToPad);

lockEls.sLockSet.addEventListener('click', () => showLock('set'));
lockEls.sLockChange.addEventListener('click', () => showLock('verify', () => showLock('set')));
lockEls.sLockOff.addEventListener('click', () => showLock('verify', () => {
  lk.rec = null;
  lockStore();
  hideLock();
  renderLockSettings();
  toast('App lock is off.');
}));
for (const r of document.querySelectorAll('input[name="sLockAfter"]')) {
  r.addEventListener('change', () => {
    if (!lk.rec || !r.checked) return;
    lk.rec.after = Number(r.value);
    lockStore();
  });
}

// Lock again when the app comes back from the background. Picking a file, sharing a backup or opening
// the sheet leaves the app briefly on purpose, so those don't count.
const holdLock = () => { lk.hold = Date.now() + 120000; };
els.sImport.addEventListener('click', holdLock);
els.gOpen.addEventListener('click', holdLock);
for (const b of [els.sBackup, els.sExport, els.exportBtn]) b.addEventListener('click', holdLock);

export function startLock() {
  // A typed PIN works too, on a computer or with a hardware keyboard.
  document.addEventListener('keydown', (ev) => {
    if (!lk.mode || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^[0-9]$/.test(ev.key)) {
      ev.preventDefault();
      const key = lockEls.lockPad.querySelector(`[data-digit="${ev.key}"]`);
      key.classList.add('is-press');
      setTimeout(() => key.classList.remove('is-press'), 110);
      padDigit(ev.key);
    } else if (ev.key === 'Backspace') {
      ev.preventDefault();
      padDelete();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      if (!lockEls.lockForgot.hidden) backToPad();
      else cancelLock();
    }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (!lk.rec) return;
    const held = lk.hold > Date.now();
    if (document.hidden) {
      lk.hiddenAt = Date.now();
      lk.bioHid = lk.bioBusy;
      // A PIN reset only counts while the screen stays open.
      if (lk.mode === 'unlock' && !lockEls.lockForgot.hidden) backToPad();
      // Right away: cover the screen before the phone takes its app-switcher snapshot.
      if (!held && !lk.bioBusy && lk.rec.after === 0) lockNow();
      return;
    }
    // The Face ID prompt can hide the page for a moment, and the page may only hear it is back after the answer.
    // That isn't leaving the app: don't lock again, and don't ask again after a cancel.
    const byPrompt = lk.bioHid && Date.now() - lk.hiddenAt < 60000;
    lk.bioHid = false;
    if (byPrompt) return;
    lk.hold = 0;
    // Locked while away: ask for Face ID now that the app is on screen (a new lock asks by itself).
    if (lk.mode === 'unlock') {
      if (bioOn()) setTimeout(() => bioUnlock(true), 300);
    } else if (!held && lk.hiddenAt && Date.now() - lk.hiddenAt >= lk.rec.after * 1000) lockNow();
  });
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted && lk.rec) lockNow();
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key !== LOCK_KEY && ev.key !== null) return;
    lockLoad();
    renderLockSettings();
  });

  lockLoad();
  renderLockSettings();
  bioProbe();
  if (lk.rec) showLock('unlock');
  else document.documentElement.classList.remove('is-locked');
}
