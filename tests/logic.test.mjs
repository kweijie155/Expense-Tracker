// The rules of the app, without the page. Run: npm run test:logic
import test from 'node:test';
import assert from 'node:assert/strict';
import { repeatingBills } from '../js/domain/bills.js';
import { learnCategories } from '../js/domain/categorize.js';
import { backwards, curve, heatLevels, pathOf } from '../js/domain/chart-math.js';
import { dayWords } from '../js/domain/dates.js';
import { makeExamples } from '../js/domain/examples.js';
import { bigOneOffs, dashboard, dayTotals, monthRecap, monthReview, monthTrend, paceStatus, todayStatus } from '../js/domain/insights.js';
import { amountProblem, compactWhole, formatMoney, formatPct, formatWhole, parseAmount, readAmount } from '../js/domain/money.js';
import { parseQuick, quickPickApplies } from '../js/domain/quick-entry.js';

const engine = learnCategories([]);
const TODAY = new Date(2026, 11, 21);

test('amounts parse to hundredths', () => {
  assert.equal(parseAmount('12.5'), 1250);
  assert.equal(parseAmount('1,234.56'), 123456);
  assert.equal(parseAmount('S$7'), 700);
  assert.equal(parseAmount('12,5'), 1250);
  assert.equal(parseAmount('125.000', 0), 12500000);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('0'), null);
});

test('money formats', () => {
  assert.equal(formatMoney(123456, 'SGD'), 'S$1,234.56');
  assert.equal(formatMoney(250000, 'IDR'), 'Rp2,500');
  assert.equal(formatWhole(-7800, 'SGD'), 'S$78');
  assert.equal(compactWhole(20200000), '202k');
  assert.equal(formatPct(0.029), '2.9%');
});

test('the formatters that are kept say what the browser would, also after a flight to another time zone', () => {
  const home = process.env.TZ;
  const looks = [{ month: 'long', year: 'numeric' }, { day: 'numeric', month: 'short' }, { weekday: 'short', day: 'numeric', month: 'short' }];
  process.env.TZ = 'Asia/Singapore';
  const words = looks.map(dayWords);
  try {
    for (const zone of ['Asia/Singapore', 'Asia/Tokyo', 'Pacific/Auckland', 'America/Los_Angeles']) {
      process.env.TZ = zone;
      for (let i = 0; i < 400; i += 1) {
        const day = new Date(2026, 0, 1 + i);
        looks.forEach((look, k) => assert.equal(words[k](day.getFullYear(), day.getMonth() + 1, day.getDate()), day.toLocaleDateString('en-GB', look), zone));
      }
    }
  } finally {
    if (home === undefined) delete process.env.TZ;
    else process.env.TZ = home;
  }
  assert.equal(words[1](NaN, NaN, NaN), '', 'no day: no words, and no error');
  for (const cents of [0, 5, 99, 100, 12345, 99999, 100000, 123456789, -4210]) {
    const n = (dec) => (cents / 100).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    assert.equal(formatMoney(cents, 'SGD'), `S$${n(2)}`);
    assert.equal(formatMoney(cents, 'IDR', false), n(0));
    assert.equal(formatWhole(cents, 'SGD'), `S$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`);
  }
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
    const p = parseQuick(text, engine, 2);
    assert.deepEqual([p.cents, p.note, p.cat, p.when], [cents, note, cat, when], text);
  }
});

test('a picked quick-add category or date stays with the entry it was picked for', () => {
  // Typing more of the same description keeps the pick.
  assert.equal(quickPickApplies('Chicken', 'Chicken rice'), true);
  assert.equal(quickPickApplies('Chicken rice', 'Chicken rice'), true);
  // Trimming it back keeps it too.
  assert.equal(quickPickApplies('Chicken rice', 'Chicken'), true);
  // Case and punctuation don't matter.
  assert.equal(quickPickApplies('kopi-o', 'Kopi O'), true);
  // A different description is a different entry: the pick is dropped.
  assert.equal(quickPickApplies('Kopi', 'Chicken rice'), false);
  assert.equal(quickPickApplies('Zzqx', 'Lunch'), false);
  // Picked before any words were typed (only an amount): it belongs to this entry until the field is cleared.
  assert.equal(quickPickApplies('', 'Lunch'), true);
});

