// Pure logic from index.html (between LOGIC START and LOGIC END). Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLogic } from './helpers.mjs';

const L = loadLogic();
const engine = L.learnCategories([]);
const TODAY = new Date(2026, 11, 21);

test('amounts parse to hundredths', () => {
  assert.equal(L.parseAmount('12.5'), 1250);
  assert.equal(L.parseAmount('1,234.56'), 123456);
  assert.equal(L.parseAmount('S$7'), 700);
  assert.equal(L.parseAmount('12,5'), 1250);
  assert.equal(L.parseAmount('125.000', 0), 12500000);
  assert.equal(L.parseAmount('abc'), null);
  assert.equal(L.parseAmount('0'), null);
});

test('money formats', () => {
  assert.equal(L.formatMoney(123456, 'SGD'), 'S$1,234.56');
  assert.equal(L.formatMoney(250000, 'IDR'), 'Rp2,500');
  assert.equal(L.formatWhole(-7800, 'SGD'), 'S$78');
  assert.equal(L.compactWhole(20200000), '202k');
  assert.equal(L.formatPct(0.029), '2.9%');
});

test('quick add reads amount, words, category and date', () => {
  const cases = [
    ['kopi 1.80', 180, 'Kopi', 'food', null],
    ['grab 14.20 yesterday', 1420, 'Grab', 'transport', 'yesterday'],
    ['taxi 18 #transport', 1800, 'Taxi', 'transport', null],
    ['12.50 lunch', 1250, 'Lunch', 'food', null],
    ['chicken rice 5.50', 550, 'Chicken rice', 'food', null],
    ['zzqx 12', 1200, 'Zzqx', 'other', null],
  ];
  for (const [text, cents, note, cat, when] of cases) {
    const p = L.parseQuick(text, engine, 2);
    assert.deepEqual([p.cents, p.note, p.cat, p.when], [cents, note, cat, when], text);
  }
});

test('a picked quick-add category or date stays with the entry it was picked for', () => {
  // Typing more of the same description keeps the pick.
  assert.equal(L.quickPickApplies('Chicken', 'Chicken rice'), true);
  assert.equal(L.quickPickApplies('Chicken rice', 'Chicken rice'), true);
  // Trimming it back keeps it too.
  assert.equal(L.quickPickApplies('Chicken rice', 'Chicken'), true);
  // Case and punctuation don't matter.
  assert.equal(L.quickPickApplies('kopi-o', 'Kopi O'), true);
  // A different description is a different entry: the pick is dropped.
  assert.equal(L.quickPickApplies('Kopi', 'Chicken rice'), false);
  assert.equal(L.quickPickApplies('Zzqx', 'Lunch'), false);
  // Picked before any words were typed (only an amount): it belongs to this entry until the field is cleared.
  assert.equal(L.quickPickApplies('', 'Lunch'), true);
});

test('demo data: two months of entries and six bills', () => {
  const ex = L.makeExamples(TODAY);
  assert.equal(ex.bills.length, 6);
  assert.ok(ex.entries.length > 100);
  const ds = L.dashboard({ entries: ex.entries, bills: ex.bills, budget: 120000, income: 420000, today: TODAY });
  assert.equal(Math.round(ds.allowance), 3742);
  assert.equal(ds.leftMonth, 40125);
  assert.deepEqual(L.paceStatus(ds), { level: 'good', word: 'On track' });
  assert.deepEqual(L.todayStatus(ds), { level: 'good', word: 'On track' });
});

test('over budget reads as Pay attention', () => {
  const entries = [];
  for (let d = 1; d <= 21; d++) entries.push({ id: `o${d}`, created: d, date: `2026-12-${String(d).padStart(2, '0')}`, note: 'Dinner', cat: 'food', cents: 7800 });
  const ds = L.dashboard({ entries, bills: [], budget: 120000, income: 420000, today: TODAY });
  assert.ok(ds.leftMonth < 0);
  assert.ok(ds.leftToday < 0);
  assert.equal(L.paceStatus(ds).level, 'alert');
  assert.equal(L.todayStatus(ds).level, 'alert');
});

test('month review and six-month trend', () => {
  const ex = L.makeExamples(TODAY);
  const rv = L.monthReview(ex.entries, { y: 2026, m: 12 }, TODAY);
  assert.equal(rv.isCurrent, true);
  assert.equal(rv.dim, 31);
  const tr = L.monthTrend(ex.entries, { y: 2026, m: 12 }, 6, null);
  assert.equal(tr.months.length, 6);
  assert.equal(tr.months[5].key, '2026-12');
});
