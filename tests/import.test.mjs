// Importing a CSV: which way the money went, which currency it is in, and that nothing changes before Import.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { learnCategories } from '../js/domain/categorize.js';
import { toCSV } from '../js/domain/csv.js';
import { readDate } from '../js/domain/dates.js';
import { guessColumns, planImport, readSigned, readTable } from '../js/domain/statement.js';
import { launch, ledger, openApp, plainSeed, serve } from './helpers.mjs';

function plan(text, ctx = {}, over = {}) {
  const t = readTable(text);
  if (t.error) return t;
  let n = 0;
  return planImport(t, { ...guessColumns(t), ...over }, { currency: 'SGD', empty: false, existing: [], engine: learnCategories([]), include: new Set(), newId: () => `n${(n += 1)}`, ...ctx });
}
const adds = (p) => p.groups.add.map((e) => [e.note, e.cents]);

test('a tie is not guessed: the owner says which sign is spending', () => {
  const file = 'Date,Description,Amount\n2026-12-01,Lunch,-6.50\n2026-12-02,ACME LTD,4200';
  const p = plan(file);
  assert.equal(p.ask, 'sign');
  assert.equal(p.entries.length, 0);
  assert.deepEqual([p.examples.minus.note, p.examples.plus.note], ['Lunch', 'ACME LTD']);
  assert.deepEqual(adds(plan(file, {}, { sign: 'minus' })), [['Lunch', 650]]);
  assert.deepEqual(plan(file, {}, { sign: 'minus' }).groups.in.map((r) => r.note), ['ACME LTD'], 'shown as money in');
  assert.deepEqual(adds(plan(file, {}, { sign: 'plus' })), [['ACME LTD', 420000]]);
});

test('a small file with both signs is not sure enough either', () => {
  assert.equal(plan('Date,Description,Amount\n2026-12-01,Alpha,-6\n2026-12-02,Beta,-5\n2026-12-02,Gamma,4').ask, 'sign');
});

test('salary only, with or without a plus: never an expense', () => {
  for (const v of ['4200', '+4200', '"4,200.00"', '4200 CR']) {
    const p = plan(`Date,Description,Amount\n2026-12-01,Salary,${v}`);
    assert.deepEqual([p.ask, p.entries.length, p.groups.in.length], [null, 0, 1], v);
  }
});

test('a purchase that was partly refunded is still recognised, by what it cost and by what is left', () => {
  const existing = [{ id: 'a', created: 1, date: '2026-12-01', note: 'Uniqlo', cat: 'shopping', cents: 2000, back: 3990 }];
  const kinds = (p) => [p.groups.add.length, p.groups.dup.length];
  assert.deepEqual(kinds(plan('Date,Description,Amount\n2026-12-01,Uniqlo,-59.90', { existing }, { sign: 'minus' })), [0, 1], 'the bank has the full price');
  assert.deepEqual(kinds(plan('Date,Description,Amount\n2026-12-01,Uniqlo,-20.00', { existing }, { sign: 'minus' })), [0, 1], 'an export of this app has the rest');
  assert.deepEqual(kinds(plan('Date,Description,Amount\n2026-12-01,Uniqlo,-59.90\n2026-12-01,Uniqlo,-20.00', { existing }, { sign: 'minus' })), [1, 1], 'one entry answers for one row');
});

test('bank account: minus is spending; the unknown company paying in is not', () => {
  const p = plan('Date,Description,Amount\n1/12/2026,Fairprice,-20\n2/12/2026,Grab,-14.20\n3/12/2026,Kopi,-1.80\n4/12/2026,Netflix,-19.98\n5/12/2026,ACME PTE LTD,4200');
  assert.equal(p.sign, 'minus');
  assert.equal(p.entries.length, 4);
  assert.deepEqual(p.groups.in.map((r) => r.note), ['ACME PTE LTD']);
});

test('card statement: plain is spending, payments and refunds are left out and labelled', () => {
  const p = plan('Date,Description,Amount\n1/12/2026,Fairprice,20\n2/12/2026,Grab,14.20\n3/12/2026,Kopi,1.80\n3/12/2026,Kopi,1.80\n4/12/2026,PAYMENT - THANK YOU,-300\n5/12/2026,ZARA REFUND,-59.90');
  assert.equal(p.sign, 'plus');
  assert.deepEqual(adds(p), [['Fairprice', 2000], ['Grab', 1420], ['Kopi', 180], ['Kopi', 180]]);
  assert.deepEqual(p.groups.in.map((r) => r.note), ['PAYMENT - THANK YOU', 'ZARA REFUND']);
});