test('demo data: two months of entries and six bills', () => {
  const ex = makeExamples(TODAY);
  assert.equal(ex.bills.length, 6);
  assert.ok(ex.entries.length > 100);
  const ds = dashboard({ entries: ex.entries, bills: ex.bills, budget: 120000, income: 420000, today: TODAY });
  assert.equal(Math.round(ds.allowance), 3742);
  assert.equal(ds.leftMonth, 40125);
  assert.deepEqual(paceStatus(ds), { level: 'good', word: 'On track' });
  assert.deepEqual(todayStatus(ds), { level: 'good', word: 'On track' });
});

test('over budget reads as Pay attention', () => {
  const entries = [];
  for (let d = 1; d <= 21; d++) entries.push({ id: `o${d}`, created: d, date: `2026-12-${String(d).padStart(2, '0')}`, note: 'Dinner', cat: 'food', cents: 7800 });
  const ds = dashboard({ entries, bills: [], budget: 120000, income: 420000, today: TODAY });
  assert.ok(ds.leftMonth < 0);
  assert.ok(ds.leftToday < 0);
  assert.equal(paceStatus(ds).level, 'alert');
  assert.equal(todayStatus(ds).level, 'alert');
});

test('month review and six-month trend', () => {
  const ex = makeExamples(TODAY);
  const rv = monthReview(ex.entries, { y: 2026, m: 12 }, TODAY);
  assert.equal(rv.isCurrent, true);
  assert.equal(rv.dim, 31);
  const tr = monthTrend(ex.entries, { y: 2026, m: 12 }, 6, null);
  assert.equal(tr.months.length, 6);
  assert.equal(tr.months[5].key, '2026-12');
});

// ---- Calendar heatmap, month-end recap, repeating expenses ----
const E = (id, date, note, cat, cents, extra = {}) => ({ id, created: 0, date, note, cat, cents, ...extra });

test('heatmap levels: steps of the daily budget, or of the days themselves without one', () => {
  // S$310 over 31 days is S$10 a day: half, one and two days' worth mark the steps.
  const daily = [0, 400, 500, 900, 1000, 1500, 2000, 2500];
  const withBudget = heatLevels(daily, 31000, 31);
  assert.deepEqual(withBudget.cuts, [500, 1000, 2000]);
  assert.deepEqual(withBudget.levels, [0, 1, 1, 2, 2, 3, 3, 4]);
  // Without one, one huge day (the rent) must not flatten all the others into the first step.
  const rent = heatLevels([160000, 0, 180, 5200, 860, 3990, 8815, 180], null, 31);
  assert.equal(rent.levels[0], 4);
  assert.ok(new Set(rent.levels).size >= 4, `all four steps in use: ${rent.levels}`);
  assert.ok(rent.cuts[0] < rent.cuts[1] && rent.cuts[1] < rent.cuts[2], 'steps always climb');
  assert.ok(rent.levels[2] < rent.levels[5] && rent.levels[5] < rent.levels[6], 'more spending is never a lower step');
  // Too few different days for that: quarters of the busiest one.
  assert.deepEqual(heatLevels([0, 100, 1000, 0], null, 30), { cuts: [250, 500, 750], levels: [0, 1, 4, 0] });
  assert.deepEqual(heatLevels([0, 160000], null, 30).levels, [0, 4]);
  assert.deepEqual(heatLevels([0, 0], null, 30).levels, [0, 0]);
});

