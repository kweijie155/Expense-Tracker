// Small choices remembered on this phone, not part of the ledger.
import { readWaiting } from '../domain/afford.js';
import { SCOPES } from '../domain/insights.js';
import { parseJSON, read, write } from './browser-storage.js';

// Remembered per phone, not part of the ledger: which way the category chart is shown.
const PREFS_KEY = 'pocket-ledger:prefs';
// Small choices kept on this phone only: the By category scope, the recap you put away, names you said aren't
// bills, how you read each kind of bank file (its column headings only, nothing from the rows), and what to ask about
// again ("jacket 120?", in a week).
export const prefs = { catScope: 'everyday', recapSeen: '', notBills: [], imports: {}, waiting: [] };
export function loadPrefs() {
  const p = parseJSON(read(PREFS_KEY)) || {};
  prefs.catScope = SCOPES.includes(p.catScope) ? p.catScope : 'everyday';
  prefs.recapSeen = typeof p.recapSeen === 'string' ? p.recapSeen : '';
  prefs.notBills = Array.isArray(p.notBills) ? p.notBills.filter((x) => typeof x === 'string').slice(-100) : [];
  prefs.waiting = readWaiting(p.waiting);
  prefs.imports = p.imports && typeof p.imports === 'object' && !Array.isArray(p.imports) ? Object.fromEntries(Object.entries(p.imports).filter(([, v]) => v && typeof v === 'object').slice(-8)) : {};
}
export const savePrefs = () => write(PREFS_KEY, JSON.stringify(prefs));
