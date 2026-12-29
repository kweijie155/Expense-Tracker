// Why a category costs more or less than on the same days of the month before.
import assert from 'node:assert/strict';
import { after, before as first, describe, test } from 'node:test';
import { whyMoved } from '../js/domain/why.js';
import { launch, openApp, serve, still } from './helpers.mjs';

const DEC = { key: '2026-12', upTo: 22 };
const NOV = { key: '2026-11', upTo: 22 };
let n = 0;
const entry = (date, note, cents, cat = 'food') => ({ id: `w${(n += 1)}`, created: n, date, note, cat, cents });
const day = (d) => String(d).padStart(2, '0');
// So many entries at one price, one a day from the 1st.
const many = (count, cents, month, note = 'Lunch', cat = 'food') => Array.from({ length: count }, (_, i) => entry(`2026-${month}-${day((i % 22) + 1)}`, note, cents, cat));
const OLD = entry('2026-10-01', 'Kopi', 180); // the ledger goes back further than the two months
const why = (list, cat = 'food', now = DEC, before = NOV) => whyMoved([OLD, ...list], cat, now, before);
const named = (w) => w.named.map((x) => `${x.note} ${x.cents / 100} ${x.date}`);

test('more entries and dearer ones, in amounts that add up', () => {
  assert.deepEqual(why([...many(10, 1200, 11), ...many(14, 1400, 12)]), { kind: 'parts', delta: 7600, count: 4, more: 4800, each: 2800, per: 200 });
  assert.deepEqual(why([...many(10, 1200, 11), ...many(14, 1200, 12)]), { kind: 'parts', delta: 4800, count: 4, more: 4800, each: 0, per: 0 }, 'only more of them');
  assert.deepEqual(why([...many(10, 1200, 11), ...many(10, 1480, 12)]), { kind: 'parts', delta: 2800, count: 0, more: 0, each: 2800, per: 280 }, 'only dearer');
  assert.deepEqual(why([...many(10, 1200, 11), ...many(16, 900, 12)]), { kind: 'parts', delta: 2400, count: 6, more: 7200, each: -4800, per: -300 }, 'more of them, but cheaper');
  assert.deepEqual(why([...many(14, 1400, 11), ...many(10, 1200, 12)]), { kind: 'parts', delta: -7600, count: -4, more: -5600, each: -2000, per: -200 }, 'and down again');
});

test('only the same days count, and a category that did not move has nothing to explain', () => {
  const base = [...many(10, 1200, 11), ...many(14, 1200, 12)];
  assert.equal(why([...base, entry('2026-11-28', 'Lunch', 5000), entry('2026-12-30', 'Lunch', 9000)]).delta, 4800, 'later days are left out on both sides');
  assert.equal(why([...many(10, 1200, 11), ...many(10, 1204, 12)]), null, '40 cents');
  assert.equal(why([entry('2026-11-02', 'Rent', 100000, 'bills'), entry('2026-12-02', 'Rent', 120000, 'bills')], 'bills'), null, 'bills have their own card');
  assert.equal(whyMoved(many(14, 1200, 12), 'food', DEC, NOV), null, 'the first month of a ledger has nothing to be compared with');
});

