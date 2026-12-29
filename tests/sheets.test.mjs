// Google Sheets sync, away from the page: the real script in a stand-in for Google (fake-google.mjs) and the app's own
// sync engine talking to it. This checks our logic. It says nothing about Google itself, which can only be tried on a
// real sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { makeBackup, parseBackup } from '../js/domain/backup.js';
import { CAT_COLOR, CAT_LABEL } from '../js/domain/categories.js';
import { takeBack } from '../js/domain/refunds.js';
import { createSync, OLD_SYNC_KEY, SYNC_KEY } from '../js/sync/engine.js';
import { fakeGoogle } from './fake-google.mjs';
import { ROOT } from './helpers.mjs';

const V1 = fs.readFileSync(path.join(ROOT, 'tests/google-sheets-script-v1.txt'), 'utf8');
const CODE = 'phone-one-0123456789abcdefghij';
const OTHER = 'phone-two-0123456789abcdefghij';
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('base64');
const entry = (id, over = {}) => ({ id, date: '2026-12-20', cents: 500, note: 'Lunch', cat: 'food', created: 1, ...over });
const backupOf = (expenses, over = {}) => ({ app: 'pocket-ledger', kind: 'backup', version: 1, exported: '2026-12-22', currency: 'SGD', settings: {}, bills: [], expenses, ...over });
const pinOf = (g) => /(\d{3}) (\d{3})/.exec(g.alerts[g.alerts.length - 1]).slice(1).join('');
function linked(opts) {
  const g = fakeGoogle(opts);
  g.call('linkPhone');
  assert.equal(g.post({ v: 2, action: 'pair', code: CODE, pin: pinOf(g) }).ok, true);
  return g;
}
let seq = 0;
function pushTo(g, backup, baseRev, over = {}) {
  const data = typeof backup === 'string' ? backup : JSON.stringify(backup);
  return g.post({ v: 2, action: 'push', code: CODE, requestId: `request-${(seq += 1)}`, baseRev, data, sum: sha(data), ...over });
}
const props = (g) => JSON.stringify([...g.props].sort());

/* The script: who is accepted */

test('a request that is refused never links a phone or changes anything', () => {
  const g = fakeGoogle();
  const was = props(g);
  const data = JSON.stringify(backupOf([entry('a')]));
  const bad = [
    undefined, '', '{', '[]', '"x"', JSON.stringify({ code: CODE }), JSON.stringify({ v: 2, action: 'explode', code: CODE }), JSON.stringify({ v: 2, action: 'hello', code: 'short' }), JSON.stringify({ v: 2, action: 'hello' }),
    JSON.stringify({ v: 2, action: 'hello', code: CODE }), JSON.stringify({ v: 2, action: 'pull', code: CODE }), JSON.stringify({ v: 2, action: 'push', code: CODE, requestId: 'request-x', baseRev: 0, data, sum: sha(data) }),
    JSON.stringify({ v: 2, action: 'pair', code: CODE, pin: '123456' }), JSON.stringify({ v: 2, action: 'pair', code: CODE }), JSON.stringify({ action: 'hello', code: CODE }), JSON.stringify({ v: 3, action: 'hello', code: CODE }), 'x'.repeat(8000001),
  ];
  for (const body of bad) assert.equal(g.raw(body).ok, false, String(body).slice(0, 60));
  assert.equal(props(g), was);
  assert.equal(g.sheets.length, 1);
});

test('linking takes a code from the sheet, once, for 15 minutes and 5 tries', () => {
  let now = 1000000;
  const g = fakeGoogle({ now: () => now });
  const pair = (pin, code = CODE) => g.post({ v: 2, action: 'pair', code, pin });
  assert.equal(pair('000000').error, 'pair-closed', 'not before the owner asks for a code');
  g.call('linkPhone');
  const pin = pinOf(g);
  const wrong = pin === '111111' ? '222222' : '111111';
  assert.equal(pair(wrong).error, 'pair-wrong');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).error, 'not-linked', 'a wrong code links nothing');
  assert.equal(pair(pin).ok, true);
  assert.equal(pair(pin, OTHER).error, 'pair-closed', 'used up');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).ok, true);
  assert.equal(g.post({ v: 2, action: 'pull', code: OTHER }).error, 'other-device');
  assert.ok(!props(g).includes(CODE), 'the key itself is not kept');
  assert.ok(!props(g).includes(pin), 'nor the code');

  g.call('linkPhone');
  now += 15 * 60000 + 1;
  assert.equal(pair(pinOf(g), OTHER).error, 'pair-closed', 'too late');
  g.call('linkPhone');
  const next = pinOf(g);
  const off = next === '111111' ? '222222' : '111111';
  for (let i = 0; i < 4; i++) assert.equal(pair(off, OTHER).error, 'pair-wrong');
  assert.equal(pair(off, OTHER).error, 'pair-closed');
  assert.equal(pair(next, OTHER).error, 'pair-closed', 'the right code no longer works after 5 wrong ones');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).ok, true, 'and the linked phone was never dropped');

  g.call('unlinkPhone');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).error, 'not-linked');
});

