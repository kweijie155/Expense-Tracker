// The saved ledger: telling missing from damaged from blocked, saving in one step, moving from the old keys, and
// getting along with other windows. The store tests run in Node with a stand-in for localStorage.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, DAMAGED_KEY, LEDGER_KEY, mergeLedgers, OLD_KEYS, readRecord } from '../js/storage/store.js';
import { parseBackup, planRestore } from '../js/domain/backup.js';
import { fakeArea, launch, ledger, openApp, plainSeed, serve } from './helpers.mjs';

const entry = (id, over = {}) => ({ id, date: '2026-12-20', cents: 500, note: 'Lunch', cat: 'food', created: 1, ...over });
const bill = (id, over = {}) => ({ id, name: 'Rent', cents: 160000, day: 1, freq: 'monthly', month: null, created: 1, ...over });
const ledgerOf = (expenses, over = {}) => ({ started: true, currency: 'SGD', settings: { budget: null, income: null, joint: null, jointSince: null, limits: {} }, bills: [], expenses, ...over });
const oldKeys = (expenses, over = {}) => ({ [OLD_KEYS.expenses]: JSON.stringify(expenses), [OLD_KEYS.bills]: '[]', [OLD_KEYS.settings]: '{}', [OLD_KEYS.currency]: 'SGD', ...over });
let clock = 1000;
const open = (box) => {
  let n = 0;
  return createStore({ area: box.area, now: () => (clock += 1), newId: () => `new${(n += 1)}` });
};

test('nothing saved is a first launch; settings alone still are', () => {
  assert.equal(open(fakeArea()).load().kind, 'first');
  const r = open(fakeArea({ [OLD_KEYS.settings]: '{"budget":120000}' })).load();
  assert.equal(r.kind, 'ok');
  assert.equal(r.ledger.started, false);
  assert.equal(r.ledger.settings.budget, 120000);
});

test('storage that cannot be read is blocked, never a first launch', () => {
  const box = fakeArea(oldKeys([entry('a')]));
  box.blocked = true;
  const s = open(box);
  const r = s.load();
  assert.equal(r.kind, 'blocked');
  assert.equal(r.ledger.started, true, 'so no examples are shown over a ledger that may exist');
  assert.equal(s.save(ledgerOf([entry('b')])).ok, false);
  box.blocked = false;
  const kept = s.save(ledgerOf([entry('b')]));
  assert.equal(kept.ok, true);
});

test('moving from the old keys keeps them untouched, reads back what it wrote, and happens once', () => {
  const before = oldKeys([entry('a'), entry('b', { cents: 700 })], { [OLD_KEYS.bills]: JSON.stringify([bill('r')]) });
  const box = fakeArea(before);
  const r = open(box).load();
  assert.equal(r.kind, 'ok');
  assert.equal(r.moved, true);
  for (const [k, v] of Object.entries(before)) assert.equal(box.map.get(k), v, `${k} is as it was`);
  const text = box.map.get(LEDGER_KEY);
  const again = open(box).load();
  assert.equal(again.ledger.expenses.length, 2);
  assert.equal(box.map.get(LEDGER_KEY), text, 'loading again changes nothing');
  assert.deepEqual(box.writes, [LEDGER_KEY], 'one write in all');
});

test('a move that cannot be saved leaves the old keys as the ledger and is tried again', () => {
  const box = fakeArea(oldKeys([entry('a')]));
  box.full = true;
  const r = open(box).load();
  assert.equal(r.kind, 'ok');
  assert.equal(r.moved, false);
  assert.equal(r.ledger.expenses.length, 1);
  assert.equal(box.map.has(LEDGER_KEY), false);
  box.full = false;
  assert.equal(open(box).load().moved, true);
});

test('a save is one write; one that fails leaves the last good ledger in place', () => {
  const box = fakeArea();
  const s = open(box);
  s.load();
  assert.equal(s.save(ledgerOf([entry('a')])).ok, true);
  assert.equal(box.writes.length, 1);
  const good = box.map.get(LEDGER_KEY);
  box.full = true;
  const r = s.save(ledgerOf([entry('a'), entry('b')]), 1);
  assert.deepEqual([r.ok, r.why], [false, 'full']);
  assert.equal(box.map.get(LEDGER_KEY), good);
  // Reading still works, which says nothing about whether the latest change is saved.
  assert.equal(readRecord(box.map.get(LEDGER_KEY)).ledger.expenses.length, 1);
  box.full = false;
  assert.equal(s.save(ledgerOf([entry('a'), entry('b')]), r.rev).ok, true);
});