test('a purchase that stands out is named, because it would only bend the average', () => {
  const small = (month) => [entry(`2026-${month}-03`, 'Shopee', 3000, 'shopping'), entry(`2026-${month}-08`, 'Uniqlo', 4500, 'shopping'), entry(`2026-${month}-15`, 'Shopee', 1200, 'shopping')];
  const jacket = why([...small(11), ...small(12), entry('2026-12-12', 'Winter jacket', 18900, 'shopping')], 'shopping');
  assert.deepEqual([jacket.kind, jacket.delta, named(jacket), jacket.rest, jacket.count], ['named', 18900, ['Winter jacket 189 2026-12-12'], 0, 0]);

  const party = why([...many(10, 1200, 11), ...many(19, 1200, 12), entry('2026-12-12', 'Birthday dinner', 9000)]);
  assert.deepEqual([party.kind, party.delta, named(party), party.rest, party.count], ['named', 19800, ['Birthday dinner 90 2026-12-12'], 10800, 9], 'also among many small ones');

  const usual = why([...many(10, 1200, 11), entry('2026-11-20', 'Putien', 4800), ...many(14, 1200, 12), entry('2026-12-05', 'Haidilao', 4500)]);
  assert.equal(usual.kind, 'parts', 'last month had a dinner like it');

  const plain = why([...many(10, 1200, 11, 'Dinner'), ...many(10, 1200, 12, 'Dinner'), entry('2026-12-12', 'Dinner', 9000)]);
  assert.deepEqual(named(plain), ['Dinner 90 2026-12-12'], 'also under the name of the small ones');
});

test('two can stand out, and the rest may have gone the other way', () => {
  const uniqlo = (month, cents) => [4, 11, 18].map((d) => entry(`2026-${month}-${day(d)}`, 'Uniqlo', cents, 'shopping'));
  const w = why([...uniqlo(11, 6500), ...uniqlo(12, 3990), entry('2026-12-12', 'Winter jacket', 18900, 'shopping'), entry('2026-12-18', 'Christmas gifts', 22450, 'shopping')], 'shopping');
  assert.deepEqual([w.delta, named(w), w.rest, w.count], [33800, ['Christmas gifts 224 2026-12-18', 'Winter jacket 189 2026-12-12'], -7500, 0], 'S$224.50 and S$189 less S$75.30, in amounts that add up to S$338');
});

test('what made last month dearer is named when a category goes down', () => {
  const w = why([entry('2026-11-05', 'Uniqlo', 4500, 'shopping'), entry('2026-11-12', 'Winter jacket', 18900, 'shopping'), entry('2026-11-14', 'Shopee', 1200, 'shopping'), entry('2026-12-03', 'Uniqlo', 4000, 'shopping'), entry('2026-12-09', 'Shopee', 2200, 'shopping')], 'shopping');
  assert.deepEqual([w.kind, w.delta, named(w), w.named[0].now, w.rest, w.count], ['named', -18400, ['Winter jacket 189 2026-11-12'], false, 500, 0]);
});

test('with only a few entries they are named, not averaged', () => {
  const both = why([entry('2026-11-03', 'Running shoes', 15000, 'shopping'), entry('2026-12-12', 'Winter jacket', 18900, 'shopping'), entry('2026-12-14', 'Socks', 1200, 'shopping')], 'shopping');
  assert.deepEqual([both.delta, named(both), both.rest, both.count], [5100, ['Winter jacket 189 2026-12-12', 'Running shoes 150 2026-11-03'], 1200, 1], "this month's first");
  const cut = why([entry('2026-11-03', 'Haircut', 3800, 'health'), entry('2026-12-12', 'Haircut', 4800, 'health')], 'health');
  assert.deepEqual([cut.delta, named(cut), cut.rest], [1000, ['Haircut 48 2026-12-12', 'Haircut 38 2026-11-03'], 0]);
  const teeth = why([entry('2026-12-12', 'Dentist', 8000, 'health')], 'health');
  assert.deepEqual([teeth.delta, named(teeth), teeth.rest], [8000, ['Dentist 80 2026-12-12'], 0], 'nothing before');
  const gone = why([entry('2026-11-12', 'Dentist', 8000, 'health')], 'health');
  assert.deepEqual([gone.delta, named(gone), gone.rest], [-8000, ['Dentist 80 2026-11-12'], 0], 'nothing now');
});

test('a fixed amount that comes every month is left out of the averages', () => {
  const w = why([entry('2026-11-01', 'Parents allowance', 50000, 'family'), entry('2026-12-01', 'Parents allowance', 50000, 'family'), entry('2026-12-03', 'Cake', 2000, 'family'), entry('2026-12-12', 'Toys', 3000, 'family')], 'family');
  assert.deepEqual([w.kind, w.delta, named(w), w.rest], ['named', 5000, ['Toys 30 2026-12-12', 'Cake 20 2026-12-03'], 0]);
});

