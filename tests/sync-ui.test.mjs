// Google Sheets sync in the app itself. Requests to script.google.com are answered by the real script running in a
// stand-in for Google (fake-google.mjs), so nothing here reaches Google.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fakeGoogle } from './fake-google.mjs';
import { emptySeed, launch, ledger, openApp, plainSeed, ROOT, serve } from './helpers.mjs';

const URL1 = 'https://script.google.com/macros/s/AKfycbxTESTTESTTESTTESTTEST/exec';
const KEY = 'phone-key-0123456789abcdefghij';
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('base64');
let browser;
let site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser.close(); site.server.close(); });

const entry = (id, note, cents, over = {}) => ({ id, created: 1, date: '2026-12-20', note, cat: 'food', cents, ...over });
const backup = (expenses, over = {}) => JSON.stringify({ app: 'pocket-ledger', kind: 'backup', version: 1, exported: '2026-12-20', currency: 'SGD', settings: {}, bills: [], expenses, ...over });
const askPin = (g) => { g.call('linkPhone'); return /(\d{3} \d{3})/.exec(g.alerts[g.alerts.length - 1])[1]; };
const answered = (g, body) => g.post({ v: 2, code: KEY, ...body });
// Something that is already in the sheet, sent by another phone.
function holding(g, data, baseRev = 0) {
  assert.equal(answered(g, { action: 'pair', pin: askPin(g).replace(' ', '') }).ok, true);
  assert.equal(answered(g, { action: 'push', requestId: crypto.randomUUID(), baseRev, data, sum: sha(data) }).ok, true);
}
async function app(g, { seed = plainSeed(), linked = false, ...opts } = {}) {
  const sent = [];
  const net = { down: false };
  if (linked) {
    assert.equal(answered(g, { action: 'pair', pin: askPin(g).replace(' ', '') }).ok, true);
    seed = { ...seed, 'pocket-ledger:device': KEY, 'pocket-ledger:sync': JSON.stringify({ id: 'c1', url: URL1, code: KEY, name: g.ss.getName(), link: '', last: 0, v: 2, rev: 0, acked: null, inflight: null, hold: null }) };
  }
  const { page, ctx } = await openApp(browser, site.url, {
    seed,
    now: new Date('2026-12-22T10:00:00+08:00'),
    ...opts,
    setup: (p) => p.route('https://script.google.com/**', (route) => {
      const body = route.request().postData();
      sent.push({ url: route.request().url(), headers: route.request().headers(), ...JSON.parse(body) });
      if (net.down) return route.abort();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(g.raw(body)) });
    }),
  });
  return { page, ctx, sent, net, pushes: () => sent.filter((b) => b.action === 'push').length };
}
async function openSync(page) {
  await page.click('#settingsBtn');
  await page.click('#sSync');
}
async function connect(page, pin) {
  await openSync(page);
  await page.fill('#gUrl', URL1);
  if (pin) await page.fill('#gPin', pin);
  await page.click('#gConnect');
}
const current = (g) => JSON.parse(answered(g, { action: 'pull' }).data).expenses;
const until = async (ok, ms = 9000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ok()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`Never happened: ${ok}`);
};
const quick = async (page, text) => { await page.fill('#quickInput', text); await page.press('#quickInput', 'Enter'); };
const closeForm = (page) => page.locator('.sheet-head button[data-close]').click();
const status = (page) => page.locator('#gStatus').textContent();

