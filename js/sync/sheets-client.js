// Talking to the owner's own Google Apps Script.
import { read, write } from '../storage/browser-storage.js';

// A deployed Apps Script web app: https://script.google.com/macros/s/<id>/exec
// (work accounts: https://script.google.com/a/macros/<domain>/s/<id>/exec).
const SHEET_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
export const sheetUrlOk = (url) => SHEET_URL.test(String(url || '').trim());

const DEVICE_KEY = 'pocket-ledger:device';

// This phone's code. The sheet accepts the first phone that connects; the code is kept across
// disconnects, so reconnecting to the same sheet just works.
export function deviceCode() {
  let code = read(DEVICE_KEY);
  if (typeof code !== 'string' || code.length < 20) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    write(DEVICE_KEY, code);
  }
  return code;
}
export async function callSheet(cfg, action, extra) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : 0;
  let res;
  try {
    // A plain-text body keeps this a simple request, which Apps Script answers without a CORS preflight.
    res = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ action, code: cfg.code, ...(extra || {}) }), signal: ctrl ? ctrl.signal : undefined });
  } catch (err) {
    throw Object.assign(new Error('unreachable'), { code: navigator.onLine === false ? 'offline' : 'unreachable' });
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    data = null;
  }
  if (!data || data.ok !== true) throw Object.assign(new Error('sheet'), { code: (data && typeof data.error === 'string' && data.error) || 'unreachable', data });
  return data;
}
