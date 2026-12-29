// The log field beyond "kopi 1.80": sums, refunds that come off the purchase, and "can I afford it?". The rules first,
// then on a phone-sized screen. Run: node --test tests/*.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { billStatuses } from '../js/domain/bills.js';
import { learnCategories } from '../js/domain/categorize.js';
import { sanitize } from '../js/domain/records.js';
import { afford, askLater, dueNow, notAsked, readWaiting } from '../js/domain/afford.js';
import { dashboard } from '../js/domain/insights.js';
import { hintFor, parseQuick } from '../js/domain/quick-entry.js';
import { correctAmount, purchasesFor, takeBack } from '../js/domain/refunds.js';
import { emptySeed, launch, ledger, openApp, serve, still } from './helpers.mjs';

const engine = learnCategories([]);
const NOW = new Date(2026, 11, 21);
const TODAY = '2026-12-21';
const E = (id, date, note, cat, cents, extra = {}) => ({ id, created: 0, date, note, cat, cents, ...extra });

// ---- Refunds: the rules ----
test('refund: the word is what makes it one, and it is not part of the name', () => {
  for (const [t, cents, note] of [['refund uniqlo 39.90', 3990, 'Uniqlo'], ['uniqlo refund 39.90', 3990, 'Uniqlo'], ['Refunded 39.90 uniqlo jeans', 3990, 'Uniqlo jeans'], ['refund dinner 120/4', 3000, 'Dinner'], ['refund uniqlo', null, 'Uniqlo'], ['refund 39.90', 3990, '']]) {
    const p = parseQuick(t, engine);
    assert.deepEqual([p.refund, p.cents, p.note, p.problem], [true, cents, note, ''], t);
  }
  for (const t of ['uniqlo 39.90', 'refundable deposit 50', 'kopi 1.80']) assert.equal(parseQuick(t, engine).refund, false, t);
  // Money back written with a minus isn't spending, and how to log it is said.
  for (const t of ['uniqlo -39.90', 'uniqlo -S$39.90', '-39.90']) {
    const p = parseQuick(t, engine);
    assert.deepEqual([p.cents, p.refund], [null, false], t);
    assert.match(p.problem, /"refund uniqlo 39\.90"/, t);
  }
});
test('refund: the purchase is found by its amount and name, and has to have that much in it', () => {
  const list = [
    E('a', '2026-12-03', 'Uniqlo', 'shopping', 3990), E('b', '2026-12-12', 'Uniqlo', 'shopping', 5990), E('c', '2026-11-20', 'Uniqlo jeans', 'shopping', 9990),
    E('d', '2026-12-20', 'Kopi', 'food', 180), E('later', '2026-12-30', 'Uniqlo', 'shopping', 3990), E('e', '2026-12-20', 'Kopi', 'food', 180, { created: 5 }),
  ];
  const ids = (note, cents) => purchasesFor(list, { note, cents }, TODAY).list.map((e) => e.id);
  assert.deepEqual(ids('Uniqlo', 3990), ['a', 'b', 'c'], 'the same amount first');
  assert.deepEqual(ids('Uniqlo', 2000), ['b', 'a', 'c'], 'then the latest of that name, then names with the word in them');
  assert.deepEqual(ids('uniqlo jeans', 2000), ['c', 'b', 'a'], 'and shorter names of it last');
  assert.deepEqual(ids('Uniqlo', null), ['b', 'a', 'c'], 'no amount yet');
  assert.deepEqual(ids('Kopi', 180), ['e', 'd'], 'the one logged last');
  assert.deepEqual(ids('', 3990), ['a'], 'an amount alone has to be exact');
  assert.deepEqual(ids('', null), []);
  assert.deepEqual(purchasesFor(list, { note: 'Zara', cents: 3990 }, TODAY), { list: [], most: null });
  assert.deepEqual(purchasesFor(list, { note: 'Uniqlo', cents: 20000 }, TODAY), { list: [], most: list[2] }, 'too much for any of them');
});
test('refund: what came back is kept on the purchase, and one that came back whole goes', () => {
  const list = [E('a', '2026-12-12', 'Uniqlo', 'shopping', 5990), E('b', '2026-12-12', 'Kopi', 'food', 180)];
  const part = takeBack(list, [], 'a', 3990, TODAY);
  assert.deepEqual(part, [{ ...list[0], cents: 2000, back: 3990 }, list[1]]);
  assert.deepEqual(takeBack(part, [], 'a', 500, TODAY)[0], { ...list[0], cents: 1500, back: 4490 }, 'a second time');
  assert.deepEqual(takeBack(part, [], 'a', 2000, TODAY), [list[1]]);
  assert.equal(list[0].cents, 5990, 'the list it was given stays as it was, for Undo');
  // It survives saving and a backup, and nonsense doesn't.
  assert.equal(sanitize(part)[0].back, 3990);
  for (const back of [0, -5, 'x', 1.5, null]) assert.equal('back' in sanitize([{ ...list[0], back }])[0], false, String(back));
});
test('refund: what it cost stays when the amount is corrected by hand', () => {
  const part = () => E('a', '2026-12-12', 'Uniqlo', 'shopping', 2000, { back: 3990 });
  assert.deepEqual(correctAmount(part(), 3000), { ...part(), cents: 3000, back: 2990 }, 'less of it came back');
  assert.deepEqual(correctAmount(part(), 1000), { ...part(), cents: 1000, back: 4990 }, 'more of it');
  for (const cents of [5990, 7000]) assert.deepEqual(correctAmount(part(), cents), E('a', '2026-12-12', 'Uniqlo', 'shopping', cents), 'nothing came back after all');
  assert.deepEqual(correctAmount(E('b', '2026-12-12', 'Kopi', 'food', 180), 170), E('b', '2026-12-12', 'Kopi', 'food', 170), 'any other entry is just corrected');
});
test('refund: a bill that was paid stays paid when part of it comes back', () => {
  const bill = { id: 'm', created: 0, name: 'Mobile plan', cents: 4200, day: 3, freq: 'monthly', month: null };
  const of = (list, now = NOW) => billStatuses([bill], list, now)[0];
  const pay = (id, cents, extra) => E(id, '2026-12-03', 'Mobile plan', 'bills', cents, extra);
  const linked = { billId: 'm', billFor: '2026-12' };
  for (const list of [[pay('a', 4200, linked)], [pay('a', 4200, { ...linked, settles: true })], [pay('a', 2200, linked), pay('b', 2000, linked)], [pay('a', 4200)]]) {
    assert.equal(of(list).status, 'paid');
    const after = takeBack(list, [bill], 'a', 1000, TODAY);
    assert.deepEqual([of(after).status, of(after).paidCents], ['paid', 3200], JSON.stringify(list));
  }
  // Also when it was paid ahead: January's, in December.
  const ahead = takeBack([pay('a', 4200, { billId: 'm', billFor: '2027-01' })], [bill], 'a', 1000, TODAY);
  assert.equal(of(ahead, new Date(2027, 0, 4)).status, 'paid');
  // All of it back: not paid any more. Only part paid before: still only part paid.
  assert.equal(of(takeBack([pay('a', 4200, linked)], [bill], 'a', 4200, TODAY)).status, 'overdue');
  const some = takeBack([pay('a', 3000, linked)], [bill], 'a', 1000, TODAY);
  assert.deepEqual([of(some).paid, of(some).left], [false, 2200]);
});