test('day totals follow the category switch, or one category', () => {
  const list = [
    E('a', '2026-12-01', 'Rent', 'bills', 160000), E('b', '2026-12-01', 'Kopi', 'food', 180), E('c', '2026-12-02', 'Grab', 'transport', 1420),
    E('d', '2026-12-03', 'To joint', 'joint', 50000), E('e', '2026-12-03', 'Lunch', 'food', 650), E('f', '2026-11-03', 'Lunch', 'food', 999),
  ];
  const rv = monthReview(list, { y: 2026, m: 12 }, new Date(2026, 11, 22));
  const first3 = (scope, cat) => dayTotals(rv, scope, cat).slice(0, 3);
  assert.equal(dayTotals(rv, 'everyday').length, 31);
  assert.deepEqual(first3('everyday'), [180, 1420, 650]);
  assert.deepEqual(first3('all'), [160180, 1420, 650]);
  assert.deepEqual(first3('everything'), [160180, 1420, 50650]);
  assert.deepEqual(first3('everyday', 'food'), [180, 0, 650]);
  assert.deepEqual(first3('everyday', 'bills'), [160000, 0, 0], 'a picked category wins over the switch');
});

test('dashboard: running totals for this month and the same days last month', () => {
  const list = [
    E('a', '2026-12-01', 'Kopi', 'food', 200), E('b', '2026-12-03', 'Lunch', 'food', 800), E('c', '2026-12-04', 'Later', 'food', 5000), E('r', '2026-12-01', 'Rent', 'bills', 160000),
    E('d', '2026-11-02', 'Lunch', 'food', 500), E('e', '2026-11-03', 'Shirt', 'shopping', 4000), E('f', '2026-11-04', 'Past the cut-off', 'food', 9000),
  ];
  const at = (d, m = 12) => dashboard({ entries: list, bills: [], budget: null, income: null, today: new Date(2026, m - 1, d) });
  const ds = at(3);
  assert.deepEqual(ds.path, [200, 200, 1000]);
  assert.deepEqual(ds.prevPath, [0, 500, 4500]);
  assert.equal(ds.mover.cat, 'food');
  assert.equal(ds.mover.delta, 500);
  assert.deepEqual({ cat: ds.faller.cat, cents: ds.faller.cents, before: ds.faller.before, delta: ds.faller.delta }, { cat: 'shopping', cents: 0, before: 4000, delta: -4000 });
  // The 31st against a 30-day month: this month's line has one day more.
  const end = at(31);
  assert.equal(end.path.length, 31);
  assert.equal(end.prevPath.length, 30);
});

test('big one-offs: large, everyday, and not logged in any other month', () => {
  const list = [];
  for (let d = 1; d <= 20; d++) list.push(E(`k${d}`, `2026-12-${String(d).padStart(2, '0')}`, 'Kopi', 'food', 180), E(`o${d}`, `2026-11-${String(d).padStart(2, '0')}`, 'Kopi', 'food', 180));
  list.push(
    E('jacket', '2026-12-12', 'Winter jacket', 'shopping', 18900),
    E('flight', '2026-12-06', 'Flight to Tokyo', 'leisure', 64000),
    E('small', '2026-12-07', 'Umbrella', 'shopping', 1500),
    E('groc', '2026-12-08', 'FairPrice', 'groceries', 9000), E('groc0', '2026-11-08', 'fairprice', 'groceries', 9800),
    E('hotel1', '2026-12-20', 'Hotel', 'leisure', 30000), E('hotel2', '2026-12-21', 'Hotel', 'leisure', 30000),
    E('rent', '2026-12-01', 'New rent', 'bills', 160000),
    E('gym1', '2026-12-02', 'Gym class', 'health', 9000), E('gym2', '2026-12-09', 'Gym class', 'health', 9000), E('gym3', '2026-12-16', 'Gym class', 'health', 9000),
  );
  const r = bigOneOffs(list, { y: 2026, m: 12 });
  assert.deepEqual(r.items.map((e) => e.id), ['flight', 'hotel1', 'hotel2', 'jacket'], 'biggest first; no regulars, bills, habits or small things');
  assert.equal(r.total, 142900);
  assert.ok(r.share > 0.7 && r.share < 0.85, `share of everyday spending: ${r.share}`);
  // Looking back, something that carried on in the next month was not a one-off after all.
  const later = [...list, E('jacket2', '2027-01-04', 'winter jacket', 'shopping', 900)];
  assert.ok(!bigOneOffs(later, { y: 2026, m: 12 }).items.some((e) => e.id === 'jacket'));
  assert.deepEqual(bigOneOffs([], { y: 2026, m: 12 }), { items: [], more: 0, total: 0, share: 0 });
  // A long list keeps the five biggest and says how many are left out.
  const many = bigOneOffs([...list, E('m1', '2026-12-03', 'Lamp', 'shopping', 12000), E('m2', '2026-12-04', 'Kettle', 'shopping', 11000)], { y: 2026, m: 12 });
  assert.equal(many.items.length, 5);
  assert.equal(many.more, 1);
  // On the 1st, one ordinary buy is not "big" just because it is all there is so far.
  const first = [...list.filter((e) => e.date < '2026-12-01'), E('x', '2026-11-15', 'Sofa', 'shopping', 90000), E('t', '2026-12-01', 'Taxi to airport', 'transport', 3200)];
  assert.deepEqual(bigOneOffs(first, { y: 2026, m: 12 }).items, []);
});

