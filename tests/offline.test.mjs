// The offline copy: opening without a connection, moving from one version to the next, and keeping out of the way of
// everything else on the same site. The app is served from a folder, as on GitHub Pages.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appFiles, stamped } from '../scripts/stamp.mjs';
import { launch, ledger, openApp, plainSeed, ROOT, serve } from './helpers.mjs';

let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser.close(); });

const disk = (f) => fs.readFileSync(path.join(ROOT, f));
// Publishes another version: these files changed, and sw.js and index.html stamped to match.
function publish(site, name, files) {
  const read = (f) => (f in files ? Buffer.from(files[f]) : disk(f));
  const out = stamped(appFiles(ROOT), read, `pocket-ledger-${name}`);
  site.changed = new Map(Object.entries({ ...files, ...out }));
}
const versionB = (site) => publish(site, 'b', { 'js/domain/ids.js': `${disk('js/domain/ids.js')}\n// B`, 'styles/tokens.css': `${disk('styles/tokens.css')}\n/* B */` });
async function withSite(fn, opts = {}) {
  const site = await serve({ base: '/Expense-Tracker/' });
  const { page, ctx } = await openApp(browser, site.url, { seed: plainSeed(), workers: true, now: new Date('2026-12-22T10:00:00+08:00'), ...opts });
  try {
    await fn({ site, page, ctx });
  } finally {
    await ctx.close();
    site.server.close();
    site.server.closeAllConnections();
  }
}
const active = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.ready; if (r.active.state !== 'activated') await new Promise((d) => r.active.addEventListener('statechange', d)); });
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller);
const caches = (page) => page.evaluate(() => caches.keys());
const version = (page) => page.evaluate(() => document.querySelector('meta[name="pocket-ledger-version"]').content);
const get = (page, url) => page.evaluate(async (u) => { try { const r = await fetch(u); return [r.status, (r.headers.get('content-type') || '').split(';')[0], await r.text()]; } catch (e) { return ['failed']; } }, url);
const checkForUpdate = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
const toast = (page, re) => page.waitForFunction((s) => { const t = document.getElementById('toast'); return !t.hidden && new RegExp(s).test(t.textContent); }, re.source);
const started = (page) => page.waitForFunction(() => document.body.classList.contains('ready'));

