// Small choices remembered on this phone, not part of the ledger.
import { SCOPES } from '../domain/insights.js';
import { parseJSON, read, write } from './browser-storage.js';

// Remembered per phone, not part of the ledger: which way the category chart is shown.
const PREFS_KEY = 'pocket-ledger:prefs';
// Small choices kept on this phone only: the By category scope, the recap you put away, and names you said aren't bills.
export const prefs = { catScope: 'everyday', recapSeen: '', notBills: [] };
export function loadPrefs() {
  const p = parseJSON(read(PREFS_KEY)) || {};
  prefs.catScope = SCOPES.includes(p.catScope) ? p.catScope : 'everyday';
  prefs.recapSeen = typeof p.recapSeen === 'string' ? p.recapSeen : '';
  prefs.notBills = Array.isArray(p.notBills) ? p.notBills.filter((x) => typeof x === 'string').slice(-100) : [];
}
export const savePrefs = () => write(PREFS_KEY, JSON.stringify(prefs));