test('damaged data is reported with what can still be read, and is never written over', () => {
  const text = JSON.stringify({ app: 'pocket-ledger', v: 2, rev: 9, started: true, currency: 'SGD', settings: {}, bills: [bill('r')], expenses: [entry('a'), entry('b')], old: {} });
  const cut = text.slice(0, text.indexOf('"id":"b"') + 20);
  const cases = {
    'cut short': [cut, 1, 1],
    'not JSON': ['%%%', 0, 0],
    'wrong type': [JSON.stringify({ app: 'pocket-ledger', v: 2, currency: 'SGD', settings: {}, bills: [], expenses: { a: 1 } }), 0, 0],
    'a bad date': [text.replace('2026-12-20', '2026-13-45'), 1, 1],
    'a bad amount': [text.replace('"cents":500', '"cents":"5"'), 1, 1],
  };
  for (const [name, [raw, entries, bills]] of Object.entries(cases)) {
    const box = fakeArea({ [LEDGER_KEY]: raw });
    const s = open(box);
    const r = s.load();
    assert.equal(r.kind, 'damaged', name);
    assert.deepEqual([r.ledger.expenses.length, r.ledger.bills.length], [entries, bills], name);
    assert.equal(s.save(ledgerOf([entry('z')])).ok, false, `${name}: saving is refused`);
    assert.equal(box.map.get(LEDGER_KEY), raw, `${name}: left as found`);
    assert.equal(s.damagedCopy().raw[LEDGER_KEY], raw, `${name}: can be saved as a file`);
  }
});

test('carrying on after damage sets the damaged text aside first, or needs it saved elsewhere', () => {
  const box = fakeArea({ [LEDGER_KEY]: '{"app":"pocket' });
  const s = open(box);
  s.load();
  box.full = true;
  assert.equal(s.replaceDamaged(ledgerOf([])).why, 'aside');
  assert.equal(box.map.get(LEDGER_KEY), '{"app":"pocket');
  box.full = false;
  assert.equal(s.replaceDamaged(ledgerOf([entry('a')])).ok, true);
  assert.equal(JSON.parse(box.map.get(DAMAGED_KEY))[0].raw[LEDGER_KEY], '{"app":"pocket');
  assert.equal(open(box).load().ledger.expenses.length, 1);
});

test('a copy the owner saved is no reason to keep nothing here, unless there is no room for both', () => {
  const raw = '{"app":"pocket';
  const box = fakeArea({ [LEDGER_KEY]: raw });
  const s = open(box);
  s.load();
  assert.equal(s.replaceDamaged(ledgerOf([]), { kept: true }).ok, true);
  assert.equal(JSON.parse(box.map.get(DAMAGED_KEY))[0].raw[LEDGER_KEY], raw);

  // Room for the ledger or for the damaged text, not for both.
  const tight = fakeArea({ [LEDGER_KEY]: raw });
  const real = tight.area;
  tight.area = () => ({ ...real(), setItem: (k, v) => { if (k === LEDGER_KEY && tight.map.has(DAMAGED_KEY)) throw new Error('QuotaExceededError'); real().setItem(k, v); } });
  const t = open(tight);
  t.load();
  assert.equal(t.replaceDamaged(ledgerOf([])).why, 'full');
  assert.deepEqual([tight.map.get(LEDGER_KEY), tight.map.has(DAMAGED_KEY)], [raw, false], 'nothing changed');
  assert.equal(t.replaceDamaged(ledgerOf([]), { kept: true }).ok, true);
});

test('damage in the old keys leaves them alone too', () => {
  const list = JSON.stringify([entry('a'), entry('b'), entry('c')]);
  const box = fakeArea({ ...oldKeys([]), [OLD_KEYS.expenses]: list.slice(0, -30) });
  const s = open(box);
  const r = s.load();
  assert.equal(r.kind, 'damaged');
  assert.equal(r.ledger.expenses.length, 2);
  assert.equal(box.map.has(LEDGER_KEY), false);
  assert.equal(s.replaceDamaged(r.ledger).ok, true);
  assert.equal(box.map.get(OLD_KEYS.expenses), list.slice(0, -30));
  assert.equal(open(box).load().kind, 'ok');
});

test('a record from a newer version is left alone', () => {
  const raw = JSON.stringify({ app: 'pocket-ledger', v: 3, expenses: 'anything' });
  const box = fakeArea({ [LEDGER_KEY]: raw });
  const s = open(box);
  assert.equal(s.load().kind, 'newer');
  assert.equal(s.save(ledgerOf([entry('a')])).ok, false);
  assert.equal(box.map.get(LEDGER_KEY), raw);
});