test('versions: a phone linked by the earlier script stays linked, an earlier app is turned away', () => {
  const g = fakeGoogle();
  g.props.set('phoneCode', CODE);
  assert.deepEqual([g.post({ action: 'push', code: CODE, backup: backupOf([entry('a')]) }).error, g.post({ v: 9, action: 'hello', code: CODE }).error], ['old-app', 'version']);
  assert.equal(g.props.get('phoneCode'), CODE, 'refusing changed nothing');
  assert.equal(g.post({ v: 2, action: 'hello', code: OTHER }).error, 'other-device');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).ok, true);
  assert.equal(g.props.has('phoneCode'), false, 'its key is now kept as a fingerprint');
  assert.equal(g.post({ v: 2, action: 'hello', code: CODE }).ok, true);
  assert.deepEqual(g.post({ action: 'version' }), { ok: true, protocol: 2 });
});

/* The script: what it saves */

test('every field is checked before anything is written', () => {
  const g = linked();
  const bad = {
    kind: { kind: 'export' }, currency: { currency: 'S$' }, expenses: { expenses: {} }, bills: { bills: null }, settings: { settings: [] },
    'expenses[0].date': { expenses: [entry('a', { date: '2026-02-31' })] }, 'expenses[0].cents': { expenses: [entry('a', { cents: 1.5 })] }, 'expenses[1].id': { expenses: [entry('a'), entry('a')] },
    'expenses[0].note': { expenses: [entry('a', { note: { x: 1 } })] }, 'bills[0].day': { bills: [{ id: 'b', name: 'R', cents: 1, day: 40, freq: 'monthly' }] }, 'settings.budget': { settings: { budget: -1 } },
  };
  for (const [at, over] of Object.entries(bad)) {
    const r = pushTo(g, backupOf([entry('a')], over), 0);
    assert.deepEqual([r.error, r.at], ['bad-data', at]);
  }
  assert.equal(pushTo(g, backupOf([entry('a')]), 0, { sum: 'nope' }).error, 'bad-request', 'text that arrived changed');
  assert.equal(g.sheets.length, 1);
  assert.equal(g.props.has('head'), false);
});

test('a formula in a description stays text', () => {
  const g = linked();
  const evil = ['=IMPORTXML("http://x")', '+1', '-1', '@x'];
  assert.equal(pushTo(g, backupOf(evil.map((note, i) => entry(`e${i}`, { note })), { bills: [{ id: 'b', name: '=1+1', cents: 5, day: 1, freq: 'monthly', month: null }] }), 0).ok, true);
  for (const s of g.sheets) assert.deepEqual(s.formulas || [], [], s.name);
});

test('a purchase that was partly refunded comes back from the sheet as it was', () => {
  const g = linked();
  const bought = entry('a', { note: 'Uniqlo', cat: 'shopping', cents: 5990 });
  const expenses = takeBack([bought, entry('b')], [], 'a', 3990, '2026-12-22');
  const backup = makeBackup({ expenses, bills: [], settings: { budget: null, income: null, joint: null, limits: {} }, currency: 'SGD', today: new Date(2026, 11, 22) });
  assert.equal(pushTo(g, backup, 0).ok, true);
  const back = parseBackup(g.post({ v: 2, action: 'pull', code: CODE }).data, () => 'new');
  assert.deepEqual(back.backup.expenses.map((e) => [e.id, e.cents, e.back]), [['a', 2000, 3990], ['b', 500, undefined]]);
});