// Mostly waiting for the few quiet seconds before a sync, so they run next to each other.
describe('sync in the app', { concurrency: 4 }, () => {
test('linking with the code from the sheet sends the ledger, and the key only travels in the request body', async () => {
  const g = fakeGoogle({ name: 'My money' });
  const { page, ctx, sent, pushes } = await app(g);
  await connect(page, '');
  await page.waitForFunction(() => /doesn't know this phone/.test(document.getElementById('gPinError').textContent));
  await page.fill('#gPin', askPin(g));
  await page.click('#gConnect');
  await until(() => pushes() === 1);
  await until(async () => /Synced to Google Sheets/.test(await page.locator('#storageNote').textContent()));
  assert.equal(g.sheet('Entries').getLastRow(), 130);
  const { code } = sent[sent.length - 1];
  assert.ok(code.length >= 24);
  for (const r of sent) {
    assert.equal(r.url, URL1);
    assert.ok(!JSON.stringify(r.headers).includes(code));
    assert.equal(r.headers.referer, undefined);
  }
  assert.equal(sent[0].action, 'version');
  assert.equal(sent[0].code, undefined);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('the sheet is in another currency: nothing is brought in, nothing is ever sent, both copies stay', async () => {
  const g = fakeGoogle();
  const usd = backup([entry('u1', 'Diner', 1200)], { currency: 'USD' });
  holding(g, usd);
  const { page, ctx, pushes } = await app(g);
  const was = await ledger(page);
  await connect(page, askPin(g));
  await page.waitForFunction(() => /US dollars|USD/.test(document.getElementById('gMsg').textContent));
  assert.match(await page.locator('#gMsg').textContent(), /Nothing was restored.*Amounts aren't converted/);
  assert.match(await status(page), /Not syncing/);
  assert.ok(await page.locator('#gHold').isVisible());
  await closeForm(page);
  await quick(page, 'kopi 1.80');
  await page.waitForTimeout(3500);
  await page.reload();
  await page.waitForTimeout(2500);
  assert.equal(pushes(), 0);
  assert.equal((await ledger(page)).expenses.length, was.expenses.length + 1);
  assert.match(await page.locator('#storageNote').textContent(), /not syncing, see Settings/);
  g.props.set('linkedPhone', sha(KEY));
  assert.equal(answered(g, { action: 'pull' }).data, usd);
  await ctx.close();
});

test('no room to save the sheet\'s entries: nothing is sent, and trying again works once there is', async () => {
  const g = fakeGoogle();
  holding(g, backup([entry('x1', 'From the sheet', 900)]));
  const { page, ctx, pushes, sent } = await app(g);
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    window.fullUp = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.fullUp && k === 'pocket-ledger:ledger') throw new DOMException('full', 'QuotaExceededError');
      return real.call(this, k, v);
    };
  });
  await connect(page, askPin(g));
  await page.waitForFunction(() => /couldn't save the restored ledger/.test(document.getElementById('gMsg').textContent));
  assert.equal(await page.locator('#eList, .entry-row', { hasText: 'From the sheet' }).count(), 0, 'and nothing half in on screen');
  await page.waitForTimeout(3000);
  assert.equal(pushes(), 0);
  await page.evaluate(() => { window.fullUp = false; });
  await page.click('#gBring');
  await until(() => pushes() === 1);
  await until(() => sent.length && (g.props.get('head') || '').includes('"rev":2'));
  g.props.set('linkedPhone', sha(KEY));
  assert.equal(current(g).length, 130);
  await ctx.close();
});

test('a damaged copy in the sheet is looked over first: leaving it sends nothing', async () => {
  const g = fakeGoogle();
  holding(g, backup([entry('x1', 'Good', 900)]));
  // Something the app can't read but the sheet once took (an older script checked less).
  const bad = backup([entry('x1', 'Good', 900), { id: 'x2', date: 'soon', note: 'Bad', cat: 'food', cents: 5 }]);
  const row = g.sheet('_pocket_ledger_history').cells[0];
  row[1] = `PL|${bad}`;
  const head = JSON.parse(g.props.get('head'));
  head.sum = sha(bad);
  g.props.set('head', JSON.stringify(head));
  row[0] = `PL-COPY|${JSON.stringify({ ...JSON.parse(row[0].slice(8)), sum: head.sum })}`;
  const { page, ctx, pushes } = await app(g);
  await connect(page, askPin(g));
  await page.waitForFunction(() => /Check this backup/.test(document.getElementById('sheetTitle').textContent));
  await closeForm(page);
  await page.waitForTimeout(3000);
  assert.equal(pushes(), 0);
  await openSync(page);
  assert.ok(await page.locator('#gBring').isVisible());
  await page.click('#gBring');
  await page.waitForFunction(() => /Check this backup/.test(document.getElementById('sheetTitle').textContent));
  await page.check('#iConfirm');
  await page.click('#iGo');
  await until(() => pushes() === 1);
  await ctx.close();
});

test('saved on the phone and synced are never mixed up', async () => {
  const g = fakeGoogle();
  const { page, ctx, net, pushes } = await app(g, { linked: true });
  await until(() => pushes() === 1);
  net.down = true;
  await quick(page, 'kopi 1.80');
  assert.match(await page.locator('#storageNote').textContent(), /130 entries.*saved on this phone.*not synced yet/);
  await until(() => pushes() >= 1 && page.locator('#storageNote').textContent().then((t) => /not synced yet/.test(t)));
  await openSync(page);
  await page.waitForFunction(() => /Saved on this phone, not in .* yet/.test(document.getElementById('gStatus').textContent));
  assert.match(await status(page), /Couldn't reach your sheet/);
  assert.equal(current(g).length, 129);
  net.down = false;
  await page.click('#gNow');
  await page.waitForFunction(() => /^Synced to/.test(document.getElementById('gStatus').textContent));
  assert.equal(current(g).length, 130);
  await ctx.close();
});

test('the sheet changed elsewhere: the owner chooses, in two taps, and the replaced copy can be brought back', async () => {
  const g = fakeGoogle();
  const { page, ctx, pushes } = await app(g, { linked: true });
  await until(() => pushes() === 1);
  await until(() => /"rev":1/.test(g.props.get('head') || ''));
  const other = backup([entry('z1', 'Only in the sheet', 777)]);
  assert.equal(answered(g, { action: 'push', requestId: 'other-phone-1', baseRev: 1, data: other, sum: sha(other) }).rev, 2);
  await quick(page, 'kopi 1.80');
  await page.waitForFunction(() => /Not synced to Google Sheets/.test(document.getElementById('toast').textContent));
  assert.equal(current(g).length, 1);
  await openSync(page);
  assert.match(await page.locator('#gHoldText').textContent(), /changed since this phone last synced: it now has 1 entry/);
  await page.click('#gKeep');
  assert.equal(current(g).length, 1, 'one tap changes nothing');
  await page.click('#gKeep');
  await page.waitForFunction(() => /^Synced to/.test(document.getElementById('gStatus').textContent));
  assert.equal(current(g).length, 130);
  assert.ok(await page.locator('#gHold').isHidden());
  await page.click('#gEarlier');
  await page.locator('#gCopyList button', { hasText: '1 entry' }).first().click();
  await page.waitForFunction(() => /Restored 1 entry/.test(document.getElementById('toast').textContent));
  await until(() => current(g).length === 131);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('the examples are never sent; the first real entry is', async () => {
  const g = fakeGoogle();
  const { page, ctx, pushes } = await app(g, { linked: true, seed: {} });
  await page.waitForTimeout(2500);
  assert.equal(pushes(), 0);
  await openSync(page);
  assert.ok(await page.locator('#gNow').isDisabled());
  await closeForm(page);
  await quick(page, 'kopi 1.80');
  await until(() => pushes() === 1);
  await until(() => Boolean(g.props.get('head')));
  assert.deepEqual(current(g).map((e) => e.note), ['Kopi']);
  await ctx.close();
});

test('a ledger that was damaged is never sent by itself, and the sheet can put it right', async () => {
  const g = fakeGoogle();
  holding(g, backup([entry('a1', 'Lunch', 600), entry('a2', 'Dinner', 1600)]));
  const seed = {
    'pocket-ledger:ledger': '{"app":"pocket-ledger","v":2,"rev":7,"started":true,"currency":"SGD","settings":{},"bills":[],"expenses":[{"id":"a1","created":1,"date":"2026-12-20","note":"Lunch","cat":"food","cents":600},{"id":"a2"',
    'pocket-ledger:sync': JSON.stringify({ id: 'c1', url: URL1, code: KEY, name: 'My money', link: '', last: 5, v: 2, rev: 1, acked: 7, inflight: null, hold: null }),
    'pocket-ledger:device': KEY,
  };
  const { page, ctx, pushes } = await app(g, { seed });
  await page.click('#recoveryUse');
  await page.waitForTimeout(3000);
  assert.equal(pushes(), 0);
  assert.equal(current(g).length, 2);
  await openSync(page);
  assert.match(await page.locator('#gHoldText').textContent(), /was damaged/);
  await page.click('#gBring');
  await until(async () => (await ledger(page)).expenses.length === 2);
  await until(() => pushes() === 1);
  await ctx.close();
});

test('unlinked from the sheet: it says so once, and a new code links the phone again', async () => {
  const g = fakeGoogle();
  const { page, ctx, pushes } = await app(g, { linked: true });
  await until(() => pushes() === 1);
  g.call('unlinkPhone');
  await quick(page, 'kopi 1.80');
  await page.waitForFunction(() => /Not synced to Google Sheets/.test(document.getElementById('toast').textContent));
  await openSync(page);
  await page.fill('#gPin2', '12');
  await page.click('#gLink2');
  assert.match(await page.locator('#gPin2Error').textContent(), /6 digits/);
  await page.fill('#gPin2', askPin(g));
  await page.click('#gLink2');
  await page.waitForFunction(() => /^Synced to/.test(document.getElementById('gStatus').textContent));
  assert.equal(current(g).length, 130);
  await ctx.close();
});

test('delete all disconnects without touching the sheet, and Undo connects again', async () => {
  const g = fakeGoogle();
  const { page, ctx, pushes } = await app(g, { linked: true });
  await until(() => pushes() === 1);
  await page.click('#settingsBtn');
  await page.click('#sClear');
  await page.waitForTimeout(1100);
  await page.click('#sClear');
  assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:sync')), null);
  await page.click('#toastAction');
  await page.waitForFunction(() => /Everything is back/.test(document.getElementById('toast').textContent));
  await until(() => pushes() === 2);
  assert.equal(current(g).length, 129);
  await ctx.close();
});

test('the script the app offers is the file itself, and none of it sits in the page', async () => {
  const g = fakeGoogle();
  const { page, ctx } = await app(g, { seed: emptySeed() });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSync(page);
  await page.waitForTimeout(400);
  await page.click('#gCopy');
  await page.waitForFunction(() => /copied/.test(document.getElementById('toast').textContent));
  const script = fs.readFileSync(path.join(ROOT, 'google-sheets-script.txt'), 'utf8');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${script.trim()}\n`);
  assert.ok(!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('function doPost'));
  await ctx.close();
});
});