test('something that only came later last month says so', () => {
  const list = [entry('2026-11-25', 'Parents allowance', 50000, 'family'), entry('2026-12-01', 'Parents allowance', 50000, 'family')];
  assert.equal(why(list, 'family').came, '2026-11-25');
  assert.equal(why([entry('2026-11-25', 'Toys', 500, 'family'), entry('2026-12-01', 'Toys', 50000, 'family')], 'family').came, null, 'not when it was something much smaller');
});

test('none on one side: how many there are', () => {
  assert.deepEqual(why(many(5, 1200, 12)), { kind: 'counts', delta: 6000, count: 5, was: 0 });
  assert.deepEqual(why(many(3, 1200, 11)), { kind: 'counts', delta: -3600, count: 0, was: 3 });
});

test('when more entries and cheaper ones all but cancel out, only the numbers of them are said', () => {
  assert.deepEqual(why([...many(10, 2000, 11), ...many(20, 1050, 12)]), { kind: 'counts', delta: 1000, count: 20, was: 10 });
  assert.equal(why([...many(20, 1050, 11), ...many(10, 2200, 12)]).kind, 'parts', 'fewer entries would not explain a rise');
});

test('a ledger that began in the middle of last month: that is the reason', () => {
  assert.deepEqual(whyMoved([entry('2026-11-20', 'Lunch', 1200), ...many(14, 1200, 12)], 'food', DEC, NOV), { kind: 'began', delta: 15600, since: '2026-11-20' });
  assert.equal(whyMoved([entry('2026-11-03', 'Lunch', 1200), ...many(14, 1200, 12)], 'food', DEC, NOV).kind, 'parts', 'a few days at the start are no reason');
});

test('whatever is in the two months, the whole amounts add up', () => {
  let seed = 7;
  const rnd = (max) => { seed = (seed * 48271) % 2147483647; return seed % max; };
  const names = ['Kopi', 'Lunch', 'Dinner', 'Putien', 'Haidilao', 'Birthday dinner', 'Cake', 'Toast'];
  const kinds = new Set();
  for (let i = 0; i < 3000; i++) {
    const list = [];
    for (const month of [11, 12]) for (let k = rnd(i % 3 ? 5 : 25); k > 0; k--) list.push(entry(`2026-${month}-${day(1 + rnd(28))}`, names[rnd(names.length)], 100 + rnd(rnd(6) ? 2500 : 30000)));
    const w = why(list);
    if (!w) continue;
    kinds.add(w.kind);
    const sum = (key) => list.filter((e) => e.date < `${key}-23` && e.date.startsWith(key)).reduce((s, e) => s + e.cents, 0);
    const moved = sum('2026-12') - sum('2026-11');
    assert.equal(w.delta, Math.sign(moved) * Math.round(Math.abs(moved) / 100) * 100, 'as the app rounds it, up or down');
    if (w.kind === 'parts') assert.equal(w.more + w.each, w.delta);
    if (w.kind === 'named') {
      assert.ok(w.named.length >= 1 && w.named.length <= 2);
      assert.equal(w.named.reduce((s, x) => s + (x.now ? x.cents : -x.cents), w.rest), w.delta);
    }
    for (const v of [w.more, w.each, w.rest]) if (v != null) assert.equal(Math.abs(v) % 100, 0, 'whole');
  }
  assert.deepEqual([...kinds].sort(), ['counts', 'named', 'parts'], 'each of them came up');
});