test('a push built on an old copy is refused, and the answer says what is there', () => {
  const g = linked();
  assert.equal(pushTo(g, backupOf([entry('a')]), 0).rev, 1);
  assert.equal(pushTo(g, backupOf([entry('a'), entry('b')]), 1).rev, 2);
  const r = pushTo(g, backupOf([entry('x')]), 1);
  assert.deepEqual([r.error, r.rev, r.stored.entries], ['conflict', 2, 2]);
  assert.equal(JSON.parse(g.post({ v: 2, action: 'pull', code: CODE }).data).expenses.length, 2);
  assert.equal(pushTo(g, backupOf([]), 2).error, 'would-erase');
  assert.equal(pushTo(g, backupOf([]), 2, { force: true }).ok, true);
});

test('the same push twice is saved once', () => {
  const g = linked();
  const one = pushTo(g, backupOf([entry('a')]), 0, { requestId: 'same-request' });
  const two = pushTo(g, backupOf([entry('a')]), 0, { requestId: 'same-request' });
  assert.deepEqual([one.rev, two.rev, two.repeated], [1, 1, true]);
  assert.equal(g.post({ v: 2, action: 'copies', code: CODE }).copies.length, 1);
  assert.equal(g.post({ v: 2, action: 'status', code: CODE, requestId: 'same-request' }).done, 1);
  assert.equal(g.post({ v: 2, action: 'status', code: CODE, requestId: 'never-arrived' }).done, null);
});

test('when saving breaks off, the sheet keeps the copy it had; when only the tabs fail, they can be drawn again', () => {
  const g = linked();
  pushTo(g, backupOf([entry('a')]), 0);
  const history = g.sheet('_pocket_ledger_history');
  history.fail = () => true;
  assert.deepEqual(pushTo(g, backupOf([entry('a'), entry('b')]), 1), { ok: false, error: 'script-error' }, 'and says nothing about the data');
  history.fail = null;
  const now = g.post({ v: 2, action: 'pull', code: CODE });
  assert.deepEqual([now.rev, JSON.parse(now.data).expenses.length], [1, 1]);
  g.sheet('Entries').fail = () => true;
  const r = pushTo(g, backupOf([entry('a'), entry('b')]), 1);
  assert.deepEqual([r.ok, r.rev, r.tabs], [true, 2, false]);
  g.sheet('Entries').fail = null;
  assert.equal(g.post({ v: 2, action: 'redraw', code: CODE }).tabs, true);
  assert.equal(g.sheet('Entries').getLastRow(), 3);
});

test('a current copy that was tampered with is never handed out as good', () => {
  const g = linked();
  pushTo(g, backupOf([entry('a')]), 0);
  g.sheet('_pocket_ledger_history').cells[0][1] = 'PL|{"app":"pocket-ledger"}';
  assert.equal(JSON.parse(g.post({ v: 2, action: 'pull', code: CODE }).data).expenses.length, 1, 'the second copy of it still reads');
  g.sheet('_pocket_ledger_backup').cells[1][0] = 'PL|{}';
  assert.equal(g.post({ v: 2, action: 'pull', code: CODE }).error, 'stored-damaged');
});

test('earlier copies: the last 5 and one for each of 10 days, and each can be restored', () => {
  let now = Date.parse('2026-12-01T02:00:00Z');
  const g = linked({ now: () => now });
  let rev = 0;
  for (let d = 0; d < 20; d++) {
    for (let k = 0; k < 7; k++) {
      rev = pushTo(g, backupOf(Array.from({ length: d + 1 }, (_, i) => entry(`d${i}`, { cents: 100 + k }))), rev).rev;
      now += 60000;
    }
    now += 24 * 3600000 - 7 * 60000;
  }
  const { copies } = g.post({ v: 2, action: 'copies', code: CODE });
  assert.equal(copies.length, 15);
  assert.equal(copies.filter((c) => c.current).length, 1);
  assert.deepEqual(copies.slice(0, 6).map((c) => c.entries), [20, 20, 20, 20, 20, 19]);
  assert.equal(new Set(copies.slice(5).map((c) => c.syncedAt.slice(0, 10))).size, 10);
  const old = g.post({ v: 2, action: 'pull', code: CODE, copy: copies[14].id });
  assert.equal(JSON.parse(old.data).expenses.length, copies[14].entries);
  assert.equal(g.post({ v: 2, action: 'pull', code: CODE, copy: '00000000-0000' }).error, 'copy-gone');
});

