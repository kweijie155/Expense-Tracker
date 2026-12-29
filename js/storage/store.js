// The saved ledger: one record, written in one step, so it is never half old and half new.
//
// Loading tells four things apart: nothing saved yet, a good ledger, one that is damaged, and storage that can't be
// read. A damaged ledger is never written over until the owner has chosen what to do and its text has been set aside.
// Nothing here knows about the page: storage, the clock and ids are passed in.
import { isValidISO } from '../domain/dates.js';
import { uid } from '../domain/ids.js';
import { CURRENCIES } from '../domain/money.js';
import { badSettings, checkBills, checkEntries, dropBadLinks, sanitizeSettings } from '../domain/records.js';

export const LEDGER_KEY = 'pocket-ledger:ledger';
export const DAMAGED_KEY = 'pocket-ledger:damaged';
// Where versions before Dec 2026 kept the ledger. They are read once, then left alone as the copy from before the
// move. An older copy of the app may still write to them, so they are looked at again whenever they change.
export const OLD_KEYS = {
  expenses: 'pocket-ledger:expenses',
  currency: 'pocket-ledger:currency',
  bills: 'pocket-ledger:bills',
  settings: 'pocket-ledger:settings',
};
export const RECORD_VERSION = 2;

const emptyLedger = () => ({ started: false, currency: 'SGD', settings: sanitizeSettings(null), bills: [], expenses: [] });