test('month recap: totals against budget and last month, top categories, bills and days', () => {
  const entries = [
    E('a', '2026-11-03', 'Lunch', 'food', 1000),
    E('b', '2026-11-10', 'Dinner', 'food', 2000),
    E('c', '2026-11-14', 'Hotpot', 'food', 3000),
    E('d', '2026-11-14', 'MRT', 'transport', 500),
    E('e', '2026-11-01', 'Rent', 'bills', 160000, { billId: 'r' }),
    E('f', '2026-11-02', 'Joint account', 'joint', 50000),
    E('g', '2026-10-05', 'Lunch', 'food', 4000),
    E('h', '2026-10-06', 'Taxi', 'transport', 2000),
    E('i', '2026-12-01', 'Lunch', 'food', 999),
  ];
  const r = monthRecap(entries, { y: 2026, m: 11 }, { budget: 10000, income: 300000, today: TODAY });
  assert.equal(r.flex, 6500);
  assert.equal(r.budgetLeft, 3500);
  assert.equal(r.prevFlex, 6000);
  assert.equal(Math.round(r.change * 1000), 83);
  assert.deepEqual(r.top.map((c) => [c.cat, c.cents]), [['food', 6000], ['transport', 500]]);
  assert.equal(Math.round(r.top[1].change * 100), -75);
  assert.deepEqual([r.rise.cat, r.rise.delta], ['food', 2000]);
  assert.deepEqual([r.bills, r.billCount, r.joint], [160000, 1, 50000]);
  assert.equal(Math.round(r.savings * 1000), 278);
  assert.deepEqual([r.busiest.date, r.busiest.cents], ['2026-11-14', 3500]);
  assert.equal(r.noSpendDays, 27);
  assert.equal(r.count, 6);
  assert.equal(monthRecap(entries, { y: 2026, m: 9 }, { budget: 10000, today: TODAY }), null, 'nothing logged: no recap');
});