test('more entries than a new tab has rows, and more text than a cell holds', () => {
  const g = linked();
  const list = Array.from({ length: 2500 }, (_, i) => entry(`id-${i}`, { note: `Lunch 🍜 ${i}` }));
  assert.equal(pushTo(g, backupOf(list), 0).tabs, true);
  assert.equal(g.sheet('Entries').getLastRow(), 2501);
  assert.deepEqual(JSON.parse(g.post({ v: 2, action: 'pull', code: CODE }).data).expenses, list);
});

test('the first sync after updating the script keeps what the earlier one had, and going back still reads', () => {
  const g = fakeGoogle({ script: V1 });
  assert.equal(g.post({ action: 'push', code: CODE, backup: backupOf([entry('a'), entry('b')]) }).ok, true);
  const h = fakeGoogle();
  h.sheets.splice(0, h.sheets.length, ...g.sheets);
  h.props.set('phoneCode', CODE);
  const hello = h.post({ v: 2, action: 'hello', code: CODE });
  assert.deepEqual([hello.rev, hello.stored.entries], [0, 2]);
  assert.equal(JSON.parse(h.post({ v: 2, action: 'pull', code: CODE }).data).expenses.length, 2);
  assert.equal(pushTo(h, backupOf([entry('a')]), 0).rev, 1);
  const { copies } = h.post({ v: 2, action: 'copies', code: CODE });
  assert.deepEqual(copies.map((c) => c.entries), [1, 2]);
  // Back to the earlier script: it links again and reads the newest copy.
  const back = fakeGoogle({ script: V1 });
  back.sheets.splice(0, back.sheets.length, ...h.sheets);
  assert.equal(back.post({ action: 'pull', code: CODE }).backup.expenses.length, 1);
});

test('an old copy that cannot be read is not replaced unless the owner says so, and is set aside then', () => {
  const g = linked();
  const tab = g.ss.insertSheet('_pocket_ledger_backup');
  tab.getRange(1, 1, 2, 1).setValues([['PL-META|{"entries":40,"bills":1,"parts":1}'], ['PL|{"app":"pock']]);
  assert.equal(pushTo(g, backupOf([entry('a')]), 0).error, 'stored-damaged');
  assert.equal(pushTo(g, backupOf([entry('a')]), 0, { force: true }).ok, true);
  assert.equal(g.sheets.find((s) => /_damaged_/.test(s.name)).cells[1][0], 'PL|{"app":"pock');
});