// Short fingerprint of a text (cyrb53). Only used to notice that the old keys changed.
function print(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}-${text.length}`;
}

const tryParse = (raw) => {
  try {
    return { value: JSON.parse(raw) };
  } catch (err) {
    return { broken: true };
  }
};

// Entries and bills are flat objects, so even a text that was cut short still holds every whole one before the cut.
function salvage(raw) {
  const entries = [];
  const bills = [];
  for (const bit of String(raw || '').match(/\{[^{}]*\}/g) || []) {
    const { value: v } = tryParse(bit);
    if (!v) continue;
    if (isValidISO(v.date) && 'cents' in v) entries.push(v);
    else if (typeof v.name === 'string' && 'day' in v) bills.push(v);
  }
  return { entries, bills };
}

// Turns raw parts into a ledger and counts what couldn't be read. Any loss at all makes it damaged.
function build(parts, newId) {
  const ledger = emptyLedger();
  const lost = { entries: 0, bills: 0, other: parts.broken || 0 };
  const entries = checkEntries(parts.expenses, newId);
  const bills = checkBills(parts.bills, newId);
  ledger.expenses = entries.items;
  ledger.bills = bills.items;
  lost.entries += entries.bad;
  lost.bills += bills.bad;
  dropBadLinks(ledger.expenses, ledger.bills);
  lost.other += badSettings(parts.settings);
  ledger.settings = sanitizeSettings(parts.settings);
  if (CURRENCIES[parts.currency]) ledger.currency = parts.currency;
  else if (parts.currency != null) lost.other += 1;
  ledger.started = parts.started;
  const damaged = lost.entries + lost.bills + lost.other > 0;
  return { kind: damaged ? 'damaged' : 'ok', ledger, lost };
}

export function readRecord(raw, newId = uid) {
  const { value: r, broken } = tryParse(raw);
  if (broken || !r || typeof r !== 'object' || r.app !== 'pocket-ledger' || !Number.isInteger(r.v)) {
    const got = salvage(raw);
    return build({ expenses: got.entries, bills: got.bills, currency: (/"currency":"([A-Z]{3})"/.exec(String(raw)) || [])[1], started: true, broken: 1 }, newId);
  }
  if (r.v > RECORD_VERSION) return { kind: 'newer' };
  const lists = [r.expenses, r.bills].filter((x) => !Array.isArray(x)).length;
  const out = build({ expenses: r.expenses, bills: r.bills, settings: r.settings, currency: r.currency == null ? '' : r.currency, started: r.started !== false, broken: lists }, newId);
  out.rev = Number.isSafeInteger(r.rev) && r.rev > 0 ? r.rev : 1;
  out.old = r.old && typeof r.old === 'object' ? { since: Number(r.old.since) || 0, print: String(r.old.print || '') } : { since: 0, print: '' };
  return out;
}

function readOld(raws, newId) {
  if (Object.values(raws).every((v) => v == null)) return { kind: 'first', ledger: emptyLedger() };
  let broken = 0;
  const part = (raw, isList) => {
    if (raw == null) return undefined;
    const { value, broken: bad } = tryParse(raw);
    if (!bad && (!isList || Array.isArray(value))) return value;
    broken += 1;
    return isList ? null : undefined;
  };
  const expenses = part(raws.expenses, true);
  const bills = part(raws.bills, true);
  const settings = part(raws.settings, false);
  return build({
    expenses: expenses === null ? salvage(raws.expenses).entries : expenses,
    bills: bills === null ? salvage(raws.bills).bills : bills,
    settings,
    currency: raws.currency,
    // Only settings saved so far means the examples are still showing.
    started: raws.expenses != null || raws.bills != null,
    broken,
  }, newId);
}

// Whether two records say the same, in whatever order their fields are: a new entry has them in another order than one
// that was read back in.
const say = (x) => JSON.stringify(x, x && typeof x === 'object' ? Object.keys(x).sort() : null);
const same = (a, b) => say(a) === say(b);
function mergeList(base, mine, theirs) {
  const at = (list) => new Map(list.map((x) => [x.id, x]));
  const b = at(base);
  const m = at(mine);
  const t = at(theirs);
  const out = [];
  for (const [id, theirOne] of t) {
    const myOne = m.get(id);
    const was = b.get(id);
    // Deleted here: stays deleted, unless the other side changed it since. A change is worth more than a delete.
    if (!myOne) {
      if (!was || !same(was, theirOne)) out.push(theirOne);
    } else out.push(was && same(was, myOne) ? theirOne : myOne);
  }
  for (const [id, myOne] of m) {
    if (t.has(id)) continue;
    const was = b.get(id);
    if (!was || !same(was, myOne)) out.push(myOne);
  }
  return out;
}
// Two windows changed the ledger since they last agreed (base): keep what each of them did.
export function mergeLedgers(base, mine, theirs) {
  const from = base || emptyLedger();
  const pick = (k) => (same(mine.settings[k], from.settings[k]) ? theirs.settings[k] : mine.settings[k]);
  const settings = {};
  for (const k of Object.keys(mine.settings)) settings[k] = pick(k);
  const merged = {
    started: mine.started || theirs.started,
    currency: !base || mine.currency === from.currency ? theirs.currency : mine.currency,
    settings,
    bills: mergeList(from.bills, mine.bills, theirs.bills),
    expenses: mergeList(from.expenses, mine.expenses, theirs.expenses),
  };
  dropBadLinks(merged.expenses, merged.bills);
  return merged;
}

export function createStore({ area, now = () => Date.now(), newId = uid }) {
  let seen = null; // the record's text when this window last read or wrote it
  let old = { since: 0, print: '' };
  let damage = null; // set while a damaged ledger waits for a decision: { raws, fromOld }

  const get = (k) => area().getItem(k);
  const oldRaws = () => Object.fromEntries(Object.entries(OLD_KEYS).map(([k, key]) => [k, get(key)]));
  const oldPrint = (raws) => print(JSON.stringify(raws));
  const pack = (l, rev) => JSON.stringify({ app: 'pocket-ledger', v: RECORD_VERSION, rev, started: l.started, currency: l.currency, settings: l.settings, bills: l.bills, expenses: l.expenses, old });
  function put(text) {
    area().setItem(LEDGER_KEY, text);
    seen = text;
  }

  // Whether another window has saved since this one last read or wrote.
  function moved() {
    try {
      return seen != null && get(LEDGER_KEY) !== seen;
    } catch (err) {
      return false;
    }
  }

  // The four outcomes: { kind: 'first' | 'ok' | 'damaged' | 'newer' | 'blocked', ledger, rev, lost }.
  function load() {
    damage = null;
    let raw;
    let raws;
    try {
      raw = get(LEDGER_KEY);
      raws = oldRaws();
    } catch (err) {
      seen = null;
      return { kind: 'blocked', ledger: { ...emptyLedger(), started: true }, rev: 0 };
    }
    if (raw != null) {
      const r = readRecord(raw, newId);
      if (r.kind !== 'ok') {
        damage = { raws: { [LEDGER_KEY]: raw }, fromOld: false };
        return r;
      }
      seen = raw;
      old = r.old;
      return bringOver(r, raws);
    }
    seen = null;
    const r = readOld(raws, newId);
    old = { since: now(), print: oldPrint(raws) };
    if (r.kind === 'first') return { ...r, rev: 0 };
    if (r.kind === 'damaged') {
      damage = { raws: Object.fromEntries(Object.entries(raws).filter(([, v]) => v != null).map(([k, v]) => [OLD_KEYS[k], v])), fromOld: true };
      return r;
    }
    // Move to the one record. It only counts once it reads back exactly; until then the old keys are still the ledger.
    let moved = false;
    try {
      const text = pack(r.ledger, 1);
      put(text);
      moved = get(LEDGER_KEY) === text;
      if (!moved) area().removeItem(LEDGER_KEY);
    } catch (err) {}
    if (!moved) seen = null;
    return { ...r, rev: 1, moved };
  }

  // An older copy of the app logged something after the move: bring those entries and bills over, once.
  function bringOver(r, raws) {
    const p = oldPrint(raws);
    if (p === old.print) return r;
    const o = readOld(raws, newId);
    let added = 0;
    if (o.kind === 'ok') {
      for (const list of ['bills', 'expenses']) {
        const ids = new Set(r.ledger[list].map((x) => x.id));
        for (const x of o.ledger[list]) {
          if (ids.has(x.id) || !(x.created >= old.since)) continue;
          r.ledger[list].push(x);
          added += 1;
        }
      }
    }
    if (added) r.ledger.started = true;
    dropBadLinks(r.ledger.expenses, r.ledger.bills);
    const before = old;
    old = { since: now(), print: p };
    const rev = r.rev + (added ? 1 : 0);
    try {
      put(pack(r.ledger, rev));
    } catch (err) {
      old = before;
    }
    return { ...r, rev, broughtOver: added };
  }

  // Saves everything at once. When another window saved first, both sets of changes are kept, and the merged ledger
  // comes back to be shown. `ok` is only true when this exact state is on the phone.
  function save(ledger, rev = 0) {
    if (damage) return { ok: false, why: 'damaged', rev: rev + 1 };
    let cur;
    try {
      cur = get(LEDGER_KEY);
    } catch (err) {
      return { ok: false, why: 'blocked', rev: rev + 1 };
    }
    let next = ledger;
    let at = rev;
    let merged = false;
    if (cur !== seen) {
      const theirs = cur == null ? { kind: 'ok', ledger: emptyLedger(), rev: 0 } : readRecord(cur, newId);
      if (theirs.kind !== 'ok') return { ok: false, why: theirs.kind, rev: rev + 1 };
      const base = seen == null ? null : readRecord(seen, newId).ledger;
      next = mergeLedgers(base, ledger, theirs.ledger);
      at = Math.max(rev, theirs.rev);
      if (theirs.old) old = theirs.old;
      merged = true;
    }
    if (old.print === '') old = { since: now(), print: oldPrint(oldRaws()) };
    try {
      put(pack(next, at + 1));
    } catch (err) {
      return { ok: false, why: 'full', rev: rev + 1 };
    }
    return { ok: true, rev: at + 1, merged: merged ? next : null };
  }

  // The damaged text as a file, exactly as it was found.
  const damagedCopy = () => (damage ? { app: 'pocket-ledger', kind: 'damaged-copy', found: new Date(now()).toISOString(), raw: damage.raws } : null);

  // The owner chose what to carry on with. The damaged text is set aside first, and checked, before the ledger's own
  // key is written. It may only be missing there when it is somewhere else: in a copy the owner saved (`kept`), or in
  // the old keys, which are never written to.
  function replaceDamaged(ledger, { kept = false } = {}) {
    if (!damage) return save(ledger);
    const spare = kept || damage.fromOld;
    let before = null;
    let aside = false;
    try {
      before = get(DAMAGED_KEY);
      const list = tryParse(before || '[]').value;
      const text = JSON.stringify([...(Array.isArray(list) ? list : []), damagedCopy()]);
      area().setItem(DAMAGED_KEY, text);
      aside = get(DAMAGED_KEY) === text;
    } catch (err) {}
    if (!aside && !spare) return { ok: false, why: 'aside', rev: 0 };
    const write = () => {
      try {
        seen = get(LEDGER_KEY);
        old = { since: now(), print: oldPrint(oldRaws()) };
        put(pack(ledger, 1));
        return true;
      } catch (err) {
        return false;
      }
    };
    let ok = write();
    if (!ok && aside) {
      // No room for both. Nothing has changed yet, so the copy just made goes again.
      try {
        if (before == null) area().removeItem(DAMAGED_KEY);
        else area().setItem(DAMAGED_KEY, before);
      } catch (err) {}
      if (spare) ok = write();
    }
    if (!ok) return { ok: false, why: 'full', rev: 0 };
    damage = null;
    return { ok: true, rev: 1 };
  }
  // Damaged ledgers set aside earlier, still here to be saved as a file.
  function setAside() {
    try {
      const v = get(DAMAGED_KEY);
      return v == null ? null : v;
    } catch (err) {
      return null;
    }
  }

  // Delete all data: the ledger, the copy from before the move, and anything set aside.
  function erase() {
    try {
      for (const k of [LEDGER_KEY, DAMAGED_KEY, ...Object.values(OLD_KEYS)]) area().removeItem(k);
    } catch (err) {
      return false;
    }
    damage = null;
    seen = null;
    old = { since: now(), print: oldPrint(oldRaws()) };
    return true;
  }

  return { load, save, moved, replaceDamaged, damagedCopy, setAside, erase, keys: [LEDGER_KEY, ...Object.values(OLD_KEYS)] };
}
