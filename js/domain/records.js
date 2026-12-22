// Checking entries, bills and settings that come from storage or a file.
import { CAT_LABEL, LIMIT_CATS } from './categories.js';
import { isValidISO } from './dates.js';
import { uid } from './ids.js';
import { normalize } from './text.js';

export function sanitize(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    if (!e || typeof e !== 'object' || !isValidISO(e.date) || !Number.isSafeInteger(e.cents) || e.cents <= 0) continue;
    const cat = CAT_LABEL[e.cat] ? e.cat : 'other';
    const note = typeof e.note === 'string' && e.note.trim() ? e.note.trim().slice(0, 80) : CAT_LABEL[cat];
    const item = { id: typeof e.id === 'string' && e.id ? e.id : uid(), date: e.date, cents: e.cents, note, cat, created: Number(e.created) || 0 };
    if (typeof e.billId === 'string' && e.billId) item.billId = e.billId;
    if (e.catSource === 'user') item.catSource = 'user';
    out.push(item);
  }
  return out;
}

export function sanitizeBills(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const b of list) {
    if (!b || typeof b !== 'object' || typeof b.name !== 'string' || !b.name.trim()) continue;
    if (!Number.isSafeInteger(b.cents) || b.cents <= 0 || !Number.isInteger(b.day) || b.day < 1 || b.day > 31) continue;
    const yearly = b.freq === 'yearly' && Number.isInteger(b.month) && b.month >= 1 && b.month <= 12;
    out.push({ id: typeof b.id === 'string' && b.id ? b.id : uid(), name: b.name.trim().slice(0, 60), cents: b.cents, day: b.day, freq: yearly ? 'yearly' : 'monthly', month: yearly ? b.month : null, created: Number(b.created) || 0 });
  }
  return out;
}

export function sanitizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const posInt = (v) => (Number.isSafeInteger(v) && v > 0 ? v : null);
  const joint = posInt(s.joint);
  const since = joint && typeof s.jointSince === 'string' && /^\d{4}-\d{2}$/.test(s.jointSince) ? s.jointSince : null;
  return { budget: posInt(s.budget), income: posInt(s.income), joint, jointSince: since, limits: sanitizeLimits(s.limits) };
}

function sanitizeLimits(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of LIMIT_CATS) if (Number.isSafeInteger(raw[id]) && raw[id] > 0) out[id] = raw[id];
  return out;
}
export const hasLimits = (l) => Boolean(l) && Object.keys(l).length > 0;

// Same day, amount and description is the same expense, whichever category each copy has.
export const dupKey = (e) => `${e.date}|${e.cents}|${normalize(e.note)}`;