test('a refund written like spending is held back until it is allowed', () => {
  const file = 'Date,Description,Amount\n1/12/2026,Fairprice,20\n2/12/2026,Grab,14.20\n3/12/2026,Kopi,1.80\n4/12/2026,Refund Zara,59.90';
  const p = plan(file, {}, { sign: 'plus' });
  assert.deepEqual([p.entries.length, p.groups.maybe.length], [3, 1]);
  assert.equal(plan(file, { include: new Set(['maybe']) }, { sign: 'plus' }).entries.length, 4);
});

test('debit and credit columns, a DR/CR column, and bank lines above the heading', () => {
  const split = plan('Account,123-456\nStatement as at,21 Dec 2026\n\nTransaction Date,Reference,Debit Amount,Credit Amount,Transaction Ref1\n21 Dec 2026,MST,12.50, ,NTUC FAIRPRICE\n20 Dec 2026,SAL, ,4200.00,ACME\n19 Dec 2026,X,1,1,Both');
  assert.deepEqual(adds(split), [['NTUC FAIRPRICE', 1250]]);
  assert.equal(split.groups.in.length, 1);
  assert.deepEqual(split.groups.bad.map((r) => r.line), [7]);
  const way = plan('Date,Details,Amount,Debit/Credit\n2026-12-01,Coffee,5,D\n2026-12-01,ACME,500,C');
  assert.deepEqual([adds(way), way.groups.in.length], [[['Coffee', 500]], 1]);
});

test('rows that cannot be read are listed with the reason, never bent into shape', () => {
  const p = plan('Date,Amount,Description\n2026-12-01,S$1,234.50,Rent\n2026-13-01,5,Bad date\n2026-12-01,"1,2,3",Bad amount\n2026-12-01,,Nothing\n2026-12-01,"1,234.50",Good');
  assert.deepEqual(adds(p), [['Good', 123450]]);
  assert.deepEqual(p.groups.bad.map((r) => [r.line, r.why.split('.')[0]]), [[2, 'more cells than columns'], [3, "“2026-13-01” isn't a date"], [4, "“1,2,3” isn't an amount"], [5, 'no amount']]);
});

test('no heading, semicolons, tabs, and dates in other orders', () => {
  assert.deepEqual(adds(plan('2026-12-01,6.50,Kopi\n2026-12-02,1234.50,Laptop')), [['Kopi', 650], ['Laptop', 123450]]);
  assert.deepEqual(adds(plan('Date;Description;Amount\n21/12/2026;Grab;12,50')), [['Grab', 1250]]);
  assert.deepEqual(adds(plan('Date\tDescription\tAmount\n21/12/2026\tGrab\t12.50')), [['Grab', 1250]]);
  const us = plan('Date,Description,Amount\n12/21/2026,Grab,12.50\n12/05/2026,Kopi,2');
  assert.deepEqual([us.monthFirst, us.groups.add.map((e) => e.date)], [true, ['2026-12-21', '2026-12-05']]);
  assert.equal(plan('Date,Description,Amount\n12/05/2026,Kopi,2').groups.add[0].date, '2026-05-12', 'day first when it could be either');
  assert.deepEqual(['21 Dec 2026', '21-Dec-26', 'Dec 21, 2026', '20261221', '2026-12-21T09:30:00Z', '21/12/2026 14:05', 'Mon, 21 December 2026'].map((d) => readDate(d)), Array(7).fill('2026-12-21'));
  assert.deepEqual(['31/02/2026', '12345678', 'soon', ''].map((d) => readDate(d)), [null, null, null, null]);
});

test('signed amounts', () => {
  const s = (v) => { const r = readSigned(v, 2, 'SGD'); return [r.cents, r.negative, r.way]; };
  for (const v of ['-12.50', '12.50-', '(12.50)', 'S$-12.50', '-S$12.50', '\u221212.50']) assert.deepEqual(s(v), [1250, true, null], v);
  assert.deepEqual(s('+12.50'), [1250, false, null]);
  assert.deepEqual([s('12.50 CR'), s('12.50DR')], [[1250, false, 'in'], [1250, false, 'out']]);
});