test('ids: the same record twice comes in once, two records sharing an id both stay', () => {
  const r = readRecord(JSON.stringify({ app: 'pocket-ledger', v: 2, currency: 'SGD', settings: {}, bills: [], expenses: [entry('a'), entry('a'), entry('a', { cents: 900 })] }), () => 'fresh');
  assert.deepEqual(r.ledger.expenses.map((e) => [e.id, e.cents]), [['a', 500], ['fresh', 900]]);
});

test('a payment only keeps its bill while that bill exists and it is under Bills', () => {
  const r = readRecord(JSON.stringify({ app: 'pocket-ledger', v: 2, currency: 'SGD', settings: {}, bills: [bill('r')], expenses: [entry('a', { cat: 'bills', billId: 'r' }), entry('b', { cat: 'food', billId: 'r' }), entry('c', { cat: 'bills', billId: 'gone' })] }));
  assert.equal(r.kind, 'ok');
  assert.deepEqual(r.ledger.expenses.map((e) => e.billId || null), ['r', null, null]);
});

test('two windows: both keep what the other did', () => {
  const box = fakeArea();
  const one = open(box);
  const two = open(box);
  one.load();
  one.save(ledgerOf([entry('a'), entry('b')]));
  two.load();
  one.save(ledgerOf([entry('a'), entry('b'), entry('c')]), 1);
  const r = two.save(ledgerOf([entry('b', { cents: 999 })]), 1);
  assert.equal(r.ok, true);
  assert.deepEqual(r.merged.expenses.map((e) => [e.id, e.cents]), [['b', 999], ['c', 500]], 'a deleted, b edited, c added elsewhere');
  assert.equal(r.rev, 3);
});

test('two windows: what counts is what an entry says, not the order its fields are in', () => {
  const box = fakeArea();
  const one = open(box);
  const two = open(box);
  one.load();
  // As the log field makes them: with their fields in another order than a saved entry is read back in.
  const made = (id) => ({ id, created: 1, date: '2026-12-20', note: 'Lunch', cat: 'food', cents: 500 });
  one.save(ledgerOf([made('a'), made('b')]));
  const saved = two.load().ledger.expenses;
  two.save(ledgerOf([{ ...saved[1], cents: 999 }]), 1); // the other window deletes a and changes b
  const r = one.save(ledgerOf([made('a'), made('b'), made('c')]), 1); // this one only adds c
  assert.deepEqual(r.merged.expenses.map((e) => [e.id, e.cents]), [['b', 999], ['c', 500]]);
});
test('two windows: a change beats a delete, and settings merge one by one', () => {
  const base = ledgerOf([entry('a'), entry('b')]);
  const mine = { ...ledgerOf([entry('b')]), settings: { ...base.settings, budget: 1000 } };
  const theirs = { ...ledgerOf([entry('a', { cents: 42 }), entry('b')]), settings: { ...base.settings, income: 2000 } };
  const m = mergeLedgers(base, mine, theirs);
  assert.deepEqual(m.expenses.map((e) => e.cents), [42, 500]);
  assert.deepEqual([m.settings.budget, m.settings.income], [1000, 2000]);
});

test('an older copy of the app writing to the old keys cannot undo anything; what it adds comes over once', () => {
  const box = fakeArea(oldKeys([entry('a'), entry('b')]));
  const s = open(box);
  const l = s.load();
  s.save(ledgerOf([entry('a')]), l.rev); // b deleted in this version
  // The old copy still has a and b, and logs c.
  box.map.set(OLD_KEYS.expenses, JSON.stringify([entry('a'), entry('b'), entry('c', { created: clock + 50 })]));
  clock += 100;
  const r = open(box).load();
  assert.deepEqual(r.ledger.expenses.map((e) => e.id), ['a', 'c']);
  assert.equal(r.broughtOver, 1);
  const later = open(box);
  const x = later.load();
  later.save(ledgerOf([entry('a')]), x.rev); // c deleted here
  assert.deepEqual(open(box).load().ledger.expenses.map((e) => e.id), ['a'], 'and stays deleted');
});