describe('offline', { concurrency: 4 }, () => {
  test('opened once, it starts and saves without a connection, from its folder', async () => {
    await withSite(async ({ site, page }) => {
      await active(page);
      await controlled(page);
      site.down = true;
      await page.goto(`${site.url}?from=home`);
      await started(page);
      await page.waitForFunction(() => [...document.fonts].some((f) => f.status === 'loaded'));
      await page.fill('#quickInput', 'kopi 1.80');
      await page.press('#quickInput', 'Enter');
      assert.equal((await ledger(page)).expenses.length, 130);
      await page.reload();
      await started(page);
      assert.equal((await ledger(page)).expenses.length, 130);
      // Every file the app is made of is there.
      for (const f of ['js/app.js', 'styles/base.css', 'google-sheets-script.txt']) assert.equal((await get(page, f))[0], 200, f);
      assert.deepEqual(page.errors, []);
    });
  });

  test('only its own files are answered from the copy: no page in place of a missing script', async () => {
    await withSite(async ({ site, page }) => {
      await active(page);
      await controlled(page);
      assert.deepEqual((await get(page, 'js/nothing.js')).slice(0, 2), [404, 'text/plain']);
      assert.equal((await get(page, '/Other-App/data.json'))[0], 404);
      site.changed.set('/Other-App/data.json', '{"theirs":1}');
      assert.equal((await get(page, '/Other-App/data.json'))[2], '{"theirs":1}');
      site.down = true;
      assert.deepEqual(await get(page, 'js/nothing.js'), ['failed']);
      assert.deepEqual(await get(page, '/Other-App/data.json'), ['failed'], 'and nothing of another app is kept');
      const res = await page.goto(`${site.url}google-sheets-script.txt`);
      assert.match(await res.text(), /^\/\*\*\n \* Pocket Ledger: Google Sheets sync/, 'the script opens as itself');
    });
  });

  test('a new version waits, is offered when nothing can be lost, and swaps every file at once', async () => {
    await withSite(async ({ site, page, ctx }) => {
      await active(page);
      await controlled(page);
      await page.evaluate(async () => { for (const n of ['other-app-v1', 'pocket-notes', 'pocket-ledger-app:/Another-Copy/:x']) await caches.open(n); });
      const was = await version(page);
      const other = await ctx.newPage();
      await other.goto(site.url);
      await started(other);
      await page.click('#settingsBtn');
      await page.fill('#sBudget', '900');
      versionB(site);
      await checkForUpdate(page);
      await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
      await page.waitForTimeout(300);
      assert.ok(await page.locator('#toast').isHidden(), 'not over an open form');
      assert.equal(await page.inputValue('#sBudget'), '900');
      // Until then every window keeps the version it opened with, whole.
      assert.ok(!(await get(page, 'styles/tokens.css'))[2].includes('/* B */'));
      const third = await ctx.newPage();
      await third.goto(site.url);
      await started(third);
      assert.equal(await version(third), was);
      await third.close();
      await page.click('#settingsForm button[type="submit"]');
      await toast(page, /Update ready/);
      await Promise.all([page.waitForEvent('load'), page.click('#toastAction')]);
      await started(page);
      assert.equal(await version(page), 'pocket-ledger-b');
      assert.ok((await get(page, 'styles/tokens.css'))[2].includes('/* B */'));
      assert.equal((await ledger(page)).settings.budget, 90000);
      const names = await caches(page);
      assert.deepEqual(names.filter((n) => !n.startsWith('pocket-ledger-app:/Expense-Tracker/:')).sort(), ['other-app-v1', 'pocket-ledger-app:/Another-Copy/:x', 'pocket-notes']);
      assert.equal(names.filter((n) => n.startsWith('pocket-ledger-app:/Expense-Tracker/:')).length, 1, 'the old copy is gone');
      // The other window still runs, wasn't reloaded, and is told.
      assert.equal(await version(other), was);
      await toast(other, /Update ready/);
      await other.fill('#quickInput', 'kopi 1.80');
      await other.press('#quickInput', 'Enter');
      assert.equal((await ledger(other)).expenses.length, 130);
      site.down = true;
      await page.reload();
      await started(page);
      assert.equal(await version(page), 'pocket-ledger-b');
    });
  });

  test('a version that is only half there is not used', async () => {
    await withSite(async ({ site, page }) => {
      await active(page);
      await controlled(page);
      versionB(site);
      const whole = new Map(site.changed);
      site.changed.delete('js/domain/ids.js'); // still the old file, as just after publishing
      await checkForUpdate(page);
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting)), false);
      await page.reload();
      await started(page);
      assert.notEqual(await version(page), 'pocket-ledger-b');
      site.changed = whole;
      await checkForUpdate(page);
      await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
    });
  });

  // What the live site had until December 2026: one cache named after the version, renewed while running, and a page
  // that is a single file.
  const EARLY = {
    'index.html': '<!doctype html><meta name="pocket-ledger-version" content="pocket-ledger-early"><title>Early</title><script>navigator.serviceWorker.register("sw.js"); navigator.serviceWorker.addEventListener("controllerchange", () => { window.told = (window.told || 0) + 1; });</script>',
    'sw.js': `const VERSION = 'pocket-ledger-early';
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(['./', 'manifest.webmanifest'])).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? './' : req;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const saved = await cache.match(key, { ignoreSearch: true });
    const update = fetch(req).then((res) => { if (res && res.ok && !res.redirected) cache.put(key, res.clone()); return res; });
    if (saved) { event.waitUntil(update.catch(() => {})); return saved; }
    return update.catch(() => cache.match('./'));
  })());
});`,
  };
  async function early(fn) {
    const site = await serve({ base: '/Expense-Tracker/' });
    site.changed = new Map(Object.entries(EARLY));
    const ctx = await browser.newContext({ timezoneId: 'Asia/Singapore' });
    const page = await ctx.newPage();
    try {
      await page.goto(site.url);
      await controlled(page);
      await page.evaluate((seed) => { for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v); }, plainSeed());
      await fn({ site, page, ctx });
    } finally {
      await ctx.close();
      site.server.close();
      site.server.closeAllConnections();
    }
  }

  test('from the single-file version that is live now: it takes over, and the ledger comes along', async () => {
    await early(async ({ site, page }) => {
      await page.evaluate(() => { window.told = 0; return caches.open('other-app-v1'); });
      site.changed = new Map();
      await checkForUpdate(page);
      await page.waitForFunction(() => window.told === 1);
      assert.equal(await page.title(), 'Early', 'the open page is left alone');
      site.down = true;
      await page.reload();
      await started(page);
      const names = await caches(page);
      assert.ok(names.includes('other-app-v1') && !names.includes('pocket-ledger-early'), names.join());
      assert.equal((await ledger(page)).expenses.length, 129);
      assert.ok(await page.locator('#notLoaded').isHidden());
    });
  });

  test('the connection dropped in the middle of that move: it says what to do instead of an empty page', async () => {
    await early(async ({ site, page }) => {
      // The early worker has already put the new page in its cache, but none of the new files.
      site.changed = new Map([['sw.js', EARLY['sw.js']]]);
      await page.reload();
      await page.waitForFunction(async () => (await (await fetch('./')).text()).includes('notLoaded'));
      site.down = true;
      await page.reload();
      await page.waitForFunction(() => document.documentElement.classList.contains('not-loaded'));
      assert.match(await page.locator('#notLoaded').innerText(), /Your entries are safe on this phone/);
      assert.ok(await page.locator('.shell').isHidden());
      site.down = false;
      site.changed = new Map();
      await page.reload();
      await started(page);
      assert.ok(await page.locator('#notLoaded').isHidden());
    });
  });

  test('a copy the browser threw away is put back', async () => {
    await withSite(async ({ site, page }) => {
      await active(page);
      await controlled(page);
      await page.evaluate(async () => { for (const n of await caches.keys()) await caches.delete(n); });
      await page.reload();
      await started(page);
      await page.waitForFunction(async () => { const [n] = await caches.keys(); return n && (await (await caches.open(n)).keys()).length > 80; });
      site.down = true;
      await page.reload();
      await started(page);
    });
  });
});
