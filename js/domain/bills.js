// Bills: when they are due, what paying one records, and spotting expenses that repeat.
import { isBill, isJoint } from './categories.js';
import { dayOf, daysInMonth, monthKey, pad, shiftMonth } from './dates.js';
import { normalize } from './text.js';

// A bill is paid per period: a month, or a year for a yearly bill. A payment says which one it counts for (`billFor`),
// so January's rent paid on 30 December lands in January. One without it counts where it was logged.
export const periodAt = (bill, iso) => iso.slice(0, bill.freq === 'yearly' ? 4 : 7);
export function paymentPeriod(bill, e) {
  const p = /^\d/.test(e.billFor || '') ? e.billFor : '';
  if (bill.freq === 'yearly') return (p || e.date).slice(0, 4);
  return p.length === 7 ? p : e.date.slice(0, 7);
}
// Whether a linked payment closes the bill whatever its amount: Mark paid and "count as fully paid" say so. Payments
// linked before part payments were tracked did too, and still do.
export const settlesBill = (e) => e.settles === true || !e.billFor;

const cents = (list) => list.reduce((s, e) => s + e.cents, 0);
// What has been paid towards one bill for one period, what is dated later, and what is left.
function periodState(bill, period, entries, ids, today) {
  let list = entries.filter((e) => e.billId === bill.id && paymentPeriod(bill, e) === period);
  const linked = list.length > 0;
  if (!linked) {
    // Logged before a move or a restore: a Bills entry with the bill's name that isn't tied to any bill here.
    const name = normalize(bill.name);
    list = entries.filter((e) => isBill(e) && e.billFor !== 'none' && !(e.billId && ids.has(e.billId)) && periodAt(bill, e.date) === period && normalize(e.note) === name);
  }
  const covers = (some) => some.length > 0 && ((linked && some.some(settlesBill)) || cents(some) >= bill.cents);
  const done = list.filter((e) => e.date <= today);
  const paid = covers(done);
  const scheduled = !paid && covers(list);
  return { period, list, linked, paid, scheduled, paidCents: cents(done), laterCents: cents(list) - cents(done), left: paid || scheduled ? 0 : bill.cents - cents(list) };
}

export function billStatuses(bills, entries, today) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const d = today.getDate();
  const key = monthKey({ y, m });
  const tISO = `${key}-${pad(d)}`;
  const dim = daysInMonth(y, m);
  const ids = new Set(bills.map((b) => b.id));
  const claimed = new Set();
  return bills.map((b) => {
    const yearly = b.freq === 'yearly';
    const dueThisMonth = !yearly || b.month === m;
    // Two bills with one name can't both count the same untied entry.
    const s = periodState(b, periodAt(b, tISO), entries.filter((e) => !claimed.has(e.id)), ids, tISO);
    if (!s.linked) s.list.forEach((e) => claimed.add(e.id));
    let dueISO;
    let daysUntil = null;
    let status;
    if (!dueThisMonth) {
      const ny = b.month > m && !s.paid ? y : y + 1;
      dueISO = `${ny}-${pad(b.month)}-${pad(Math.min(b.day, daysInMonth(ny, b.month)))}`;
      status = 'upcoming';
    } else {
      const dueDay = Math.min(b.day, dim);
      dueISO = `${key}-${pad(dueDay)}`;
      daysUntil = dueDay - d;
      status = s.paid ? 'paid' : s.scheduled ? 'scheduled' : daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'today' : daysUntil <= 7 ? 'soon' : 'later';
    }
    const dates = s.list.filter((e) => s.scheduled || e.date <= tISO).map((e) => e.date).sort();
    return {
      ...b, yearly, dueThisMonth, dueISO, daysUntil, status, period: s.period, paid: s.paid, part: !s.paid && !s.scheduled && s.list.length > 0,
      paidCents: s.paidCents, laterCents: s.laterCents, left: s.left, paidDate: dates[dates.length - 1] || null, paidIds: s.list.map((e) => e.id), paidLinked: s.linked,
    };
  });
}

// What Mark paid should do. `link` are payments already here that aren't tied to the bill yet: they get tied, never
// added a second time. `cents` is what is left to add, or null when it is already paid or scheduled.
export function planMarkPaid(bills, entries, billId, today) {
  const row = billStatuses(bills, entries, today).find((x) => x.id === billId);
  if (!row) return null;
  return { period: row.period, link: row.paidLinked ? [] : row.paidIds, cents: row.left > 0 ? row.left : null, scheduled: row.status === 'scheduled', date: row.paidDate, paidCents: row.paidCents + row.laterCents };
}

// The bill an entry pays when it is logged under Bills with the bill's name, while that period isn't settled yet.
export function openBillFor(bills, entries, note, iso, today) {
  const name = normalize(note);
  const ids = new Set(bills.map((b) => b.id));
  for (const b of bills) {
    if (normalize(b.name) !== name) continue;
    const s = periodState(b, periodAt(b, iso), entries, ids, today);
    if (s.left > 0) return { bill: b, period: s.period, left: s.left };
  }
  return null;
}
// The bill this entry pays and for when, once that is settled.
export function settledBy(bills, entries, e, today) {
  const ids = new Set(bills.map((b) => b.id));
  for (const bill of bills) {
    const s = periodState(bill, e.billId === bill.id ? paymentPeriod(bill, e) : periodAt(bill, e.date), entries, ids, today);
    if ((s.paid || s.scheduled) && s.list.includes(e)) return { bill, period: s.period };
  }
  return null;
}
export function linkPayment(e, billId, period, settles) {
  e.billId = billId;
  e.billFor = period;
  if (settles) e.settles = true;
  else delete e.settles;
}
// Ties one entry off from its bill for good, also when it still carries the bill's name.
export function keepUntied(e) {
  delete e.billId;
  delete e.settles;
  e.billFor = 'none';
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