// ---- "jacket 120?": would it fit in the month ----
test('a question mark, or "can I afford", asks instead of logging', () => {
  const asks = (t) => {
    const p = parseQuick(t);
    return [p.ask, p.cents, p.note];
  };
  for (const [typed, ...want] of [
    ['jacket 120?', true, 12000, 'Jacket'],
    ['jacket 120 ?', true, 12000, 'Jacket'],
    ['jacket 120??', true, 12000, 'Jacket'],
    ['jacket 120？', true, 12000, 'Jacket'],
    ['120? jacket', true, 12000, 'Jacket'],
    ['can i afford a jacket for 120', true, 12000, 'Jacket'],
    ['Can I buy the new jacket at s$120?', true, 12000, 'New jacket'],
    ['should i get airpods 299', true, 29900, 'Airpods'],
    ['dinner 120/4?', true, 3000, 'Dinner'],
    ['jacket 120 #travel?', true, 12000, 'Jacket'],
    ['jacket?', true, null, 'Jacket'],
    // Not a question: a name with a question mark in it, and words that only begin like one.
    ['misc? 20', false, 2000, 'Misc?'],
    ['canteen lunch 5', false, 500, 'Canteen lunch'],
    ['jacket for 120', false, 12000, 'Jacket for'],
  ]) assert.deepEqual(asks(typed), want, typed);
  const back = parseQuick('refund uniqlo 39.90?');
  assert.deepEqual([back.refund, back.ask, back.cents, back.note], [true, false, 3990, 'Uniqlo'], 'money back is never a question');
});

// The month as it stands on a day in December: what was spent, and a budget when there is one.
const monthAt = (day, rows, budget = null) => {
  const entries = rows.map(([date, cents, cat = 'food', note = 'Lunch'], i) => ({ id: `m${i}`, created: i, date, note, cat, cents }));
  return { entries, ds: dashboard({ entries, bills: [], budget, income: null, today: new Date(2026, 11, day, 12) }) };
};
const jacket = { cents: 12000, cat: 'shopping' };
test('with a budget: what it leaves, and what that is a day for the days left', () => {
  const { ds, entries } = monthAt(22, [['2026-12-05', 220100]], 250000);
  assert.deepEqual(afford(ds, jacket, entries), { kind: 'leaves', left: 17900, days: 10, now: 2990, then: 1790, limit: null });
  // Spent today counts too, and so does what is logged for later this month.
  const more = monthAt(22, [['2026-12-05', 200000], ['2026-12-22', 10100], ['2026-12-28', 10000]], 250000);
  assert.deepEqual(afford(more.ds, jacket, more.entries), { kind: 'leaves', left: 17900, days: 10, now: 2990, then: 1790, limit: null });
  const last = monthAt(31, [['2026-12-05', 220100]], 250000);
  assert.deepEqual(afford(last.ds, jacket, last.entries), { kind: 'leaves', left: 17900, days: 1, now: 29900, then: 17900, limit: null });
  // To the cent: exactly what is left still fits.
  assert.equal(afford(ds, { cents: 29900, cat: 'shopping' }, entries).left, 0);
});
test('more than what is left, or a month that is over already, says by how much', () => {
  const { ds, entries } = monthAt(22, [['2026-12-05', 242100]], 250000);
  assert.deepEqual(afford(ds, jacket, entries), { kind: 'short', left: 7900, over: 4100, limit: null });
  const over = monthAt(22, [['2026-12-05', 253500]], 250000);
  assert.deepEqual(afford(over.ds, jacket, over.entries), { kind: 'over', over: 3500, then: 15500, limit: null });
});
test('without a budget it goes by the months: this one with it, and all of the last one', () => {
  const { ds, entries } = monthAt(22, [['2026-11-03', 100000], ['2026-11-29', 87600], ['2026-11-01', 160000, 'bills', 'Rent'], ['2026-12-05', 220100]]);
  assert.deepEqual(afford(ds, jacket, entries), { kind: 'no-budget', then: 232100, last: 187600, limit: null });
});
test('bills and the joint account are outside the everyday budget', () => {
  const { ds, entries } = monthAt(22, [['2026-12-05', 220100]], 250000);
  assert.deepEqual(afford(ds, { cents: 5000, cat: 'bills' }, entries), { kind: 'apart', left: 29900, limit: null });
  assert.deepEqual(afford(ds, { cents: 5000, cat: 'joint' }, entries), { kind: 'apart', left: 29900, limit: null });
});
test("a category's own limit has a say as well", () => {
  const { ds, entries } = monthAt(22, [['2026-12-05', 12100, 'shopping', 'Uniqlo'], ['2026-11-05', 99900, 'shopping', 'Uniqlo']], 250000);
  assert.deepEqual(afford(ds, jacket, entries, { shopping: 20000 }).limit, { limit: 20000, over: 4100, already: false });
  assert.deepEqual(afford(ds, jacket, entries, { shopping: 12000 }).limit, { limit: 12000, over: 12100, already: true });
  assert.equal(afford(ds, jacket, entries, { shopping: 24100 }).limit, null, 'just inside it');
  assert.equal(afford(ds, jacket, entries, { food: 100 }).limit, null, 'the limit of another one');
});