test('backups: refused outright when they are not whole, and every problem counted', () => {
  const b = { app: 'pocket-ledger', kind: 'backup', version: 1, exported: '2026-12-01', currency: 'SGD', settings: {}, bills: [bill('r')], expenses: [entry('a')] };
  const read = (over) => parseBackup(JSON.stringify({ ...b, ...over }), () => 'fresh');
  assert.match(parseBackup('{"app":').error, /cut short/);
  assert.match(read({ kind: 'export' }).error, /isn't a Pocket Ledger backup/);
  assert.match(read({ version: 2 }).error, /newer/);
  assert.match(read({ version: '1' }).error, /isn't a Pocket Ledger backup/);
  assert.match(read({ expenses: {} }).error, /damaged/);
  assert.match(read({ bills: undefined }).error, /damaged/);
  assert.match(read({ currency: 'XYZ' }).error, /XYZ/);
  assert.equal(read({}).needsOk, false);
  const bad = read({ expenses: [entry('a'), entry('a'), entry('a', { cents: 9 }), entry('c', { date: 'soon' }), entry('d', { billId: 'nobody', cat: 'bills' })] });
  assert.equal(bad.needsOk, true);
  assert.deepEqual(bad.issues, { entries: 1, bills: 0, settings: 0, twins: 1, renamed: 1, links: 1, currency: false });
  assert.equal(read({ currency: undefined }).issues.currency, true);
});

test('restoring: currencies never mix, an empty ledger takes the backup\'s, and old amounts are not relabelled', () => {
  const backup = parseBackup(JSON.stringify({ app: 'pocket-ledger', kind: 'backup', version: 1, currency: 'USD', settings: { budget: 90000 }, bills: [], expenses: [entry('x')] })).backup;
  const cur = { examples: false, ...ledgerOf([entry('a')]) };
  assert.deepEqual(planRestore(cur, backup), { blocked: 'currency', currency: 'USD' });
  const empty = { examples: false, ...ledgerOf([]), settings: { budget: 120000, income: 420000, joint: null, jointSince: null, limits: { food: 100 } } };
  const p = planRestore(empty, backup);
  assert.equal(p.ledger.currency, 'USD');
  assert.deepEqual([p.ledger.settings.budget, p.ledger.settings.income, p.ledger.settings.limits], [90000, null, {}]);
  assert.deepEqual(p.cleared, ['income', 'limits']);
});

/* In the browser */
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
const NOW = new Date('2026-12-22T10:00:00+08:00');
async function withApp(opts, fn) {
  const { ctx, page } = await openApp(browser, url, { now: NOW, ...opts });
  try {
    await fn(page);
    assert.deepEqual(page.errors, []);
  } finally {
    await ctx.close();
  }
}
const log = async (page, text) => {
  await page.locator('#quickInput').fill(text);
  await page.locator('#quickAdd').tap();
};

test('damaged data opens the recovery screen, not the examples; carrying on keeps what can be read', async () => {
  const seed = plainSeed();
  const whole = JSON.parse(seed['pocket-ledger:expenses']).length;
  seed['pocket-ledger:expenses'] = seed['pocket-ledger:expenses'].slice(0, -40);
  await withApp({ seed }, async (page) => {
    assert.ok(await page.locator('#recoveryCard').isVisible());
    assert.ok(await page.locator('#quickForm').isHidden(), 'nothing can be logged over it');
    assert.ok(await page.locator('#tabbar').isHidden());
    assert.match(await page.locator('#recoveryFound').innerText(), new RegExp(`${whole - 1} entries and 4 bills can still be read`));
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger')), null, 'nothing was saved by itself');
    await page.locator('#recoveryUse').tap();
    assert.ok(await page.locator('#recoveryCard').isHidden());
    assert.equal((await ledger(page)).expenses.length, whole - 1);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:expenses').length), seed['pocket-ledger:expenses'].length, 'the damaged text is still there');
  });
});

test('starting empty after damage takes two taps, and the damaged ledger can still be saved from Settings', async () => {
  await withApp({ seed: { 'pocket-ledger:ledger': '{"app":"pocket-ledger","v":2,"expenses":[{"id":"a"' } }, async (page) => {
    await page.locator('#recoveryEmpty').tap();
    assert.ok(await page.locator('#recoveryCard').isVisible());
    await page.locator('#recoveryEmpty').tap();
    assert.ok(await page.locator('#recoveryCard').isHidden());
    assert.deepEqual((await ledger(page)).expenses, []);
    await page.locator('#settingsBtn').tap();
    await page.waitForTimeout(400);
    assert.ok(await page.locator('#sAside').isVisible());
  });
});

test('a copy that was only shown, not copied, does not count as saved', async () => {
  await withApp({ seed: { 'pocket-ledger:ledger': '{"app":"pocket-ledger","v":2,"expenses":[{"id":"a"' }, setup: (page) => page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
    document.execCommand = () => false;
    window.claude = {};
  }) }, async (page) => {
    const ok = await page.evaluate(async () => (await import('./js/ui/export.js')).copyText('x', 'Copied.', 'Copy it'));
    assert.equal(ok, false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.locator('#recoveryEmpty').tap();
    await page.locator('#recoveryEmpty').tap();
    assert.match(await page.locator('#toastMsg').innerText(), /damaged data is kept: see Settings/);
    assert.match(await page.evaluate(() => localStorage.getItem('pocket-ledger:damaged')), /expenses/);
  });
});

test('a change that cannot be saved keeps its warning until that change is saved, whatever else saves fine', async () => {
  await withApp({ seed: plainSeed() }, async (page) => {
    await page.evaluate(() => {
      const real = Storage.prototype.setItem;
      window.full = true;
      Storage.prototype.setItem = function (k, v) {
        if (window.full && k === 'pocket-ledger:ledger') throw new DOMException('full', 'QuotaExceededError');
        return real.call(this, k, v);
      };
    });
    await log(page, 'kopi 1.80');
    assert.ok(await page.locator('#quickDone.is-warn').isVisible());
    assert.match(await page.locator('#storageBannerText').innerText(), /aren't saved yet/);
    // A small preference saves without trouble. That says nothing about the entry.
    await page.locator('#tabMonth').tap();
    await page.locator('#calScope [data-scope="all"]').tap();
    assert.ok(await page.locator('#storageBanner').isVisible(), 'still warned');
    await page.evaluate(() => { window.full = false; document.dispatchEvent(new Event('visibilitychange')); });
    assert.ok(await page.locator('#storageBanner').isHidden(), 'gone once it is saved');
    assert.ok((await ledger(page)).expenses.some((e) => e.note === 'Kopi' && e.date === '2026-12-22'));
  });
});

test('a restore that cannot be saved changes nothing', async () => {
  await withApp({ seed: plainSeed() }, async (page) => {
    const was = await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger'));
    const footer = await page.locator('#storageNote').innerText();
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await page.locator('#settingsBtn').tap();
    await page.waitForTimeout(400);
    const file = JSON.stringify({ app: 'pocket-ledger', kind: 'backup', version: 1, currency: 'SGD', settings: {}, bills: [], expenses: [entry('new', { note: 'From the backup' })] });
    await page.locator('#sImport').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(file) });
    await page.locator('#iLead').waitFor();
    assert.match(await page.locator('#iLead').innerText(), /nothing was changed/);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger')), was);
    await page.locator('#iCancel').tap();
    await page.waitForTimeout(300);
    assert.ok(await page.locator('#storageBanner').isHidden(), 'and nothing on screen is waiting to be saved');
    await page.locator('#tabMonth').tap();
    assert.doesNotMatch(await page.locator('#ledger').innerText(), /From the backup/);
    assert.match(footer, /129 entries/);
  });
});