test('identical purchases are matched one for one with what is already here', () => {
  const kopi = { id: 'k', date: '2026-12-01', cents: 180, note: 'kopi', cat: 'food', created: 1 };
  const p = plan('Date,Description,Amount\n2026-12-01,Kopi,1.80\n2026-12-01,Kopi,1.80\n2026-12-01,Kopi,1.80', { existing: [kopi] });
  assert.deepEqual([p.entries.length, p.groups.dup.length], [2, 1]);
});

test('currency: stated, missing, another one, several, unknown', () => {
  const f = (h, ...rows) => [`Date,Description,${h}`, ...rows].join('\n');
  assert.deepEqual([plan(f('Amount (SGD)', '2026-12-01,Kopi,2')).stated, plan(f('Amount', '2026-12-01,Kopi,2')).stated], [true, false]);
  for (const file of [f('Amount (USD)', '2026-12-01,Kopi,2'), f('Amount', '2026-12-01,Kopi,US$2'), f('Amount,Currency', '2026-12-01,Kopi,2,USD')]) {
    const p = plan(file);
    assert.deepEqual([p.blocked.why, p.blocked.code, p.entries.length], ['currency', 'USD', 0], file);
    const e = plan(file, { empty: true });
    assert.deepEqual([e.currency, e.adopts, e.entries.length], ['USD', true, 1], file);
  }
  assert.deepEqual(plan(f('Amount,Currency', '2026-12-01,Kopi,2,USD', '2026-12-01,Kopi,2,SGD')).blocked, { why: 'mixed', codes: ['SGD', 'USD'] });
  assert.equal(plan(f('Amount,Currency', '2026-12-01,Kopi,2,XBT')).blocked.why, 'unknown');
  assert.equal(plan(f('Amount', '2026-12-01,Kopi,125.000'), { currency: 'IDR' }).entries[0].cents, 12500000);
});

test("the app's own export comes back as it was", () => {
  const list = [{ id: 'a', date: '2026-12-01', cents: 180, note: '=Kopi, "C"', cat: 'other', created: 1 }, { id: 'b', date: '2026-12-02', cents: 160000, note: 'Refund desk rent', cat: 'bills', created: 2 }];
  const p = plan(toCSV(list, 'SGD'));
  assert.deepEqual(p.groups.add.map((e) => [e.date, e.cents, e.note, e.cat]), list.map((e) => [e.date, e.cents, e.note, e.cat]));
  assert.deepEqual([p.signed, p.stated, p.groups.maybe.length], [false, true, 0]);
});

test('a file cut off inside a quoted cell is noticed', () => {
  assert.equal(readTable('Date,Description,Amount\n2026-12-01,Kopi,2\n2026-12-01,"Lun').open, true);
  assert.equal(readTable('nothing here').error, 'columns');
  assert.equal(readTable('  ').error, 'empty');
});

let server;
let url;
let browser;
before(async () => {
  ({ server, url } = await serve());
  browser = await launch();
});
after(async () => {
  await browser.close();
  server.close();
});
async function withApp(seed, fn) {
  const { ctx, page } = await openApp(browser, url, { now: new Date('2026-12-22T10:00:00+08:00'), seed });
  try {
    await fn(page);
    assert.deepEqual(page.errors, []);
  } finally {
    await ctx.close();
  }
}
const saved = (page) => page.evaluate(() => localStorage.getItem('pocket-ledger:ledger'));
async function paste(page, text) {
  await page.locator('#settingsBtn').tap();
  await page.waitForTimeout(350);
  await page.locator('#sPaste').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.locator('#sPaste').tap();
  await page.locator('#pText').fill(text);
  await page.locator('#pImport').tap();
}
const TIE = 'Date,Description,Amount\n2026-12-01,Lunch,-6.50\n2026-12-02,ACME LTD,4200';