test('asking again: kept for a week, one of a name, and never about something bought since', () => {
  const item = { note: 'Jacket', cents: 12000, cat: 'shopping' };
  let list = askLater([], item, 'SGD', '2026-12-22');
  assert.deepEqual(list, [{ ...item, code: 'SGD', asked: '2026-12-22', again: '2026-12-29' }]);
  assert.equal(dueNow(list, [], 'SGD', '2026-12-28'), null);
  assert.equal(dueNow(list, [], 'SGD', '2026-12-29').note, 'Jacket');
  assert.equal(dueNow(list, [], 'SGD', '2027-02-01').note, 'Jacket', 'and it waits until it is answered');
  assert.equal(dueNow(list, [], 'USD', '2026-12-29'), null, 'an amount in another currency is not converted');
  const bought = (date, note) => [E('b', date, note, 11900, 'shopping')];
  assert.equal(dueNow(list, bought('2026-12-24', 'jacket'), 'SGD', '2026-12-29'), null, 'bought since');
  assert.equal(dueNow(list, bought('2026-12-21', 'Jacket'), 'SGD', '2026-12-29').note, 'Jacket', 'an older one is another one');
  // Asked again: the new price and day take the place of the old ones.
  list = askLater([...list, { ...item, note: 'Lamp', code: 'SGD', asked: '2026-12-01', again: '2026-12-08' }], { ...item, note: 'jacket', cents: 9900 }, 'SGD', '2026-12-24');
  assert.deepEqual(list.map((w) => [w.note, w.cents, w.again]), [['Lamp', 12000, '2026-12-08'], ['jacket', 9900, '2026-12-31']]);
  assert.equal(dueNow(list, [], 'SGD', '2026-12-31').note, 'Lamp', 'the one that has waited longest comes first');
  // It never grows without end.
  for (let i = 0; i < 40; i += 1) list = askLater(list, { ...item, note: `Thing ${i}` }, 'SGD', '2026-12-24');
  assert.deepEqual([list.length, list.at(-1).note], [20, 'Thing 39']);
  assert.deepEqual(notAsked(list, 'THING 39').map((w) => w.note).slice(-1), ['Thing 38'], 'answered: off the list');
  // Put off once more, it still knows when it was first asked.
  assert.deepEqual(askLater([], { ...item, asked: '2026-12-22' }, 'SGD', '2026-12-29')[0], { ...item, code: 'SGD', asked: '2026-12-22', again: '2027-01-05' });
});
test('what is waiting is checked when it is read back', () => {
  const good = { note: 'Jacket', cents: 12000, cat: 'shopping', code: 'SGD', asked: '2026-12-22', again: '2026-12-29' };
  const bad = [null, 'x', { ...good, note: '' }, { ...good, note: 5 }, { ...good, cents: 0 }, { ...good, cents: 1.5 }, { ...good, cents: '120' }, { ...good, cat: 'nope' }, { ...good, cat: 'constructor' }, { ...good, code: 'XXX' }, { ...good, code: 'toString' }, { ...good, asked: '2026-13-01' }, { ...good, again: 'soon' }];
  assert.deepEqual(readWaiting([...bad, { ...good, extra: 1 }]), [good]);
  for (const x of [undefined, null, {}, 'x', 5]) assert.deepEqual(readWaiting(x), []);
});

test('the examples in the empty field can all be typed as they stand', () => {
  const all = [...new Set(Array.from({ length: 31 }, (_, i) => hintFor(i)))];
  assert.equal(hintFor(0), 'e.g. kopi 1.80', 'the plain one comes first');
  const kinds = { asks: 0, back: 0, sums: 0 };
  for (const hint of all) {
    assert.match(hint, /^e\.g\. /);
    const p = parseQuick(hint.slice(5));
    assert.ok(p.cents > 0 && p.note && !p.problem, hint);
    kinds.asks += p.ask ? 1 : 0;
    kinds.back += p.refund ? 1 : 0;
    kinds.sums += p.sum ? 1 : 0;
  }
  assert.ok(kinds.asks && kinds.back && kinds.sums >= 3, 'each thing it can do is among them');
  // On a small phone only the short ones.
  for (let i = 0; i < 31; i += 1) assert.ok(hintFor(i, true).length <= 19, hintFor(i, true));
});