test('a damaged backup is shown before anything is restored, and Cancel leaves everything alone', async () => {
  await withApp({ seed: plainSeed() }, async (page) => {
    const was = await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger'));
    const file = JSON.stringify({ app: 'pocket-ledger', kind: 'backup', version: 1, currency: 'SGD', settings: {}, bills: [], expenses: [entry('n1', { note: 'Good row' }), entry('n2', { date: 'nope' })] });
    const pick = async () => {
      await page.locator('#settingsBtn').tap();
      await page.waitForTimeout(400);
      await page.locator('#sImport').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(file) });
      await page.locator('#iLead').waitFor();
    };
    await pick();
    assert.match(await page.locator('#iLead').innerText(), /1 entry in it can't be read/);
    await page.locator('#iCancel').tap();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger')), was);
    await pick();
    await page.locator('#iGo').tap();
    assert.match(await page.locator('#iError').innerText(), /Tick the box/);
    await page.locator('#iConfirm').check();
    await page.locator('#iGo').tap();
    await page.waitForTimeout(400);
    assert.ok((await ledger(page)).expenses.some((e) => e.note === 'Good row'));
  });
});

test('a backup in another currency is refused before anything changes', async () => {
  await withApp({ seed: plainSeed() }, async (page) => {
    const was = await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger'));
    await page.locator('#settingsBtn').tap();
    await page.waitForTimeout(400);
    const file = JSON.stringify({ app: 'pocket-ledger', kind: 'backup', version: 1, currency: 'USD', settings: {}, bills: [], expenses: [entry('u')] });
    await page.locator('#sImport').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(file) });
    await page.locator('#iLead').waitFor();
    assert.match(await page.locator('#iLead').innerText(), /US\$ \(USD\) and this ledger is in S\$ \(SGD\)/);
    assert.ok(await page.locator('#iGo').isHidden());
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-ledger:ledger')), was);
  });
});
