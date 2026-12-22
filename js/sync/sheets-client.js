// Talking to the owner's own Google Apps Script. The phone's key only ever travels in the body of a request to that
// address: never in a link, a backup, an export or an error.
import { read, write } from '../storage/browser-storage.js';

// A deployed Apps Script web app: https://script.google.com/macros/s/<id>/exec
// (work accounts: https://script.google.com/a/macros/<domain>/s/<id>/exec).
const SHEET_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
export const sheetUrlOk = (url) => SHEET_URL.test(String(url || '').trim());

const DEVICE_KEY = 'pocket-ledger:device';
const KEY = /^[A-Za-z0-9_-]{24,200}$/;

// This phone's key. The sheet links it once, and it is kept across disconnects, so reconnecting to the same sheet just
// works. Null when it can't be kept: a key that is lost on closing would only lock the owner out.
export function deviceCode() {
  let code = read(DEVICE_KEY);
  if (typeof code === 'string' && KEY.test(code)) return code;
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return write(DEVICE_KEY, code) ? code : null;
}

// One request. Gives the script's answer, or throws { code, data }: the script's own reason, or offline, timeout or
// unreachable when no usable answer came back (the request may have arrived all the same).
export async function callSheet(url, body, signal) {
  const fail = (code, data) => Object.assign(new Error(code), { code, data: data || null });
  const ctrl = new AbortController();
  let late = false;
  // The script itself waits up to 25 seconds for its turn.
  const timer = setTimeout(() => { late = true; ctrl.abort(); }, 45000);
  const stop = () => ctrl.abort();
  if (signal) signal.addEventListener('abort', stop);
  let data = null;
  try {
    // A plain-text body keeps this a simple request, which Apps Script answers without a CORS preflight.
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    data = await res.json();
  } catch (err) {
    throw fail(late ? 'timeout' : navigator.onLine === false ? 'offline' : 'unreachable');
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', stop);
  }
  if (!data || data.ok !== true) throw fail((data && typeof data.error === 'string' && data.error) || 'unreachable', data);
  return data;
}
