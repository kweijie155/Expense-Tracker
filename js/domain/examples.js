// The example ledger shown before anything real is logged.
import { daysInMonth, pad, shiftMonth } from './dates.js';

export const EX = {
  budget: 120000,
  income: 420000,
  limits: { food: 35000, shopping: 10000 },
  // Everyday spending on a 7-day cycle (day of month % 7). Amounts: [this month, last month].
  pattern: [
    [['Kopi', 'food', 1.8, 1.8], ['Lunch at hawker centre', 'food', 6.5, 6], ['MRT', 'transport', 2.1, 2.1]],
    [['Kopi', 'food', 1.8, 1.8], ['Grab home', 'transport', 14.2, 16.8], ['Dinner with friends', 'food', 38, 52]],
    [['FairPrice groceries', 'groceries', 86.35, 98.4], ['Kopi', 'food', 1.8, 1.8]],
    [['Kopi', 'food', 1.8, 1.8], ['Team lunch', 'food', 18.5, 21], ['MRT', 'transport', 2.1, 2.1], ['Pharmacy', 'health', 12.9, 0]],
    [['Bubble tea', 'food', 4.2, 4.2], ['Uniqlo', 'shopping', 39.9, 25]],
    [['Kopi', 'food', 1.8, 1.8], ['Movie night', 'leisure', 27, 32], ['Chicken rice', 'food', 5.5, 5.5]],
    [],
  ],
  bills: [
    ['Rent', 160000, 1],
    ['Mobile plan', 4200, 3],
    ['Streaming', 1998, 8],
    ['Home broadband', 4500, 15],
    ['Utilities', 13840, 20],
  ],
  yearly: ['Life insurance', 186000, 12],
};

export function makeExamples(today) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const d = today.getDate();
  const prev = shiftMonth({ y, m }, -1);
  const prevDays = daysInMonth(prev.y, prev.m);
  const iso = (yy, mm, dd) => `${yy}-${pad(mm)}-${pad(dd)}`;
  const entries = [];
  const add = (date, note, cat, cents, billId) => {
    const e = { id: `example-${entries.length}`, date, note, cat, cents, created: entries.length };
    if (billId) e.billId = billId;
    entries.push(e);
  };
  const fill = (yy, mm, lastDay, current) => {
    for (let day = 1; day <= lastDay; day++) {
      for (const [note, cat, now, then] of EX.pattern[day % 7]) {
        const amount = current ? now : then;
        if (amount > 0) add(iso(yy, mm, day), note, cat, Math.round(amount * 100));
      }
    }
  };
  fill(prev.y, prev.m, prevDays, false);
  fill(y, m, d, true);
  const bills = EX.bills.map(([name, cents, day], i) => ({ id: `example-bill-${i}`, name, cents, day, freq: 'monthly', month: null, created: i }));
  const [yName, yCents, yDay] = EX.yearly;
  bills.push({ id: 'example-bill-yearly', name: yName, cents: yCents, day: yDay, freq: 'yearly', month: ((m + 3) % 12) + 1, created: bills.length });
  for (const b of bills) {
    if (b.freq !== 'monthly') continue;
    add(iso(prev.y, prev.m, Math.min(b.day, prevDays)), b.name, 'bills', b.cents, b.id);
    if (b.day < d) add(iso(y, m, b.day), b.name, 'bills', b.cents, b.id);
  }
  return { entries, bills };
}