// ---- On screen ----
let srv;
let browser;
before(async () => {
  srv = await serve();
  browser = await launch();
});
after(async () => {
  await browser.close();
  srv.server.close();
});
const DEC22 = new Date('2026-12-22T12:22:00+08:00');
// The entries as [date, note, category, cents], a budget and bills when given.
const seedOf = (rows, { budget = null, limits = {}, bills = [], prefs = null } = {}) => ({
  ...emptySeed(),
  'pocket-ledger:expenses': JSON.stringify(rows.map(([date, note, cat, cents, extra], i) => ({ id: `e${i + 1}`, created: i + 1, date, note, cat, cents, ...extra }))),
  'pocket-ledger:settings': JSON.stringify({ budget, income: null, limits }),
  'pocket-ledger:bills': JSON.stringify(bills),
  ...(prefs ? { 'pocket-ledger:prefs': JSON.stringify(prefs) } : {}),
});
const SHOPS = [['2026-11-20', 'Uniqlo jeans', 'shopping', 9990], ['2026-12-03', 'Uniqlo', 'shopping', 3990], ['2026-12-12', 'Uniqlo', 'shopping', 5990], ['2026-12-20', 'Lunch', 'food', 650]];
async function withApp(opts, fn) {
  const { ctx, page } = await openApp(browser, srv.url, { now: DEC22, seed: seedOf(SHOPS), ...opts });
  try {
    await fn(page, ctx);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ').trim();
const type = (page, t) => page.locator('#quickInput').fill(t);
const add = (page) => page.locator('#quickAdd').tap();
const saved = async (page) => (await ledger(page)).expenses.map((e) => [e.note, e.cents, e.cat, e.back || 0]);

describe('the log field on screen', { concurrency: 3 }, () => {
test('every example fits in the empty field, on every phone', async () => {
  // 380 is the narrowest that gets the long ones.
  for (const width of [320, 380, 402]) {
    await withApp({ width }, async (page) => {
      const { room, wide } = await page.locator('#quickInput').evaluate((el, list) => {
        const c = document.createElement('canvas').getContext('2d');
        const [box, ph] = [getComputedStyle(el), getComputedStyle(el, '::placeholder')];
        c.font = `${ph.fontWeight} ${ph.fontSize} ${ph.fontFamily}`;
        const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((s, k) => s + parseFloat(box[k]), 0);
        return { room: el.getBoundingClientRect().width - sides, wide: list.map((t) => [t, c.measureText(t).width]) };
      }, Array.from({ length: 9 }, (_, i) => hintFor(i, width < 380)));
      for (const [t, w] of wide) assert.ok(w > 0 && w <= room - 1, `${width}: "${t}" is ${w} wide, there is ${room}`);
    });
  }
});
test('a sum shows what it comes to and how, and is logged as one amount', async () => {
  await withApp({}, async (page) => {
    await type(page, 'dinner 120/4');
    assert.deepEqual([await text(page, '#qpAmount'), await text(page, '#qpNote'), await text(page, '#qpSum')], ['S$30.00', 'Dinner', '120 ÷ 4']);
    await type(page, 'dinner 50++');
    assert.deepEqual([await text(page, '#qpAmount'), await text(page, '#qpSum')], ['S$59.95', '50++ (10% service, 9% GST)']);
    await type(page, 'dinner 50');
    assert.ok(await page.locator('#qpSum').isHidden(), 'nothing to explain');
    await type(page, 'dinner 120/4');
    await add(page);
    assert.deepEqual((await saved(page)).at(-1), ['Dinner', 3000, 'food', 0]);
    assert.match(await text(page, '#quickDoneText'), /^Logged Dinner, S\$30\.00 in Food\.$/);
  });
});
test('a sum that can be read two ways is not logged, and says what to write', async () => {
  await withApp({}, async (page) => {
    await type(page, 'lunch 20 + 15 / 2');
    assert.equal(await text(page, '#qpAmount'), 'Check the amount');
    await add(page);
    assert.match(await text(page, '#quickError'), /can be read two ways.*"20 \+ 15 split 2"/);
    assert.equal((await saved(page)).length, 4);
  });
});
test('a refund shows the purchase it comes off, takes it off there, and can be undone', async () => {
  await withApp({}, async (page) => {
    const before = (await ledger(page)).expenses;
    await type(page, 'refund uniqlo 20');
    assert.deepEqual([await text(page, '#qpAmount'), await text(page, '#qpNote'), await text(page, '#qpSum'), await text(page, '#qpFrom')], ['S$20.00 back', 'Uniqlo', 'S$59.90 becomes S$39.90', 'Sat 12 Dec, S$59.90']);
    assert.ok(await page.locator('#qpCat').isHidden() && await page.locator('#qpDate').isHidden(), 'its category and day are the purchase\'s');
    assert.match(await page.locator('#quickAdd').getAttribute('aria-label'), /^Take S\$20\.00 off Uniqlo/);
    await add(page);
    assert.deepEqual(await saved(page), [['Uniqlo jeans', 9990, 'shopping', 0], ['Uniqlo', 3990, 'shopping', 0], ['Uniqlo', 3990, 'shopping', 2000], ['Lunch', 650, 'food', 0]]);
    assert.match(await text(page, '#quickDoneText'), /^Took S\$20\.00 off Uniqlo, Sat 12 Dec\. It's S\$39\.90 now\.$/);
    assert.equal(await page.locator('#quickAdd').getAttribute('aria-label'), 'Add expense', 'and it is a + again');
    await page.locator('#quickUndo').tap();
    assert.deepEqual((await ledger(page)).expenses, before, 'exactly as it was');
  });
});
test('a refund of the whole price takes the entry off, from the purchase that was picked', async () => {
  await withApp({}, async (page) => {
    const before = (await ledger(page)).expenses;
    await type(page, 'refund uniqlo 39.90');
    assert.deepEqual([await text(page, '#qpFrom'), await text(page, '#qpSum')], ['Thu 3 Dec, S$39.90', 'All of it, so the entry is removed']);
    // Another one of that name.
    await page.locator('#qpFrom').tap();
    assert.deepEqual((await page.locator('#qpFroms button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['Thu 3 Dec, S$39.90', 'Sat 12 Dec, S$59.90', 'Uniqlo jeans, Fri 20 Nov, S$99.90']);
    assert.equal(await page.locator('#qpFroms button').first().getAttribute('aria-pressed'), 'true');
    await page.locator('#qpFroms button').nth(1).tap();
    assert.deepEqual([await text(page, '#qpFrom'), await text(page, '#qpSum')], ['Sat 12 Dec, S$59.90', 'S$59.90 becomes S$20.00']);
    assert.ok(await page.locator('#qpFroms').isHidden());
    // It holds while the amount is changed, and not for another name.
    await type(page, 'refund uniqlo 59.90');
    assert.equal(await text(page, '#qpSum'), 'All of it, so the entry is removed');
    await add(page);
    assert.deepEqual((await saved(page)).map(([n, c]) => [n, c]), [['Uniqlo jeans', 9990], ['Uniqlo', 3990], ['Lunch', 650]]);
    assert.match(await text(page, '#quickDoneText'), /^Removed Uniqlo, Sat 12 Dec: all S\$59\.90 came back\.$/);
    await page.locator('#quickUndo').tap();
    assert.deepEqual((await ledger(page)).expenses.sort((a, b) => a.created - b.created), before);
  });
});
test('a refund with nothing to come off changes nothing, and says why', async () => {
  const none = async (page, t, shown, said) => {
    await type(page, t);
    assert.match(await text(page, '#qpSum'), shown, t);
    assert.ok(await page.locator('#qpFrom').isHidden(), t);
    await add(page);
    assert.match(await text(page, '#quickError'), said, t);
  };
  await withApp({}, async (page) => {
    await none(page, 'refund zara 39.90', /^No purchase called "Zara" here$/, /No purchase called "Zara" here.*If you paid this, leave out the word refund\./);
    await none(page, 'refund uniqlo 120', /^The biggest one was S\$99\.90$/, /S\$120\.00 is more than any Uniqlo purchase here\./);
    await none(page, 'refund 12.34', /^No purchase of exactly S\$12\.34 here$/, /Add what it was/);
    await type(page, 'refund uniqlo');
    assert.deepEqual([await text(page, '#qpAmount'), await text(page, '#qpFrom')], ['Add an amount', 'Sat 12 Dec, S$59.90'], 'the purchase shows before the amount is there');
    await add(page);
    assert.match(await text(page, '#quickError'), /How much came back\?/);
    assert.equal((await saved(page)).length, 4);
  });
  // The examples aren't anybody's purchases.
  await withApp({ seed: null }, async (page) => {
    await none(page, 'refund uniqlo 39.90', /^Nothing of yours is logged yet$/, /Nothing of yours is logged yet/);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger')), null, 'and the examples stay');
  });
});
test('what a refund comes off fits a small phone, however long its name', async () => {
  const long = ['Uniqlo winter jacket with a hood and removable lining for the trip to Hokkaido', 'Uniqlo jacketwithanamewithoutanyspaceinitatallwhichcannotwraponitsownwhatever'];
  const rows = [['2026-12-19', 'Uniqlo', 'shopping', 5990], ['2026-12-20', long[0], 'shopping', 25900], ['2026-12-21', long[1], 'shopping', 9900]];
  await withApp({ width: 320, seed: seedOf(rows) }, async (page) => {
    // What sticks out of the card, or out of its own button.
    const wide = () => page.evaluate(() => [...document.querySelectorAll('#quickPreview, #quickPreview button, #qpFroms button')].filter((e) => e.offsetWidth && (e.getBoundingClientRect().right > innerWidth - 16 || e.scrollWidth > e.clientWidth)).map((e) => e.innerText));
    await type(page, 'refund uniqlo 20');
    await page.locator('#qpFrom').tap();
    await still(page);
    const shown = await page.locator('#qpFroms button').allInnerTexts();
    assert.equal(shown.length, 3);
    assert.ok(long.every((n) => shown.some((t) => t.includes(n))), 'the long ones are among them');
    assert.deepEqual(await wide(), []);
    for (const t of ['refund uniqlo winter 20', 'refund jacketwithanamewithoutanyspaceinitatallwhichcannotwraponitsownwhatever 20', 'refund jacketwithanamewithoutanyspaceinitatallwhichcannotwraponitsownwhateverelse 20', 'refund uniqlo 2000']) {
      await type(page, t);
      await still(page);
      assert.deepEqual(await wide(), [], t);
    }
  });
});
test('of many purchases the likeliest six are offered, and the one that was picked stays among them', async () => {
  const rows = Array.from({ length: 9 }, (_, i) => [`2026-12-${String(i + 1).padStart(2, '0')}`, 'Uniqlo', 'shopping', 5000 + i]);
  await withApp({ seed: seedOf(rows) }, async (page) => {
    await type(page, 'refund uniqlo 20');
    await page.locator('#qpFrom').tap();
    const last = page.locator('#qpFroms button').last();
    const picked = await last.getAttribute('data-from');
    await last.tap();
    await type(page, 'refund uniqlo 50'); // the one of exactly S$50.00 now comes first, and this one seventh
    await page.locator('#qpFrom').tap();
    assert.equal(await page.locator('#qpFroms button').count(), 6);
    assert.deepEqual(await page.locator('#qpFroms button[aria-pressed="true"]').evaluateAll((all) => all.map((b) => b.dataset.from)), [picked]);
  });
});
test('an entry says what came back, in the list and in its sheet, also after an edit', async () => {
  const rows = [['2026-12-12', 'Uniqlo', 'shopping', 2000, { back: 3990 }], ['2026-12-20', 'Lunch', 'food', 650]];
  await withApp({ seed: seedOf(rows) }, async (page) => {
    await page.locator('#tabMonth').tap();
    const row = page.locator('#ledger .entry', { hasText: 'Uniqlo' });
    assert.match(await row.innerText(), /S\$39\.90 back/);
    assert.match(await row.getAttribute('aria-label'), /S\$20\.00, S\$39\.90 came back\. Edit$/);
    await row.tap();
    await still(page);
    assert.equal(await text(page, '#eBackNote'), 'S$39.90 of it came back. It was S$59.90.');
    await page.locator('#eNote').fill('Uniqlo shirt');
    await page.locator('#entryForm button[type="submit"]').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden);
    assert.deepEqual((await saved(page))[0], ['Uniqlo shirt', 2000, 'shopping', 3990]);
    // Put back to its full price by hand: nothing came back after all.
    await row.tap();
    await still(page);
    await page.locator('#eAmount').fill('59.90');
    await page.locator('#entryForm button[type="submit"]').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden);
    assert.deepEqual((await saved(page))[0], ['Uniqlo shirt', 5990, 'shopping', 0]);
    assert.doesNotMatch(await row.innerText(), /back/);
    await page.locator('.entry', { hasText: 'Lunch' }).tap();
    assert.ok(await page.locator('#eBackNote').isHidden());
  });
});
// S$299 left of S$2,500 on the 22nd, with ten days to go.
const MONTH = [['2026-11-05', 'Groceries run', 'groceries', 187600], ['2026-12-05', 'Groceries run', 'groceries', 220100]];
const WAITS = { note: 'Jacket', cents: 12000, cat: 'shopping', code: 'SGD', asked: '2026-12-22', again: '2026-12-29' };
const DEC29 = new Date('2026-12-29T09:00:00+08:00');
const waiting = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('pocket-ledger:prefs') || '{}').waiting || []));
const answer = async (page, t) => {
  await type(page, t);
  return text(page, '#qpAnswer');
};
test('a question is answered and never logged, however it is sent', async () => {
  await withApp({ seed: seedOf(MONTH, { budget: 250000 }) }, async (page) => {
    await type(page, 'jacket 120');
    assert.ok(await page.locator('#qpAsk').isHidden());
    assert.equal(await answer(page, 'jacket 120?'), 'Leaves S$179 for 10 days, so S$18 a day instead of S$30.');
    assert.deepEqual([await text(page, '#qpAmount'), await text(page, '#qpNote'), await text(page, '#qpCatLabel')], ['S$120.00', 'Jacket', 'Shopping']);
    assert.ok(await page.locator('#qpDate').isHidden() && await page.locator('#qpGuess').isHidden());
    assert.equal(await page.locator('#quickAdd').getAttribute('aria-label'), 'Show the answer');
    await page.locator('#quickInput').press('Enter');
    await add(page);
    assert.deepEqual([(await saved(page)).length, await page.locator('#quickInput').inputValue(), await text(page, '#quickError')], [2, 'jacket 120?', '']);
    assert.ok(await page.locator('#qpAnswer').isVisible(), 'and the answer stays');
    // Without a price there is nothing to answer.
    await type(page, 'jacket?');
    assert.ok(await page.locator('#qpAsk').isHidden());
    await add(page);
    assert.equal(await text(page, '#quickError'), 'Add a price, like "jacket 120?".');
    assert.equal(await page.locator('#quickError').isVisible(), true);
    // The question mark gone, it is an entry again.
    await type(page, 'jacket 120');
    await add(page);
    assert.deepEqual((await saved(page)).at(-1), ['Jacket', 12000, 'shopping', 0]);
  });
});
test('the bar is what is left this month, and how much of it this takes', async () => {
  const bar = (page) => page.locator('#qpBar > *').evaluateAll((all) => all.map((el) => `${el.className || 'mark'} ${(el.style.cssText.match(/[\d.]+/) || [])[0]}`));
  await withApp({ seed: seedOf(MONTH, { budget: 250000 }) }, async (page) => {
    await type(page, 'jacket 119.60?');
    assert.deepEqual(await bar(page), ['is-this 40.00'], 'S$119.60 of S$299');
    await type(page, 'sofa 598?');
    assert.deepEqual(await bar(page), ['is-this 50.00', 'is-past 50.00', 'mark 50.00'], 'twice what is left: half of it fits');
    await type(page, 'netflix 20?');
    assert.deepEqual(await bar(page), []);
  });
  await withApp({ seed: seedOf(MONTH, { budget: 200000 }) }, async (page) => {
    await type(page, 'jacket 120?');
    assert.deepEqual(await bar(page), [], 'nothing is left to show');
  });
});
test('the answer in each kind of month', async () => {
  const said = async (seed, asked, now = DEC22) => withApp({ seed, now }, async (page) => {
    for (const [t, want] of asked) assert.equal(await answer(page, t), want, t);
  });
  await Promise.all([
    said(seedOf(MONTH, { budget: 250000, limits: { shopping: 10000, food: 5000 } }), [
      ['jacket 120?', 'Leaves S$179 for 10 days, so S$18 a day instead of S$30. It takes Shopping S$20 over its S$100 limit.'],
      ['kopi 1.80?', 'Leaves S$297 for 10 days, still about S$30 a day.'],
      ['concert 299?', 'Uses up all of the S$299 left this month.'],
      ['concert 295?', 'Leaves S$4 for 10 days, so less than S$1 a day instead of S$30.'],
      ['concert 299.20?', 'Uses up all of the S$299 left this month.'],
      ['sofa 340?', "That's S$41 more than the S$299 left this month. It takes Shopping S$240 over its S$100 limit."],
      ['netflix 20?', 'Bills are kept out of the everyday budget, so that stays at S$299 left.'],
      ['20 #joint?', 'The joint account is kept out of the everyday budget, so that stays at S$299 left.'],
    ]),
    said(seedOf(MONTH, { budget: 250000 }), [['jacket 120?', 'Leaves S$179 for today, the last day of the month.']], new Date('2026-12-31T09:00:00+08:00')),
    said(seedOf([...MONTH, ['2026-12-06', 'Sofa', 'shopping', 33400]], { budget: 250000, limits: { shopping: 30000 } }), [['jacket 120?', 'This month is already S$35 over its budget. With this it would be S$155. Shopping is already over its S$300 limit.']]),
    said(seedOf([...MONTH, ['2026-12-06', 'Sofa', 'shopping', 29900]], { budget: 250000 }), [['jacket 120?', "Nothing is left of this month's budget. This would put it S$120 over."]]),
  ]);
});
test('without a budget it holds the month against the last one, and setting a budget gives the real answer', async () => {
  await withApp({ seed: seedOf(MONTH) }, async (page) => {
    assert.equal(await answer(page, 'jacket 120?'), 'Makes this month S$2,321. All of last month was S$1,876. Set a budget to see what it would leave.');
    await page.locator('#qpAnswer button').tap();
    await still(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sBudget');
    await page.locator('#sBudget').fill('2500');
    await page.locator('#settingsForm button[type="submit"]').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden);
    assert.equal(await text(page, '#qpAnswer'), 'Leaves S$179 for 10 days, so S$18 a day instead of S$30.');
  });
  await withApp({ seed: seedOf(MONTH.slice(1)) }, async (page) => {
    assert.equal(await answer(page, 'jacket 120?'), 'Makes this month S$2,321. Set a budget to see what it would leave.');
  });
});
test('log it: an entry like any other. Drop it: nothing is left of it', async () => {
  await withApp({ seed: seedOf(MONTH, { budget: 250000 }) }, async (page) => {
    await type(page, 'jacket 120?');
    await page.locator('#qpDrop').tap();
    assert.deepEqual([await page.locator('#quickInput').inputValue(), await page.locator('#quickPreview').isHidden(), (await saved(page)).length], ['', true, 2]);
    await type(page, 'jacket 120?');
    await page.locator('#qpCat').tap();
    await page.locator('#qpCats [data-cat="gifts"]').tap();
    assert.equal(await text(page, '#qpAnswer'), 'Leaves S$179 for 10 days, so S$18 a day instead of S$30.', 'the answer stays while its category changes');
    await page.locator('#qpLog').tap();
    const e = (await ledger(page)).expenses.at(-1);
    assert.deepEqual([e.note, e.cents, e.cat, e.date], ['Jacket', 12000, 'gifts', '2026-12-22']);
    assert.match(await text(page, '#quickDoneText'), /^Logged Jacket, S\$120\.00 in Gifts\.$/);
    await page.locator('#quickUndo').tap();
    assert.equal((await saved(page)).length, 2);
    assert.deepEqual(await waiting(page), []);
  });
});
test('ask in a week: says when, and can be undone', async () => {
  await withApp({ seed: seedOf(MONTH, { budget: 250000 }) }, async (page) => {
    await type(page, 'jacket 120?');
    await page.locator('#qpLater').tap();
    assert.equal(await text(page, '#quickDoneText'), 'PL asks about Jacket again on Tue 29 Dec.');
    assert.deepEqual(await waiting(page), [WAITS]);
    assert.deepEqual([(await saved(page)).length, await page.locator('#quickInput').inputValue(), await page.locator('#waitCard').isHidden()], [2, '', true]);
    await page.locator('#quickUndo').tap();
    assert.deepEqual(await waiting(page), []);
    assert.equal(await page.locator('#quickInput').inputValue(), 'jacket 120?', 'the question is back');
    // Bought before the week is over: it isn't asked about any more, until that is undone.
    await page.locator('#qpLater').tap();
    await type(page, 'jacket 110');
    await add(page);
    assert.deepEqual(await waiting(page), []);
    await page.locator('#quickUndo').tap();
    assert.deepEqual(await waiting(page), [WAITS]);
    // Dropped after all.
    await type(page, 'Jacket 120?');
    await page.locator('#qpDrop').tap();
    assert.deepEqual(await waiting(page), []);
  });
});
test('a question that cannot be kept says so, and stays in the field', async () => {
  await withApp({ seed: null, blockStorage: true }, async (page) => {
    await type(page, 'jacket 120?');
    await page.locator('#qpLater').tap();
    assert.match(await text(page, '#quickError'), /can't remember/);
    assert.equal(await page.locator('#quickInput').inputValue(), 'jacket 120?');
  });
});
test('after the week it asks again, with an answer for that day', async () => {
  const lamp = { ...WAITS, note: 'Lamp', cents: 4000, asked: '2026-12-20', again: '2026-12-27' };
  const seed = (waits) => seedOf(MONTH, { budget: 250000, prefs: { waiting: waits } });
  await withApp({ now: new Date('2026-12-28T09:00:00+08:00'), seed: seed([WAITS]) }, async (page) => assert.ok(await page.locator('#waitCard').isHidden(), 'not before'));
  await withApp({ now: DEC29, seed: seed([WAITS, lamp]) }, async (page) => {
    const shows = async () => [await text(page, '#waitNote'), await text(page, '#waitAmount'), await text(page, '#waitAnswer')];
    assert.deepEqual(await shows(), ['Lamp', 'S$40.00', 'You asked on Sun 20 Dec. Leaves S$259 for 3 days, so S$86 a day instead of S$100.'], 'one at a time, the longest due first');
    await page.locator('#waitDrop').tap();
    assert.deepEqual(await shows(), ['Jacket', 'S$120.00', 'You asked on Tue 22 Dec. Leaves S$179 for 3 days, so S$60 a day instead of S$100.']);
    assert.match(await text(page, '#toastMsg'), /^Dropped Lamp\.$/);
    await page.locator('#toastAction').tap();
    assert.deepEqual((await shows())[0], 'Lamp', 'Undo');
    await page.locator('#waitDrop').tap();
    await page.locator('#waitLater').tap();
    assert.ok(await page.locator('#waitCard').isHidden());
    assert.match(await text(page, '#toastMsg'), /^PL asks about Jacket again on Tue 5 Jan\.$/);
    assert.deepEqual(await waiting(page), [{ ...WAITS, again: '2027-01-05' }]);
    await page.locator('#toastAction').tap();
    assert.equal((await shows())[0], 'Jacket');
    await page.locator('#waitLog').tap();
    const e = (await ledger(page)).expenses.at(-1);
    assert.deepEqual([e.note, e.cents, e.cat, e.date], ['Jacket', 12000, 'shopping', '2026-12-29']);
    assert.ok(await page.locator('#waitCard').isHidden());
    assert.deepEqual(await waiting(page), []);
    assert.match(await text(page, '#quickDoneText'), /^Logged Jacket, S\$120\.00 in Shopping\.$/);
    await page.locator('#quickUndo').tap();
    assert.deepEqual([(await saved(page)).length, (await shows())[0]], [2, 'Jacket'], 'undone: it asks again');
  });
});
test('deleting everything deletes the questions too, and Undo brings them back', async () => {
  await withApp({ now: DEC29, seed: seedOf(MONTH, { budget: 250000, prefs: { waiting: [WAITS] } }) }, async (page) => {
    await page.locator('#settingsBtn').tap();
    await still(page);
    await page.locator('#sClear').scrollIntoViewIfNeeded();
    await page.locator('#sClear').tap();
    await page.waitForTimeout(1100);
    await page.locator('#sClear').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden);
    assert.deepEqual(await waiting(page), []);
    assert.ok(await page.locator('#waitCard').isHidden());
    await page.locator('#toastAction').tap();
    assert.deepEqual(await waiting(page), [WAITS]);
    assert.ok(await page.locator('#waitCard').isVisible());
  });
});
test('the question fits a small phone, with buttons big enough for a finger', async () => {
  const long = { ...WAITS, note: 'Winterjacketwithanamewithoutanyspaceinitatallwhichcannotwraponitsownwhatever' };
  for (const width of [320, 402]) {
    await withApp({ width, now: DEC29, seed: seedOf(MONTH, { budget: 250000, limits: { shopping: 1000 }, prefs: { waiting: [long] } }) }, async (page) => {
      await type(page, 'jacket 1234.50?');
      await still(page);
      const boxes = await page.evaluate(() => ['qpLog', 'qpLater', 'qpDrop', 'waitLog', 'waitLater', 'waitDrop'].map((id) => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        return { id, h: r.height, w: r.width, top: Math.round(r.top), right: r.right, cut: el.scrollWidth > el.clientWidth };
      }));
      for (const b of boxes) assert.ok(b.h >= 44 && b.w >= 44 && !b.cut && b.right <= width - 16, `${width}: ${JSON.stringify(b)}`);
      assert.equal(new Set(boxes.slice(0, 3).map((b) => b.top)).size, 1, 'on one line');
      assert.equal(new Set(boxes.slice(3).map((b) => b.top)).size, 1, 'on one line');
      const out = await page.evaluate(() => [...document.querySelectorAll('#quickForm *, #waitCard *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth - 16).map((e) => e.id || e.className));
      assert.deepEqual(out, [], `${width}: nothing sticks out`);
    });
  }
});
});
