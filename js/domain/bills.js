// Bills: when they are due, what paying one records, and spotting expenses that repeat.
import { isBill, isJoint } from './categories.js';
import { dayOf, daysInMonth, monthKey, pad, shiftMonth } from './dates.js';
import { normalize } from './text.js';

export function billStatuses(bills, entries, today) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const d = today.getDate();
  const key = monthKey({ y, m });
  const dim = daysInMonth(y, m);
  const ids = new Set(bills.map((b) => b.id));
  const claimed = new Set();
  return bills.map((b) => {
    const yearly = b.freq === 'yearly';
    const dueThisMonth = !yearly || b.month === m;
    const inPeriod = (e) => (yearly ? e.date.slice(0, 4) === String(y) : e.date.slice(0, 7) === key);
    let paidEntry = entries.find((e) => e.billId === b.id && inPeriod(e)) || null;
    const paidLinked = Boolean(paidEntry);
    if (!paidEntry) {
      // Paid before a move or a restore: a Bills entry with the bill's name that isn't tied to any bill here.
      const name = normalize(b.name);
      paidEntry = entries.find((e) => e.cat === 'bills' && !(e.billId && ids.has(e.billId)) && inPeriod(e) && !claimed.has(e.id) && normalize(e.note) === name) || null;
      if (paidEntry) claimed.add(paidEntry.id);
    }
    let dueISO;
    let daysUntil = null;
    let status;
    if (!dueThisMonth) {
      const ny = b.month > m ? y : y + 1;
      dueISO = `${ny}-${pad(b.month)}-${pad(Math.min(b.day, daysInMonth(ny, b.month)))}`;
      status = 'upcoming';
    } else {
      const dueDay = Math.min(b.day, dim);
      dueISO = `${key}-${pad(dueDay)}`;
      daysUntil = dueDay - d;
      status = paidEntry ? 'paid' : daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'today' : daysUntil <= 7 ? 'soon' : 'later';
    }
    return { ...b, yearly, dueThisMonth, dueISO, daysUntil, status, paid: Boolean(paidEntry), paidDate: paidEntry ? paidEntry.date : null, paidId: paidEntry ? paidEntry.id : null, paidLinked };
  });
}

// What Mark paid should do. A payment that is already here gets linked to the bill, never added twice.
export function planMarkPaid(bills, entries, billId, today) {
  const row = billStatuses(bills, entries, today).find((x) => x.id === billId);
  if (!row) return null;
  if (!row.paid) return { kind: 'add' };
  return { kind: row.paidLinked ? 'paid' : 'link', id: row.paidId, date: row.paidDate };
}

// Entries that look like a bill nobody set up: once a month for the latest months in a row (this month
// or last), about the same day, and the same amount (Bills entries may vary). Two months will do when
// the amount is identical or it's already logged as Bills; otherwise it takes three. Only the last six
// months are judged, but `ids` holds every entry of that name, so its history isn't split in two.
export function repeatingBills(entries, bills, today, dismissed = []) {
  const thisKey = monthKey({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const lastKey = monthKey(shiftMonth({ y: today.getFullYear(), m: today.getMonth() + 1 }, -1));
  const since = monthKey(shiftMonth({ y: today.getFullYear(), m: today.getMonth() + 1 }, -5));
  const skip = new Set([...bills.map((b) => normalize(b.name)), ...dismissed]);
  const groups = new Map();
  for (const e of entries) {
    if (e.billId || isJoint(e)) continue;
    const k = normalize(e.note);
    if (!k || skip.has(k)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  const before = (mk) => {
    const [y, m] = mk.split('-').map(Number);
    return monthKey(shiftMonth({ y, m }, -1));
  };
  const found = [];
  for (const [k, all] of groups) {
    const list = all.filter((e) => e.date.slice(0, 7) >= since);
    if (!list.length) continue;
    const byMonth = new Map();
    for (const e of list) byMonth.set(e.date.slice(0, 7), [...(byMonth.get(e.date.slice(0, 7)) || []), e]);
    if ([...byMonth.values()].some((x) => x.length > 1)) continue;
    const months = [...byMonth.keys()].sort();
    const latest = months[months.length - 1];
    if (latest !== thisKey && latest !== lastKey) continue;
    // The run of consecutive months that ends with the latest one.
    const run = [latest];
    for (let i = months.length - 2; i >= 0 && months[i] === before(run[0]); i--) run.unshift(months[i]);
    const items = run.map((mk) => byMonth.get(mk)[0]);
    const last = items[items.length - 1];
    const billsCat = items.every(isBill);
    const amounts = items.map((e) => e.cents);
    const same = amounts.every((c) => c === amounts[0]);
    const close = Math.max(...amounts) <= Math.min(...amounts) * 1.1;
    const days = items.map(dayOf);
    if (Math.max(...days) - Math.min(...days) > 6) continue;
    if (!billsCat && !close) continue;
    if (run.length < (same || billsCat ? 2 : 3)) continue;
    // How long it has really been going, further back than the six months judged.
    const every = new Set(all.map((e) => e.date.slice(0, 7)));
    let count = run.length;
    for (let mk = before(run[0]); every.has(mk); mk = before(mk)) count += 1;
    found.push({ key: k, name: last.note, cents: last.cents, day: dayOf(last), cat: last.cat, months: count, ids: all.map((e) => e.id), billsCat });
  }
  return found.sort((a, b) => Number(b.billsCat) - Number(a.billsCat) || b.months - a.months || b.cents - a.cents);
}