test('the categories and colours are the same in the app and the script', () => {
  const g = fakeGoogle();
  const src = fs.readFileSync(path.join(ROOT, 'google-sheets-script.txt'), 'utf8');
  const cats = [...src.matchAll(/^ {2}\['(\w+)', '([^']+)', '(#[0-9a-f]{6})'\],$/gm)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(new Map(cats.map(([id, , c]) => [id, c])), new Map(Object.entries(CAT_COLOR)));
  for (const [id, name] of cats) assert.equal(name, CAT_LABEL[id]);
  assert.ok(g);
});

/* The app's side */

function phone(g, over = {}) {
  const saved = new Map(Object.entries(over.saved || {}));
  const timers = new Map();
  let n = 0;
  let t = 1700000000000;
  const p = {
    g, saved, timers, ledger: { ready: true, rev: 1, expenses: [entry('a')] }, before: null, after: null, sent: [],
    advance(ms) {
      t += ms;
      for (const [id, x] of [...timers]) if (x.at <= t) { timers.delete(id); x.fn(); }
    },
  };
  p.sync = createSync({
    urlOk: (u) => /^https:/.test(u || ''),
    deviceCode: () => CODE,
    newId: () => `id-${String((n += 1)).padStart(8, '0')}`,
    store: { get: (k) => (saved.has(k) ? JSON.parse(saved.get(k)) : null), set: (k, v) => { saved.set(k, JSON.stringify(v)); return true; }, remove: (k) => saved.delete(k) },
    ledger: () => ({ ready: p.ledger.ready, rev: p.ledger.rev, text: () => JSON.stringify(makeBackup({ expenses: p.ledger.expenses, bills: [], settings: {}, currency: 'SGD', today: new Date(2026, 11, 22) })) }),
    clock: { setTimeout: (fn, ms) => { const id = (n += 1); timers.set(id, { fn, at: t + ms }); return id; }, clearTimeout: (id) => timers.delete(id) },
    now: () => t,
    ...(over.withLock ? { withLock: over.withLock } : {}),
    async call(url, body) {
      p.sent.push(body);
      if (p.before) await p.before(body);
      const r = p.g.raw(JSON.stringify(body));
      if (p.after) await p.after(body, r);
      if (!r.ok) throw Object.assign(new Error(r.error), { code: r.error, data: r });
      return r;
    },
  });
  p.edit = (...list) => { p.ledger = { ...p.ledger, rev: p.ledger.rev + 1, expenses: list }; };
  p.pushes = () => p.sent.filter((b) => b.action === 'push').length;
  p.remote = () => JSON.parse(p.g.post({ v: 2, action: 'pull', code: CODE }).data).expenses.map((e) => e.id);
  p.config = () => JSON.parse(saved.get(SYNC_KEY));
  return p;
}
const URL1 = 'https://one';
const lost = () => { throw Object.assign(new Error('x'), { code: 'timeout' }); };
const pause = () => new Promise((r) => setTimeout(r, 5));
// Until whatever was set off has run its course.
async function settle(p) {
  await pause();
  while (p.sync.view() && p.sync.view().busy) await pause();
}
async function connected(g = fakeGoogle()) {
  const p = phone(g);
  g.call('linkPhone');
  await p.sync.connect({ url: URL1, pin: pinOf(g) });
  assert.equal(await p.sync.push(), true);
  p.sent = [];
  return p;
}

test('an edit made while a sync is under way is still waiting afterwards', async () => {
  const p = await connected();
  p.edit(entry('a'), entry('b'));
  p.before = (b) => { if (b.action === 'push') { p.before = null; p.edit(entry('a'), entry('b'), entry('c')); } };
  assert.equal(await p.sync.push(), true);
  assert.deepEqual(p.remote(), ['a', 'b']);
  assert.equal(p.sync.view().pending, true, 'c is not in the sheet, so it is not synced');
  p.advance(3000);
  await settle(p);
  assert.deepEqual(p.remote(), ['a', 'b', 'c']);
  assert.equal(p.sync.view().pending, false);
});

test('changes still waiting when the app closes are sent when it opens again', async () => {
  const p = await connected();
  p.edit(entry('a'), entry('b'));
  p.sync.soon();
  const again = phone(p.g, { saved: Object.fromEntries(p.saved) });
  again.ledger = p.ledger;
  again.sync.load();
  assert.equal(again.sync.view().pending, true);
  again.sync.wake();
  await settle(again);
  assert.deepEqual(again.remote(), ['a', 'b']);
});

test('no answer after the sheet had saved it: the next try finds that out and does not send again', async () => {
  const p = await connected();
  p.edit(entry('a'), entry('b'));
  p.after = (b) => { if (b.action === 'push') lost(); };
  assert.equal(await p.sync.push(), false);
  assert.equal(p.sync.view().pending, true);
  p.after = null;
  p.sent = [];
  p.sync.wake();
  await settle(p);
  assert.deepEqual(p.sent.map((b) => b.action), ['status']);
  assert.equal(p.sync.view().pending, false);
  p.edit(entry('a'));
  assert.equal(await p.sync.push(), true, 'and the next change goes on from there');
});

test('no answer because it never arrived: sent again', async () => {
  const p = await connected();
  p.edit(entry('b'));
  p.before = (b) => { if (b.action === 'push') lost(); };
  await p.sync.push();
  p.before = null;
  p.sent = [];
  p.advance(6000);
  await settle(p);
  assert.deepEqual(p.sent.map((b) => b.action), ['status', 'push']);
  assert.deepEqual(p.remote(), ['b']);
});

test('tries are spaced out and come to an end; a problem that needs the owner is not tried again', async () => {
  const p = await connected();
  p.edit(entry('b'));
  p.before = () => { throw Object.assign(new Error('x'), { code: 'unreachable' }); };
  await p.sync.push();
  for (let i = 0; i < 30; i++) { p.advance(20 * 60000); await settle(p); }
  assert.equal(p.sent.length, 6, 'the first and five more');
  assert.equal(p.timers.size, 0);
  p.before = null;
  p.sync.wake();
  await settle(p);
  assert.equal(p.sync.view().pending, false);

  p.g.call('unlinkPhone');
  p.edit(entry('c'));
  p.sent = [];
  await p.sync.push();
  p.sync.soon();
  p.sync.wake();
  p.advance(99999999);
  await settle(p);
  assert.equal(p.sent.length, 1);
  assert.equal(p.sync.view().hold, 'not-linked');
  p.g.call('linkPhone');
  await p.sync.relink(pinOf(p.g));
  p.advance(10);
  await settle(p);
  assert.deepEqual(p.remote(), ['c']);
});

test('the sheet moved on: nothing is replaced until the owner chooses, and choosing keeps the other copy', async () => {
  const p = await connected();
  pushTo(p.g, backupOf([entry('x'), entry('y')]), 1);
  p.edit(entry('a'), entry('b'));
  assert.equal(await p.sync.push(), false);
  assert.deepEqual([p.sync.view().hold, p.sync.view().held.entries, p.sync.view().pending], ['conflict', 2, true]);
  assert.deepEqual(p.remote(), ['x', 'y']);
  assert.equal(await p.sync.push(), false, 'and a later change does not send either');
  assert.equal(p.pushes(), 1);
  // Bring in the sheet's entries.
  const got = await p.sync.pull();
  p.edit(entry('a'), entry('b'), ...JSON.parse(got.text).expenses);
  p.sync.broughtIn(got);
  p.advance(10);
  await settle(p);
  assert.deepEqual(p.remote().sort(), ['a', 'b', 'x', 'y']);
  // Keep only this phone's copy.
  pushTo(p.g, backupOf([entry('z')]), 3);
  p.edit(entry('a'));
  await p.sync.push();
  assert.equal(p.sync.view().hold, 'conflict');
  assert.equal(await p.sync.push({ force: true }), true);
  assert.deepEqual([p.remote(), p.sync.view().hold], [['a'], null]);
  assert.ok((await p.sync.copies()).some((c) => c.entries === 1 && !c.current), 'z is still among the earlier copies');
});

test('two windows of one phone are not a conflict', async () => {
  const p = await connected();
  const other = phone(p.g, { saved: {} });
  other.saved.set(SYNC_KEY, p.saved.get(SYNC_KEY));
  other.sync.load();
  other.ledger = { ready: true, rev: 2, expenses: [entry('a'), entry('b')] };
  await other.sync.push();
  p.saved.set(SYNC_KEY, other.saved.get(SYNC_KEY)); // shared storage; the event hasn't reached this window yet
  p.ledger = { ready: true, rev: 3, expenses: [entry('a'), entry('b'), entry('c')] };
  await p.sync.push();
  assert.equal(p.sync.view().hold, null);
  p.advance(2000);
  await settle(p);
  assert.deepEqual(p.remote(), ['a', 'b', 'c']);
});

test('a window that has to wait changes nothing the other one is saving', async () => {
  const p = await connected();
  const mid = { ...p.config(), inflight: { id: 'request-of-the-other', rev: 2 } };
  const waiting = phone(p.g, { saved: { [SYNC_KEY]: JSON.stringify(p.config()) }, withLock: () => undefined });
  waiting.sync.load();
  waiting.saved.set(SYNC_KEY, JSON.stringify(mid)); // the other window is in the middle of a push
  waiting.edit(entry('b'));
  assert.equal(await waiting.sync.push(), false);
  assert.deepEqual(waiting.config(), mid);
  assert.equal(waiting.sent.length, 0);
  assert.equal(waiting.sync.view().retrying, true);
});

test('a ledger that turns out to be unreadable once it is this window\'s turn is not sent', async () => {
  const p = await connected();
  const late = phone(p.g, { saved: Object.fromEntries(p.saved), withLock: (fn) => { late.ledger = { ready: false, rev: 0, expenses: [] }; return fn(); } });
  late.sync.load();
  late.edit(entry('b'), entry('c'));
  assert.equal(await late.sync.push(), false);
  assert.deepEqual([late.sent.length, late.sync.view().hold], [0, null]);
});

test('a sync while a restore is being looked over is not a conflict afterwards', async () => {
  const p = await connected();
  const got = await p.sync.pull();
  p.edit(entry('a'), entry('b'));
  await p.sync.push();
  p.edit(entry('a'), entry('b'), entry('c'));
  p.sync.broughtIn(got);
  p.advance(10);
  await settle(p);
  assert.equal(p.sync.view().hold, null);
  assert.deepEqual(p.remote(), ['a', 'b', 'c']);
});

test('connecting to a sheet that has a ledger sends nothing until that one is on the phone', async () => {
  const g = linked();
  pushTo(g, backupOf([entry('x')]), 0);
  g.call('linkPhone');
  const p = phone(g);
  assert.deepEqual(await p.sync.connect({ url: URL1, pin: pinOf(g) }), { has: true });
  assert.equal(p.sync.view().hold, 'restore');
  p.edit(entry('b'));
  p.sync.soon();
  p.sync.wake();
  await p.sync.push();
  p.advance(99999999);
  await settle(p);
  assert.equal(p.pushes(), 0);
  assert.deepEqual(p.remote(), ['x']);
});

test('an answer from a sheet you have left does not count for the new one', async () => {
  const p = await connected();
  p.edit(entry('b'));
  let release;
  p.after = (b) => (b.action === 'push' ? new Promise((r) => { release = r; }) : undefined);
  const first = p.sync.push();
  while (!release) await pause();
  p.sync.disconnect();
  const g2 = fakeGoogle({ name: 'Second' });
  g2.call('linkPhone');
  p.g = g2;
  p.after = null;
  await p.sync.connect({ url: 'https://two', pin: pinOf(g2) });
  const was = p.saved.get(SYNC_KEY);
  release();
  assert.equal(await first, false);
  assert.equal(p.saved.get(SYNC_KEY), was, 'nothing about the new connection changed');
  assert.equal(p.sync.view().pending, true);
  assert.equal(await p.sync.push(), true);
  assert.deepEqual(p.remote(), ['b']);
});

test('only what is saved on the phone is sent, and an older or repaired ledger never by itself', async () => {
  const p = await connected();
  p.ledger.ready = false;
  p.edit(entry('b'));
  assert.equal(await p.sync.push({ manual: true }), false);
  assert.equal(p.sent.length, 0);
  p.ledger = { ready: true, rev: 0, expenses: [entry('q')] };
  assert.equal(await p.sync.push(), false);
  assert.equal(p.sync.view().hold, 'behind');
  assert.deepEqual(p.remote(), ['a']);
});

test('tabs that could not be drawn are tried again without sending the ledger again', async () => {
  const p = await connected();
  p.g.sheet('Entries').fail = () => true;
  p.edit(entry('a'), entry('b'));
  assert.equal(await p.sync.push(), true);
  assert.deepEqual([p.sync.view().pending, p.sync.view().tabsDue], [false, true]);
  p.g.sheet('Entries').fail = null;
  p.sent = [];
  p.advance(16000);
  await settle(p);
  assert.deepEqual([p.sent.map((b) => b.action), p.sync.view().tabsDue], [['redraw'], false]);
});

test('a phone synced by the earlier app keeps syncing with the earlier script, then moves to the new one', async () => {
  const g = fakeGoogle({ script: V1 });
  g.post({ action: 'push', code: CODE, backup: backupOf([entry('a')]) });
  const p = phone(g, { saved: { [OLD_SYNC_KEY]: JSON.stringify({ url: URL1, code: CODE, name: 'My money', link: '', last: 5, pending: false }) } });
  p.sync.load();
  assert.equal(p.saved.has(OLD_SYNC_KEY), false, 'an old window can no longer send');
  p.edit(entry('a'), entry('b'));
  assert.equal(await p.sync.push(), true);
  assert.equal(p.sync.view().oldScript, true);
  assert.equal(g.post({ action: 'pull', code: CODE }).backup.expenses.length, 2);
  assert.ok(p.sent.filter((b) => b.action === 'version').every((b) => !b.code), 'asked without the key');
  const h = fakeGoogle();
  h.sheets.splice(0, h.sheets.length, ...g.sheets);
  h.props.set('phoneCode', CODE);
  p.g = h;
  p.edit(entry('a'), entry('b'), entry('c'));
  assert.equal(await p.sync.push({ manual: true }), true);
  assert.deepEqual([p.sync.view().oldScript, p.remote().length], [false, 3]);
  // A new connection to the earlier script isn't made: it would take the first phone that asks.
  const q = phone(fakeGoogle({ script: V1 }));
  await assert.rejects(q.sync.connect({ url: URL1, pin: '123456' }), { code: 'old-script' });
  assert.equal(q.g.props.size, 0);
});

test('the key and the address never end up in a backup', () => {
  const text = JSON.stringify(makeBackup({ expenses: [entry('a')], bills: [], settings: { code: CODE, url: URL1 }, currency: 'SGD', today: new Date() }));
  assert.ok(!text.includes(CODE) && !text.includes(URL1));
});