// ---- What it says on the phone ----
let srv;
let browser;
first(async () => {
  srv = await serve();
  browser = await launch();
});
after(async () => {
  await browser.close();
  srv.server.close();
});
const seedOf = (list) => ({ 'pocket-ledger:expenses': JSON.stringify([OLD, ...list]), 'pocket-ledger:bills': '[]', 'pocket-ledger:settings': JSON.stringify({ budget: null, income: null, limits: {} }) });
async function withApp({ list, ...opts }, fn) {
  const { ctx, page } = await openApp(browser, srv.url, { now: new Date('2026-12-22T12:22:00+08:00'), seed: seedOf(list), ...opts });
  try {
    await fn(page);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ').trim();
const shop = (date, note, cents) => entry(date, note, cents, 'shopping');

describe('the reason on screen', { concurrency: 4 }, () => {
  for (const [name, list, said] of [
    ['more entries, and dearer', [...many(10, 1200, 11), ...many(14, 1400, 12)], 'Food is up S$76: S$48 from 4 more entries, S$28 because each cost S$2 more on average.'],
    ['only more entries', [...many(10, 1200, 11), ...many(14, 1200, 12)], 'Food is up S$48, all from 4 more entries.'],
    ['only one fewer', [...many(11, 1200, 11), ...many(10, 1200, 12)], 'Food is down S$12, all from 1 fewer entry.'],
    ['only dearer', [...many(10, 1200, 11), ...many(10, 1480, 12)], 'Food is up S$28, because each cost S$2.80 more on average.'],
    ['two ways at once', [...many(10, 1200, 11), ...many(16, 900, 12)], 'Food is up S$24: +S$72 from 6 more entries, -S$48 because each cost S$3 less on average.'],
    ['one purchase', [shop('2026-11-03', 'Uniqlo', 4500), shop('2026-12-03', 'Uniqlo', 4500), shop('2026-12-12', 'Winter jacket', 18900)], 'Shopping is up S$189, all for Winter jacket on 12 Dec.'],
    ['one purchase and more of the usual', [...many(10, 1200, 11), ...many(19, 1200, 12), entry('2026-12-12', 'Birthday dinner', 9000)], 'Food is up S$198: S$90 for Birthday dinner on 12 Dec, and the rest is S$108 more, with 9 more entries.'],
    ['two purchases and less of the usual', [...[4, 11, 18].flatMap((d) => [shop(`2026-11-${day(d)}`, 'Uniqlo', 6500), shop(`2026-12-${day(d)}`, 'Uniqlo', 3990)]), shop('2026-12-12', 'Winter jacket', 18900), shop('2026-12-18', 'Christmas gifts', 22450)], 'Shopping is up S$338: S$224 for Christmas gifts on 18 Dec, S$189 for Winter jacket on 12 Dec, but the rest is S$75 less.'],
    ['a purchase last month', [shop('2026-11-05', 'Uniqlo', 4500), shop('2026-11-12', 'Winter jacket', 18900), shop('2026-11-14', 'Shopee', 1200), shop('2026-12-03', 'Uniqlo', 4000), shop('2026-12-09', 'Shopee', 2200)], 'Shopping is down S$184: November had S$189 for Winter jacket, but the rest is S$5 more.'],
    ['one in each month', [shop('2026-11-03', 'Running shoes', 15000), shop('2026-12-12', 'Winter jacket', 18900), shop('2026-12-14', 'Socks', 1200)], 'Shopping is up S$51: S$189 for Winter jacket on 12 Dec, after S$150 for Running shoes in November, and the rest is S$12 more, with 1 more entry.'],
    ['the same thing in each month', [entry('2026-11-03', 'Haircut', 3800, 'health'), entry('2026-12-12', 'Haircut', 4800, 'health')], 'Health & care is up S$10: S$48 for Haircut on 12 Dec, after S$38 in November.'],
    ['only earlier than last month', [entry('2026-11-02', 'Cake', 900, 'family'), entry('2026-12-02', 'Cake', 900, 'family'), entry('2026-11-25', 'Parents allowance', 50000, 'family'), entry('2026-12-01', 'Parents allowance', 50000, 'family')], 'Family is up S$500, all for Parents allowance on 1 Dec. Last month it came on 25 Nov.'],
    ['none last month', [entry('2026-11-03', 'Haircut', 900, 'health'), ...many(5, 1200, 12)], 'Food is up S$60: 5 entries, after none on 1-22 Nov.'],
    ['none this month', [...many(3, 1200, 11)], 'Food is down S$36: no entries yet, after 3 on 1-22 Nov.'],
  ]) {
    test(`Today: ${name}`, async () => {
      await withApp({ list }, async (page) => assert.equal(await text(page, '#sofarWhy'), said));
    });
  }
  test('Today: a ledger that only began last month, or this month', async () => {
    const young = (list) => ({ list: [], seed: { ...seedOf([]), 'pocket-ledger:expenses': JSON.stringify(list) } });
    await withApp(young([entry('2026-11-20', 'Lunch', 1200), ...many(14, 1200, 12)]), async (page) => assert.equal(await text(page, '#sofarWhy'), 'Food is up S$156, but nothing was logged before 20 Nov.'));
    await withApp(young(many(14, 1200, 12)), async (page) => assert.ok(await page.locator('#sofarWhy').isHidden(), 'nothing to compare with'));
  });

  test('Month: under the category you tap, for the same days or for whole months', async () => {
    const list = [...many(8, 1200, 10), ...many(10, 1200, 11), entry('2026-11-28', 'Lunch', 1200), ...many(14, 1400, 12), entry('2026-12-02', 'Rent', 100000, 'bills'), entry('2026-11-02', 'Rent', 90000, 'bills')];
    await withApp({ list }, async (page) => {
      await page.locator('#tabMonth').tap();
      await page.locator('.cat-row[data-cat="food"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      assert.equal(await page.locator('.cat-why').count(), 0, 'only when asked');
      await page.locator('.cat-row[data-cat="food"]').tap();
      assert.equal(await text(page, '.cat-why'), 'Up S$76: S$48 from 4 more entries, S$28 because each cost S$2 more on average.');
      await still(page);
      const [row, why, link] = await Promise.all(['.cat-row[data-cat="food"]', '.cat-why', '#catShow'].map((sel) => page.locator(sel).boundingBox()));
      assert.ok(row.y + row.height <= why.y + 1 && why.y + why.height <= link.y + 1, 'between its row and the way to its entries');
      await page.locator('#prevMonth').tap();
      await still(page);
      assert.equal(await text(page, '.cat-why'), 'Up S$34: S$22 from 2 more entries, S$12 because each cost S$1.13 more on average.', 'all of November (S$132) against all of October (S$97.80)');
      await page.locator('#nextMonth').tap();
      await page.locator('.cat-row[data-cat="food"]').tap();
      assert.equal(await page.locator('.cat-why').count(), 0, 'gone when let go of');
      await page.locator('.cat-row[data-cat="bills"]').tap();
      assert.equal(await page.locator('.cat-why').count(), 0, 'bills have a card of their own');
      assert.equal(await page.locator('#catShow').count(), 1);
    });
  });

  test('a long name from a bank file gives way, and nothing runs out of the card at 320 px', async () => {
    const long = 'SUPERCALIFRAGILISTIC DEPARTMENT STORE ORCHARD SINGAPORE 238801';
    await withApp({ list: [shop('2026-11-03', 'Uniqlo', 4500), shop('2026-12-03', 'Uniqlo', 4500), shop('2026-12-12', long, 18900)], width: 320, height: 568 }, async (page) => {
      assert.match(await text(page, '#sofarWhy'), /^Shopping is up S\$189, all for SUPERCALIFRAGILISTIC DEPAR.*… on 12 Dec\.$/);
      const [card, why] = await Promise.all(['#sofarCard', '#sofarWhy'].map((sel) => page.locator(sel).boundingBox()));
      assert.ok(why.x >= card.x + 12 && why.x + why.width <= card.x + card.width - 12, 'inside the card');
      assert.equal(await page.locator('#sofarWhy').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    });
  });
});