test('repeating expenses: one a month, same amount, about the same day, still going', () => {
  const entries = [
    E('s1', '2026-10-05', 'Spotify', 'leisure', 1098), E('s2', '2026-11-06', 'Spotify', 'leisure', 1098), E('s3', '2026-12-05', 'Spotify', 'leisure', 1098),
    E('n1', '2026-11-10', 'Netflix', 'leisure', 1798), E('n2', '2026-12-10', 'Netflix', 'leisure', 1798),
    E('h1', '2026-11-12', 'Haircut', 'health', 1500), E('h2', '2026-12-12', 'Haircut', 'health', 1600),
    E('u1', '2026-11-20', 'Electricity', 'bills', 9000), E('u2', '2026-12-19', 'Electricity', 'bills', 12000),
    E('r1', '2026-11-01', 'Rent', 'bills', 160000, { billId: 'rent' }), E('r2', '2026-12-01', 'Rent', 'bills', 160000, { billId: 'rent' }),
    E('g1', '2026-09-01', 'Gym', 'health', 5000), E('g2', '2026-10-01', 'Gym', 'health', 5000),
    E('p1', '2026-11-08', 'Phone plan', 'bills', 3000), E('p2', '2026-12-08', 'Phone plan', 'bills', 3000),
    E('i1', '2026-10-02', 'Insurance', 'health', 3000), E('i2', '2026-11-28', 'Insurance', 'health', 3000), E('i3', '2026-12-15', 'Insurance', 'health', 3000),
  ];
  for (let d = 1; d <= 21; d++) entries.push(E(`k${d}`, `2026-12-${String(d).padStart(2, '0')}`, 'Kopi', 'food', 180));
  for (let d = 1; d <= 30; d++) entries.push(E(`kn${d}`, `2026-11-${String(d).padStart(2, '0')}`, 'Kopi', 'food', 180));
  const bills = [{ id: 'phone', name: 'Phone plan', cents: 3000, day: 8, freq: 'monthly', month: null }];
  const found = repeatingBills(entries, bills, TODAY);
  assert.deepEqual(found.map((x) => x.name), ['Electricity', 'Spotify', 'Netflix']);
  const sp = found.find((x) => x.name === 'Spotify');
  assert.deepEqual([sp.cents, sp.day, sp.months, sp.ids.length], [1098, 5, 3, 3]);
  assert.equal(found[0].cents, 12000, 'the latest amount for a bill that varies');
  assert.deepEqual(repeatingBills(entries, bills, TODAY, ['netflix', 'electricity']).map((x) => x.name), ['Spotify']);
});

test('repeatingBills: a long-running one brings its whole history, not just the last six months', () => {
  const months = [[2026, 3], [2026, 4], [2026, 5], [2026, 6], [2026, 7], [2026, 8], [2026, 9], [2026, 10], [2026, 11], [2026, 12]];
  const entries = months.map(([y, m], i) => E(`s${i}`, `${y}-${String(m).padStart(2, '0')}-05`, 'Spotify', 'leisure', i < 3 ? 990 : 1098));
  const [sg] = repeatingBills(entries, [], new Date(2026, 11, 21));
  assert.equal(sg.months, 10);
  assert.deepEqual([...sg.ids].sort(), entries.map((e) => e.id).sort());
});

test('monthRecap: days before the very first entry are not no-spend days', () => {
  const entries = [E('a', '2026-11-21', 'Lunch', 'food', 1000), E('b', '2026-11-25', 'Lunch', 'food', 1000)];
  const r = monthRecap(entries, { y: 2026, m: 11 }, { today: new Date(2026, 11, 21) });
  assert.deepEqual([r.noSpendDays, r.trackedDays], [8, 10]);
});

test('amounts: only what can be read one way', () => {
  const ok = { '12.': 1200, '.5': 50, '1,234,567.80': 123456780, '1.234,50': 123450, '12 SGD': 1200, 'sgd12.50': 1250, '$5': 500, '12.5000': 1250, '999999999': 99999999900 };
  for (const [raw, cents] of Object.entries(ok)) assert.equal(parseAmount(raw), cents, raw);
  const no = { '1,2,3': 'format', '12,34,567': 'format', '1.2.3': 'format', '1,23,456': 'format', 'x2': 'format', 'kopi1.80': 'format', '-5': 'format', '12.345': 'decimals', '12.500': 'decimals', '1.234': 'decimals', '0.00': 'zero', '': 'empty', 'US$5': 'currency', '¥1200': 'currency', '€5': 'currency', 'RM12': 'currency', '9999999999999999': 'large' };
  for (const [raw, error] of Object.entries(no)) assert.equal(readAmount(raw).error, error, raw);
  assert.equal(parseAmount('$5', 2, 'MYR'), null, 'a dollar sign in a ringgit ledger is another currency');
  assert.equal(parseAmount('rm5', 2, 'MYR'), 500);
  assert.equal(parseAmount('1.250.000', 0, 'IDR'), 125000000);
  assert.match(amountProblem('12.345'), /two decimals/);
  assert.match(amountProblem('€5'), /S\$ \(SGD\)/);
});

