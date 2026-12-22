// Bill payments: which month they count for, part payments, payments dated later, and what editing one does.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { billStatuses, linkPayment, openBillFor, planMarkPaid } from '../js/domain/bills.js';
import { checkEntries } from '../js/domain/records.js';
import { launch, ledger, openApp, plainSeed, serve } from './helpers.mjs';

const TODAY = new Date(2026, 11, 22);
const rent = { id: 'r', name: 'Rent', cents: 160000, day: 1, freq: 'monthly', month: null, created: 1 };
const tax = { id: 't', name: 'Road tax', cents: 60000, day: 15, freq: 'yearly', month: 1, created: 1 };
const pay = (id, date, cents, over = {}) => ({ id, date, cents, note: 'Rent', cat: 'bills', created: 1, billId: 'r', billFor: date.slice(0, 7), ...over });
const row = (list, bill = rent, today = TODAY) => billStatuses([bill], list, today)[0];

test('one payment: full, more than full, part, and part said to be all of it', () => {
  assert.deepEqual([row([]).status, row([]).left], ['overdue', 160000]);
  assert.equal(row([pay('a', '2026-12-01', 160000)]).status, 'paid');
  assert.equal(row([pay('a', '2026-12-01', 170000)]).status, 'paid');
  const part = row([pay('a', '2026-12-01', 80000)]);
  assert.deepEqual([part.status, part.part, part.paidCents, part.left], ['overdue', true, 80000, 80000]);
  assert.equal(row([pay('a', '2026-12-01', 80000, { settles: true })]).status, 'paid');
});

test('several payments add up, and what is dated later is scheduled, not paid', () => {
  assert.equal(row([pay('a', '2026-12-01', 80000), pay('b', '2026-12-10', 80000)]).status, 'paid');
  const later = row([pay('a', '2026-12-28', 160000)]);
  assert.deepEqual([later.status, later.paid, later.left, later.paidDate], ['scheduled', false, 0, '2026-12-28']);
  assert.equal(row([pay('a', '2026-12-28', 160000)], rent, new Date(2026, 11, 28)).status, 'paid', 'paid once the day comes');
  const mix = row([pay('a', '2026-12-01', 80000), pay('b', '2026-12-28', 30000)]);
  assert.deepEqual([mix.part, mix.paidCents, mix.laterCents, mix.left], [true, 80000, 30000, 50000]);
});

test('a payment counts for the month it says, across the month and the year', () => {
  const early = pay('a', '2026-12-30', 160000, { billFor: '2027-01' });
  assert.equal(row([early]).status, 'overdue', 'not December');
  assert.equal(row([early], rent, new Date(2027, 0, 2)).status, 'paid', 'January');
  const old = { id: 'a', date: '2026-12-01', cents: 90000, note: 'Rent', cat: 'bills', created: 1, billId: 'r' };
  assert.equal(row([old]).status, 'paid', 'one from before part payments were tracked still settles its month');
  const yearly = { id: 'y', date: '2026-12-28', cents: 60000, note: 'Road tax', cat: 'bills', created: 1, billId: 't', billFor: '2027' };
  assert.equal(row([yearly], tax, new Date(2027, 0, 3)).status, 'paid');
  assert.equal(row([{ ...yearly, billFor: '2026' }], tax, new Date(2027, 0, 3)).status, 'later', 'last year is last year');
});

test('Mark paid only adds what is left, and never a second payment', () => {
  const plan = (list) => planMarkPaid([rent], list, 'r', TODAY);
  assert.equal(plan([]).cents, 160000);
  assert.equal(plan([pay('a', '2026-12-01', 100000)]).cents, 60000);
  assert.equal(plan([pay('a', '2026-12-01', 160000)]).cents, null);
  assert.deepEqual([plan([pay('a', '2026-12-28', 160000)]).cents, plan([pay('a', '2026-12-28', 160000)]).scheduled], [null, true]);
  const loose = { id: 'x', date: '2026-12-01', cents: 160000, note: 'RENT', cat: 'bills', created: 1 };
  assert.deepEqual(plan([loose]).link, ['x'], 'one that is here but not tied gets tied');
  assert.equal(plan([{ ...loose, billFor: 'none' }]).cents, 160000, 'unless it was untied on purpose');
  const gone = { ...loose, billId: 'deleted-bill' };
  assert.equal(plan([gone]).cents, null, 'a payment left by a deleted bill of the same name');
});

test('logging under Bills finds the bill for that month', () => {
  const at = (list, date) => openBillFor([rent, tax], list, 'rent', date, '2026-12-22');
  assert.equal(at([], '2026-12-22').period, '2026-12');
  assert.equal(at([], '2026-11-30').period, '2026-11', 'last month, when logged for last month');
  assert.equal(at([pay('a', '2026-12-01', 160000)], '2026-12-22'), null);
  assert.equal(at([pay('a', '2026-12-01', 100000)], '2026-12-22').left, 60000);
  const e = {};
  linkPayment(e, 'r', '2026-12', false);
  assert.deepEqual(e, { billId: 'r', billFor: '2026-12' });
});

