// Backup files: making one, reading one, and working out what a restore would change.
import { isoDate } from './dates.js';
import { CURRENCIES } from './money.js';
import { badSettings, checkBills, checkEntries, dropBadLinks, hasLimits, sanitize, sanitizeBills, sanitizeSettings } from './records.js';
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

// Reads a backup and says what is wrong with it. A file that isn't one, is cut short, or comes from a newer version is
// refused outright. One with some unreadable rows comes back with `issues`, for the owner to look at before anything
// is brought in.
export function parseBackup(text, newId) {
  let raw;
  try {
    raw = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch (err) {
    return { error: "That backup can't be read. It may be cut short, so save or copy it again." };
  }
  if (!raw || typeof raw !== 'object' || raw.app !== 'pocket-ledger' || raw.kind !== 'backup' || !Number.isInteger(raw.version) || raw.version < 1) return { error: "That isn't a Pocket Ledger backup." };
  if (raw.version > 1) return { error: 'That backup is from a newer Pocket Ledger. Update this copy first.' };
  if (!Array.isArray(raw.expenses) || !Array.isArray(raw.bills)) return { error: 'That backup is damaged: its list of entries or bills is missing. Nothing was changed.' };
  if (raw.currency != null && !CURRENCIES[raw.currency]) return { error: `That backup is in ${String(raw.currency).slice(0, 8)}, a currency this app doesn't have. Nothing was changed.` };
  const entries = checkEntries(raw.expenses, newId);
  const bills = checkBills(raw.bills, newId);
  const links = dropBadLinks(entries.items, bills.items);
  const issues = {
    entries: entries.bad,
    bills: bills.bad,
    settings: badSettings(raw.settings),
    twins: entries.twins + bills.twins,
    renamed: entries.renamed + bills.renamed,
    links,
    currency: raw.currency == null,
  };
  return {
    backup: {
      exported: typeof raw.exported === 'string' ? raw.exported.slice(0, 32) : null,
      currency: raw.currency == null ? null : raw.currency,
      settings: sanitizeSettings(raw.settings),
      bills: bills.items,
      expenses: entries.items,
    },
    issues,
    // Losing rows, or not knowing the currency, needs a yes first. The rest is only worth a mention.
    needsOk: issues.entries + issues.bills + issues.settings > 0 || issues.currency,
  };
}

const MONEY_SETTINGS = ['budget', 'income', 'joint'];

// A fresh app takes everything in the backup, its currency included. Next to entries you already have, a restore only
// adds: entries and bills that aren't here yet (matched by id), and settings that are still empty. Two currencies
// never mix: a backup in another one is refused, because its amounts would be counted as if they were yours.
export function planRestore(cur, backup) {
  const fresh = Boolean(cur.examples) || (!cur.expenses.length && !cur.bills.length);
  if (!fresh && backup.currency && backup.currency !== cur.currency) return { blocked: 'currency', currency: backup.currency };
  const base = fresh ? { expenses: [], bills: [] } : cur;
  const currency = fresh && backup.currency ? backup.currency : cur.currency;
  // Amounts set in the old currency mean nothing in the new one, so they go rather than get relabelled.
  const mine = currency === cur.currency ? cur.settings : { budget: null, income: null, joint: null, jointSince: null, limits: {} };
  const cleared = currency === cur.currency ? [] : [...MONEY_SETTINGS.filter((k) => cur.settings[k] != null), ...(hasLimits(cur.settings.limits) ? ['limits'] : [])];
  const here = new Map(base.expenses.map((e) => [e.id, e]));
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
  let differ = 0;
  for (const e of backup.expenses) {
    const twin = here.get(e.id);
    if (twin) {
      already += 1;
      if (twin.cents !== e.cents || twin.date !== e.date || normalize(twin.note) !== normalize(e.note) || twin.cat !== e.cat) differ += 1;
      continue;
    }
    expenses.push(remap.has(e.billId) ? { ...e, billId: remap.get(e.billId) } : e);
  }
  const pick = (a, b) => (fresh ? (b != null ? b : a) : a != null ? a : b);
  const someLimits = (l) => (hasLimits(l) ? l : null);
  const settings = {
    budget: pick(mine.budget, backup.settings.budget),
    income: pick(mine.income, backup.settings.income),
    joint: pick(mine.joint, backup.settings.joint),
    jointSince: pick(mine.jointSince, backup.settings.jointSince),
    limits: pick(someLimits(mine.limits), someLimits(backup.settings.limits)) || {},
  };
  return {
    fresh,
    ledger: { started: true, expenses: [...base.expenses, ...expenses], bills: [...base.bills, ...bills], settings, currency },
    added: { entries: expenses.length, bills: bills.length },
    filled: ['budget', 'income'].filter((k) => settings[k] != null && settings[k] !== cur.settings[k]),
    jointFilled: settings.joint != null && settings.joint !== cur.settings.joint,
    limitsFilled: settings.limits !== cur.settings.limits && hasLimits(settings.limits),
    already,
    differ,
    cleared: cleared.filter((k) => (k === 'limits' ? !hasLimits(settings.limits) : settings[k] == null)),
    currencyChanged: currency !== cur.currency,
  };
}
