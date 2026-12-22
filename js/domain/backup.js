// Backup files: making one, reading one, and working out what a restore would change.
import { isoDate } from './dates.js';
import { CURRENCIES } from './money.js';
import { hasLimits, sanitize, sanitizeBills, sanitizeSettings } from './records.js';
import { normalize } from './text.js';

// Everything the app saves, in one file that restores anywhere.
export function makeBackup({ expenses, bills, settings, currency, today }) {
  return {
    app: 'pocket-ledger',
    kind: 'backup',
    version: 1,
    exported: isoDate(today),
    currency: CURRENCIES[currency] ? currency : 'SGD',
    settings: sanitizeSettings(settings),
    bills: sanitizeBills(bills),
    expenses: sanitize(expenses),
  };
}

export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch (err) {
    return { error: "That backup can't be read. It may be cut short, so save or copy it again." };
  }
  if (!raw || typeof raw !== 'object' || raw.app !== 'pocket-ledger' || raw.kind !== 'backup' || !(raw.version >= 1)) return { error: "That isn't a Pocket Ledger backup." };
  if (raw.version > 1) return { error: 'That backup is from a newer Pocket Ledger. Update this copy first.' };
  const expenses = sanitize(raw.expenses);
  return {
    backup: {
      exported: typeof raw.exported === 'string' ? raw.exported.slice(0, 32) : null,
      currency: CURRENCIES[raw.currency] ? raw.currency : null,
      settings: sanitizeSettings(raw.settings),
      bills: sanitizeBills(raw.bills),
      expenses,
      unreadable: (Array.isArray(raw.expenses) ? raw.expenses.length : 0) - expenses.length,
    },
  };
}

// A fresh app takes everything in the backup. Next to entries you already have, a restore only adds:
// entries and bills that aren't here yet (matched by id), and settings that are still empty.
// The currency you use stays.
export function planRestore(cur, backup) {
  const fresh = Boolean(cur.examples) || (!cur.expenses.length && !cur.bills.length);
  const base = fresh ? { expenses: [], bills: [] } : cur;
  const entryIds = new Set(base.expenses.map((e) => e.id));
  const billIds = new Set(base.bills.map((b) => b.id));
  const remap = new Map();
  const bills = [];
  for (const b of backup.bills) {
    if (billIds.has(b.id)) continue;
    // A bill added again by hand is the same bill: keep that one and point the backup's payments at it.
    const twin = base.bills.find((x) => x.freq === b.freq && normalize(x.name) === normalize(b.name));
    if (twin) {
      remap.set(b.id, twin.id);
      continue;
    }
    billIds.add(b.id);
    bills.push(b);
  }
  const expenses = [];
  let already = 0;
  for (const e of backup.expenses) {
    if (entryIds.has(e.id)) {
      already += 1;
      continue;
    }
    entryIds.add(e.id);
    expenses.push(remap.has(e.billId) ? { ...e, billId: remap.get(e.billId) } : e);
  }
  const pick = (mine, theirs) => (fresh ? (theirs != null ? theirs : mine) : mine != null ? mine : theirs);
  const someLimits = (l) => (hasLimits(l) ? l : null);
  const settings = {
    budget: pick(cur.settings.budget, backup.settings.budget),
    income: pick(cur.settings.income, backup.settings.income),
    joint: pick(cur.settings.joint, backup.settings.joint),
    jointSince: pick(cur.settings.jointSince, backup.settings.jointSince),
    limits: pick(someLimits(cur.settings.limits), someLimits(backup.settings.limits)) || {},
  };
  return {
    fresh,
    expenses: [...base.expenses, ...expenses],
    bills: [...base.bills, ...bills],
    settings,
    currency: fresh && backup.currency ? backup.currency : cur.currency,
    added: { entries: expenses.length, bills: bills.length },
    filled: ['budget', 'income'].filter((k) => settings[k] !== cur.settings[k]),
    jointFilled: settings.joint != null && settings.joint !== cur.settings.joint,
    limitsFilled: settings.limits !== cur.settings.limits && hasLimits(settings.limits),
    already,
    otherCurrency: !fresh && backup.currency && backup.currency !== cur.currency ? backup.currency : null,
  };
}