test('nothing changes until the sign is picked, the currency is confirmed and Import is tapped; Undo puts it all back', async () => {
  await withApp(plainSeed(), async (page) => {
    const was = await saved(page);
    const count = (await ledger(page)).expenses.length;
    await paste(page, TIE);
    await page.locator('#iSignBox').waitFor();
    assert.match(await page.locator('#iSignMinus').innerText(), /Lunch −S\$6\.50/);
    await page.locator('#iGo').tap();
    assert.match(await page.locator('#iError').innerText(), /Pick how the money you spent is written/);
    await page.locator('label:has([name="iSign"][value="minus"])').tap();
    assert.match(await page.locator('#iGroups').innerText(), /Will be added\s*1\s*S\$6\.50[\s\S]*Money in and refunds, left out\s*1\s*S\$4,200\.00/);
    await page.locator('#iGo').tap();
    assert.match(await page.locator('#iError').innerText(), /Tick the box/);
    assert.equal(await saved(page), was);
    await page.locator('#iConfirm').check();
    await page.locator('#iGo').tap();
    await page.waitForTimeout(400);
    const now = await ledger(page);
    assert.equal(now.expenses.length, count + 1);
    assert.ok(!now.expenses.some((e) => /ACME/.test(e.note)));
    await page.locator('#toastAction').tap();
    assert.equal((await ledger(page)).expenses.length, count);
    // The same bank's next file is read the same way.
    await paste(page, TIE.replaceAll('2026-12-0', '2026-11-0'));
    assert.ok(await page.locator('[name="iSign"][value="minus"]').isChecked());
  });
});

test('Cancel leaves everything as it was', async () => {
  await withApp(plainSeed(), async (page) => {
    const was = await saved(page);
    await paste(page, TIE);
    await page.locator('label:has([name="iSign"][value="minus"])').tap();
    await page.locator('#iCancel').tap();
    await page.waitForTimeout(300);
    assert.equal(await saved(page), was);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-ledger:prefs') || '{}').imports ? Object.keys(JSON.parse(localStorage.getItem('pocket-ledger:prefs')).imports).length : 0), 0);
  });
});

test('a file in another currency cannot be imported here, and nothing is offered', async () => {
  await withApp(plainSeed(), async (page) => {
    const was = await saved(page);
    await paste(page, 'Date,Description,Amount\n2026-12-01,Kopi,US$2');
    assert.match(await page.locator('#iLead').innerText(), /US\$ \(USD\) and this ledger is in S\$ \(SGD\)/);
    assert.ok(await page.locator('#iGo').isHidden());
    assert.equal(await saved(page), was);
  });
});

test('columns can be picked by hand', async () => {
  await withApp(plainSeed(), async (page) => {
    await paste(page, 'Tarikh,Kedai,Jumlah,Baki\n2026-12-01,Warung,7.50,100\n2026-12-02,Kedai Runcit,12,88');
    assert.ok(await page.locator('#iDate').isVisible(), 'open when the headings are unknown');
    await page.locator('#iOut').selectOption({ label: 'Baki' });
    assert.match(await page.locator('#iGroups').innerText(), /S\$188\.00/);
    await page.locator('#iOut').selectOption({ label: 'Jumlah' });
    assert.match(await page.locator('#iGroups').innerText(), /S\$19\.50/);
  });
});

test('changing the ledger currency with entries in it has to be confirmed, and never happens by accident', async () => {
  await withApp(plainSeed(), async (page) => {
    await page.locator('#settingsBtn').tap();
    await page.waitForTimeout(350);
    await page.locator('#sCurrency').selectOption('USD');
    assert.match(await page.locator('#sCurrencyOkText').innerText(), /129 entries and 4 bills as US\$ \(USD\)/);
    await page.locator('#settingsForm button[type="submit"]').tap();
    assert.match(await page.locator('#sCurrencyError').innerText(), /Tick the box/);
    assert.equal((await ledger(page)).currency, 'SGD');
    await page.locator('#sCurrency').selectOption('SGD');
    assert.ok(await page.locator('#sCurrencyOkWrap').isHidden());
    assert.equal(await page.locator('#sCurrencyError').innerText(), '');
    await page.locator('#sCurrency').selectOption('USD');
    await page.locator('#sCurrencyOk').check();
    await page.locator('#settingsForm button[type="submit"]').tap();
    await page.waitForTimeout(300);
    assert.equal((await ledger(page)).currency, 'USD');
  });
});