test('quick add never joins or guesses digits', () => {
  const q = (t, code = 'SGD') => parseQuick(t, engine, code === 'IDR' ? 0 : 2, code);
  const reads = [
    ['kopi1.80', 180, 'Kopi'], ['kopi$2', 200, 'Kopi'], ['7 eleven 5.60', 560, '7 eleven'], ['7 eleven 5', 500, '7 eleven'], ['5 7 eleven', 500, '7 eleven'],
    ['forever 21 39.90', 3990, 'Forever 21'], ['2 kopi 3.60', 360, '2 kopi'], ['kopi x2 3.60', 360, 'Kopi x2'], ['m1 45', 4500, 'M1'], ['7-eleven 4', 400, '7-eleven'],
    ['rent 1,600', 160000, 'Rent'], ['sgd 12 lunch', 1200, 'Lunch'], ['lunch 12 sgd', 1200, 'Lunch'], ['laptop 1,899.00', 189900, 'Laptop'], ['kopi 1,80', 180, 'Kopi'], ['500ml milk 3', 300, '500ml milk'],
  ];
  for (const [t, cents, note] of reads) assert.deepEqual([q(t).cents, q(t).note, q(t).problem], [cents, note, ''], t);
  const asks = { 'kopi 1,2,3': /"1,2,3" isn't an amount/, '7 Eleven': /^$/, 'microsoft 365': /^$/, 'kopi2': /space before the amount/, 'ramen ¥1200': /S\$ \(SGD\)/, 'ramen 1200 jpy': /S\$ \(SGD\)/, 'usd 12 lunch': /S\$ \(SGD\)/, 'cable 12.345': /two decimals/, 'hotel USD120 2 nights': /S\$ \(SGD\)/, 'ramen ¥1200 2': /S\$ \(SGD\)/, 'lunch 1,2,3 4': /isn't an amount/, 'kopi 1.80 2.50': /Two amounts/ };
  for (const [t, why] of Object.entries(asks)) {
    assert.equal(q(t).cents, null, t);
    assert.match(q(t).problem, why, t);
  }
  assert.equal(q('7 Eleven').note, '7 Eleven', 'the name stays whole');
  assert.equal(q('bakso 125.000', 'IDR').cents, 12500000);
  assert.deepEqual([q('kopi 1.80 yesterday #transport').cat, q('kopi 1.80 yesterday #transport').when], ['transport', 'yesterday']);
  const own = learnCategories([{ date: '2026-12-01', created: 1, cents: 1, note: 'Gate 88', cat: 'leisure' }]);
  assert.deepEqual([parseQuick('12 gate 88', own).cents, parseQuick('12 gate 88', own).note], [1200, 'Gate 88'], 'a name from your own entries');
});

test('a smooth line goes through every amount and never past one', () => {
  const at = ([a, b, c, d], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t ** 2 * c[k] + t ** 3 * d[k]);
  for (const ys of [[0, 0, 5, 5, 90, 91, 91, 400], [400, 10, 10, 0], [3, 8], [0, 100, 0, 100, 100, 0]]) {
    const pts = ys.map((y, i) => [i * 10, y]);
    const line = curve(pts);
    assert.equal(line.length, pts.length - 1);
    line.forEach((piece, i) => {
      assert.deepEqual([piece[0], piece[3]], [pts[i], pts[i + 1]]);
      const [lo, hi] = [ys[i], ys[i + 1]].sort((a, b) => a - b);
      let x0 = -1;
      for (let t = 0; t <= 1; t += 0.05) {
        const [x, y] = at(piece, t);
        assert.ok(y >= lo - 1e-9 && y <= hi + 1e-9, `${y} is between ${lo} and ${hi}`);
        assert.ok(x > x0, 'and always further to the right');
        x0 = x;
      }
    });
    assert.deepEqual(backwards(line)[0][0], pts.at(-1));
    assert.deepEqual(backwards(backwards(line)), line);
  }
  assert.deepEqual(curve([[0, 1]]), []);
  assert.equal(pathOf([]), '');
  assert.equal(pathOf(curve([[0, 0], [30, 30]])), 'M0.0,0.0C10.0,10.0 20.0,20.0 30.0,30.0');
  assert.match(pathOf(curve([[0, 0], [30, 30]]), 'L'), /^L0\.0,0\.0C/);
});