test('what a payment says survives saving, and nonsense in it does not', () => {
  const read = (over) => checkEntries([pay('a', '2026-12-01', 5, over)]).items[0];
  assert.deepEqual([read({ settles: true }).billFor, read({ settles: true }).settles], ['2026-12', true]);
  assert.equal(read({ billFor: '2026-13' }).billFor, undefined);
  assert.equal(read({ billFor: 'none', billId: undefined }).billFor, 'none');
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
async function withApp(entries, fn, bills = [rent]) {
  const seed = { ...plainSeed(), 'pocket-ledger:expenses': JSON.stringify(entries), 'pocket-ledger:bills': JSON.stringify(bills) };
  const { ctx, page } = await openApp(browser, url, { now: new Date('2026-12-22T10:00:00+08:00'), seed });
  try {
    await fn(page);
    assert.deepEqual(page.errors, []);
  } finally {
    await ctx.close();
  }
}
const lunch = { id: 'l', date: '2026-12-20', cents: 900, note: 'Lunch', cat: 'food', created: 1 };
const billText = (page) => page.locator('#billsList').innerText();
const edit = async (page, id) => {
  await page.locator('#tabMonth').tap();
  await page.locator(`#ledger [data-id="${id}"]`).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.locator(`#ledger [data-id="${id}"]`).first().tap();
  await page.waitForTimeout(400);
};

test('part paid: the card says what is left, Pay rest adds only that', async () => {
  await withApp([lunch], async (page) => {
    await page.locator('#quickInput').fill('rent 1000 #bills');
    await page.locator('#quickAdd').tap();
    assert.match(await page.locator('#quickDoneText').innerText(), /S\$600\.00 of the bill is left/);
    assert.match(await billText(page), /1,000\.00 of 1,600\.00 paid/);
    await page.locator('[data-pay="r"]').tap();
    const paid = (await ledger(page)).expenses.filter((e) => e.billId === 'r');
    assert.deepEqual(paid.map((e) => [e.cents, e.billFor]), [[100000, '2026-12'], [60000, '2026-12']]);
    assert.match(await billText(page), /Every bill due this month is paid/);
    await page.locator('#toastAction').tap();
    assert.equal((await ledger(page)).expenses.filter((e) => e.billId === 'r').length, 1, 'Undo takes back only the rest');
  });
});

test('a bill that came to less can be counted as fully paid, and back', async () => {
  await withApp([lunch, pay('a', '2026-12-02', 150000)], async (page) => {
    await page.locator('[data-bill="r"]').tap();
    await page.waitForTimeout(400);
    await page.locator('#bSettle').tap();
    assert.match(await billText(page), /Every bill due this month is paid/);
    await page.locator('#toastAction').tap();
    assert.match(await billText(page), /Pay rest/);
  });
});

test('moving a payment out of Bills says so first, lets go of the bill, and can be undone', async () => {
  await withApp([lunch, pay('a', '2026-12-02', 160000)], async (page) => {
    await edit(page, 'a');
    assert.match(await page.locator('#eBillNote').innerText(), /Rent payment for December 2026/);
    await page.locator('label:has(#eCat-food)').tap();
    assert.match(await page.locator('#eBillNote').innerText(), /no longer counts/);
    await page.locator('#entryForm button[type="submit"]').tap();
    await page.waitForTimeout(400);
    const e = (await ledger(page)).expenses.find((x) => x.id === 'a');
    assert.deepEqual([e.cat, e.billId, e.billFor, e.settles], ['food', undefined, undefined, undefined]);
    await page.locator('#tabToday').tap();
    assert.match(await billText(page), /Mark paid/);
    await page.locator('#toastAction').tap();
    const back = (await ledger(page)).expenses.find((x) => x.id === 'a');
    assert.deepEqual([back.cat, back.billId, back.billFor], ['bills', 'r', '2026-12']);
  });
});

test('closing the form instead changes nothing', async () => {
  await withApp([lunch, pay('a', '2026-12-02', 160000)], async (page) => {
    const was = JSON.stringify((await ledger(page)).expenses);
    await edit(page, 'a');
    await page.locator('label:has(#eCat-food)').tap();
    await page.locator('#sheet button[data-close]:visible').first().tap();
    await page.waitForTimeout(300);
    assert.equal(JSON.stringify((await ledger(page)).expenses), was);
  });
});

test('a payment can be for another month, and its date moves it unless that was picked', async () => {
  await withApp([lunch, pay('a', '2026-12-20', 160000)], async (page) => {
    await edit(page, 'a');
    await page.locator('#eFor').selectOption('2027-01');
    await page.locator('#entryForm button[type="submit"]').tap();
    await page.waitForTimeout(400);
    assert.equal((await ledger(page)).expenses.find((x) => x.id === 'a').billFor, '2027-01');
    await page.locator('#tabToday').tap();
    assert.match(await billText(page), /Overdue/);
    await edit(page, 'a');
    await page.locator('#eDate').fill('2026-12-29');
    assert.equal(await page.locator('#eFor').inputValue(), '2027-01', 'kept, it was not the date\'s own month');
    await page.locator('#eFor').selectOption('2026-12');
    await page.locator('#entryForm button[type="submit"]').tap();
    await page.waitForTimeout(400);
    await page.locator('#tabToday').tap();
    assert.match(await billText(page), /paid or scheduled/);
    await page.locator('[data-toggle="bills"]').tap();
    assert.match(await billText(page), /Dated 29 Dec/);
    assert.equal(await page.locator('[data-pay="r"]').count(), 0, 'no second payment on offer');
  });
});

test('deleting a bill unties its payments, and Undo ties them again', async () => {
  await withApp([lunch, pay('a', '2026-12-02', 160000, { settles: true })], async (page) => {
    await page.locator('[data-toggle="bills"]').tap();
    await page.locator('[data-bill="r"]').tap();
    await page.waitForTimeout(400);
    await page.locator('#bDelete').tap();
    await page.waitForTimeout(300);
    const e = (await ledger(page)).expenses.find((x) => x.id === 'a');
    assert.deepEqual([e.cat, e.billId], ['bills', undefined]);
    await page.locator('#toastAction').tap();
    const back = (await ledger(page)).expenses.find((x) => x.id === 'a');
    assert.deepEqual([back.billId, back.billFor, back.settles], ['r', '2026-12', true]);
  });
});
