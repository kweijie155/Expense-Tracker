// Checking entries, bills and settings that come from storage or a file.
import { CAT_LABEL, LIMIT_CATS } from './categories.js';
import { isValidISO } from './dates.js';
import { uid } from './ids.js';
import { normalize } from './text.js';

const PERIOD = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

// One entry in the shape the app keeps, or null when its date or amount can't be read.
function readEntry(e, newId) {
  if (!e || typeof e !== 'object' || !isValidISO(e.date) || !Number.isSafeInteger(e.cents) || e.cents <= 0) return null;
  const cat = CAT_LABEL[e.cat] ? e.cat : 'other';
  const note = typeof e.note === 'string' && e.note.trim() ? e.note.trim().slice(0, 80) : CAT_LABEL[cat];
  const item = { id: typeof e.id === 'string' && e.id ? e.id : newId(), date: e.date, cents: e.cents, note, cat, created: Number(e.created) || 0 };
  if (typeof e.billId === 'string' && e.billId) {
    item.billId = e.billId;
    if (typeof e.billFor === 'string' && PERIOD.test(e.billFor)) item.billFor = e.billFor;
    if (e.settles === true) item.settles = true;
  } else if (e.billFor === 'none') item.billFor = 'none'; // kept apart from a bill of the same name on purpose
  if (e.catSource === 'user') item.catSource = 'user';
  if (Number.isSafeInteger(e.back) && e.back > 0) item.back = e.back; // came back since: it cost this much more
  return item;
}
function readBill(b, newId) {
  if (!b || typeof b !== 'object' || typeof b.name !== 'string' || !b.name.trim()) return null;
  if (!Number.isSafeInteger(b.cents) || b.cents <= 0 || !Number.isInteger(b.day) || b.day < 1 || b.day > 31) return null;
  const yearly = b.freq === 'yearly' && Number.isInteger(b.month) && b.month >= 1 && b.month <= 12;
  return { id: typeof b.id === 'string' && b.id ? b.id : newId(), name: b.name.trim().slice(0, 60), cents: b.cents, day: b.day, freq: yearly ? 'yearly' : 'monthly', month: yearly ? b.month : null, created: Number(b.created) || 0 };
}
// Reads a list and accounts for every row: `bad` rows can't be read, `twins` are the same record twice, and
// `renamed` ones shared an id with a different record, so they got their own.
function readList(list, readOne, newId) {
  const out = { items: [], bad: 0, twins: 0, renamed: 0 };
  const byId = new Map();
  for (const raw of list) {
    const item = readOne(raw, newId);
    if (!item) {
      out.bad += 1;
      continue;
    }
    const twin = byId.get(item.id);
    if (twin) {
      if (JSON.stringify({ ...twin }) === JSON.stringify(item)) {
        out.twins += 1;
        continue;
      }
      item.id = newId();
      out.renamed += 1;
    }
    byId.set(item.id, item);
    out.items.push(item);
  }
  return out;
}
export const checkEntries = (list, newId = uid) => readList(Array.isArray(list) ? list : [], readEntry, newId);
export const checkBills = (list, newId = uid) => readList(Array.isArray(list) ? list : [], readBill, newId);
export const sanitize = (list) => checkEntries(list).items;
export const sanitizeBills = (list) => checkBills(list).items;

// A payment only belongs to a bill that exists, and only while it is under Bills. Returns how many let go.
export function dropBadLinks(entries, bills) {
  const ids = new Set(bills.map((b) => b.id));
  let n = 0;
  for (const e of entries) {
    if (!e.billId || (ids.has(e.billId) && e.cat === 'bills')) continue;
    unlinkBill(e);
    n += 1;
  }
  return n;
}
export function unlinkBill(e) {
  delete e.billId;
  delete e.billFor;
  delete e.settles;
}

// How many settings are there but can't be read.
export function badSettings(raw) {
  if (raw == null) return 0;
  if (typeof raw !== 'object' || Array.isArray(raw)) return 1;
  const clean = sanitizeSettings(raw);
  return ['budget', 'income', 'joint'].filter((k) => raw[k] != null && clean[k] == null).length + (raw.limits != null && (typeof raw.limits !== 'object' || Array.isArray(raw.limits)) ? 1 : 0);
}

export function sanitizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const posInt = (v) => (Number.isSafeInteger(v) && v > 0 ? v : null);
  const joint = posInt(s.joint);
  const since = joint && typeof s.jointSince === 'string' && /^\d{4}-\d{2}$/.test(s.jointSince) ? s.jointSince : null;
  return { budget: posInt(s.budget), income: posInt(s.income), joint, jointSince: since, limits: sanitizeLimits(s.limits) };
}

// Amounts set in one currency mean nothing in another, so they go rather than get relabelled.
export const noMoneySettings = () => ({ budget: null, income: null, joint: null, jointSince: null, limits: {} });
export const moneySettingsSet = (s) => [...['budget', 'income', 'joint'].filter((k) => s[k] != null), ...(hasLimits(s.limits) ? ['limits'] : [])];

function sanitizeLimits(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of LIMIT_CATS) if (Number.isSafeInteger(raw[id]) && raw[id] > 0) out[id] = raw[id];
  return out;
}
export const hasLimits = (l) => Boolean(l) && Object.keys(l).length > 0;

// Same day, amount and description is the same expense, whichever category each copy has.
export const dupKey = (e) => `${e.date}|${e.cents}|${normalize(e.note)}`;
