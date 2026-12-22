// Shared test helpers: serve the app, and open it in a phone-sized browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };

// base: the folder the app is served from, as on GitHub Pages. changed: files served in place of the ones on disk
// (null: missing). down: drops every connection, as with no internet.
export function serve({ base = '/' } = {}) {
  const site = { changed: new Map(), down: false };
  site.server = http.createServer((req, res) => {
    if (site.down) return req.socket.destroy();
    const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = at.startsWith(base) ? at.slice(base.length) || 'index.html' : at;
    const type = TYPES[path.extname(rel)] || 'application/octet-stream';
    const file = path.join(ROOT, rel);
    const changed = site.changed.get(rel);
    if (changed === null || (changed === undefined && (!at.startsWith(base) || !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()))) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'content-type': type });
    if (changed !== undefined) return res.end(changed);
    return fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => site.server.listen(0, '127.0.0.1', () => resolve(Object.assign(site, { url: `http://127.0.0.1:${site.server.address().port}${base}` }))));
}

// 10am on Monday 21 December 2026 in Singapore: the demo data is built from "today".
export const NOW = new Date('2026-12-21T10:00:00+08:00');

export async function launch() {
  const { chromium } = require('playwright');
  return chromium.launch();
}

// A fresh phone-sized page. seed: localStorage values written before the app starts.
// workers: with the service worker (offline copy), which other tests do without.
// now: the fixed clock (the demo data is built from it). host: 'localhost' where an IP address won't do, as for passkeys.
export async function openApp(browser, base, { width = 390, height = 844, seed = null, reduced = false, blockStorage = false, now = NOW, host = null, setup = null, workers = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    timezoneId: 'Asia/Singapore',
    serviceWorkers: workers ? 'allow' : 'block',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.setFixedTime(now);
  if (setup) await setup(page, ctx);
  await page.addInitScript(({ seed, blockStorage }) => {
    if (blockStorage) {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
      return;
    }
    if (seed && !sessionStorage.getItem('seeded')) {
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
      sessionStorage.setItem('seeded', '1');
    }
  }, { seed, blockStorage });
  await page.goto(host ? base.replace('127.0.0.1', host) : base, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

// What is saved on the phone right now.
export const ledger = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-ledger:ledger')));

// Once nothing moves any more, for what is measured: a chip that is still popping in is a little smaller.
export const still = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 4000 });

export const inView = (page, sel) =>
  page.locator(sel).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  });

export const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// Over budget: S$78 a day for 21 days against a S$1,200 budget.
export function overSeed() {
  const entries = [];
  for (let d = 1; d <= 21; d++) entries.push({ id: `o${d}`, created: d, date: iso(2026, 12, d), note: d % 2 ? 'Dinner out' : 'Grab ride', cat: d % 2 ? 'food' : 'transport', cents: 7800 });
  return {
    'pocket-ledger:expenses': JSON.stringify(entries),
    'pocket-ledger:bills': '[]',
    'pocket-ledger:settings': JSON.stringify({ budget: 120000, income: 420000, limits: {} }),
  };
}
export const emptySeed = () => ({ 'pocket-ledger:expenses': '[]', 'pocket-ledger:bills': '[]', 'pocket-ledger:settings': JSON.stringify({ limits: {} }) });

// A ledger with no budget and no pay set: everyday entries in November and December 2026, three big one-offs in
// December, and bills (Utilities still to come on the 27th). upto: the last day of December with entries.
export function plainSeed({ upto = 22, settings = {}, prefs = null } = {}) {
  const week = [
    [['Kopi', 'food', 180, 180], ['Lunch', 'food', 650, 600], ['MRT', 'transport', 210, 210]],
    [['Kopi', 'food', 180, 180], ['Grab home', 'transport', 1420, 1680], ['Dinner with friends', 'food', 5200, 3800]],
    [['FairPrice groceries', 'groceries', 8635, 9840], ['Kopi', 'food', 180, 180]],
    [['Kopi', 'food', 180, 180], ['Team lunch', 'food', 2850, 2100], ['MRT', 'transport', 210, 210]],
    [['Bubble tea', 'food', 420, 420], ['Uniqlo', 'shopping', 3990, 6500]],
    [['Kopi', 'food', 180, 180], ['Movie night', 'leisure', 2700, 3200], ['Chicken rice', 'food', 550, 550]],
    [],
  ];
  const list = [];
  const add = (m, d, note, cat, cents) => list.push({ id: `e${list.length + 1}`, created: list.length + 1, date: iso(2026, m, d), note, cat, cents });
  for (let d = 1; d <= 30; d++) for (const [note, cat, , cents] of week[d % 7]) add(11, d, note, cat, cents);
  for (let d = 1; d <= upto; d++) for (const [note, cat, cents] of week[d % 7]) add(12, d, note, cat, cents);
  for (const [d, note, cat, cents] of [[6, 'Flight to Tokyo', 'leisure', 64000], [12, 'Winter jacket', 'shopping', 18900], [18, 'Christmas gifts', 'shopping', 22450]]) if (d <= upto) add(12, d, note, cat, cents);
  for (const m of [11, 12]) for (const [d, note, cents] of [[1, 'Rent', 160000], [3, 'Mobile plan', 4200], [15, 'Home broadband', 4500]]) if (m === 11 || d <= upto) add(m, d, note, 'bills', cents);
  const bill = (id, name, cents, day) => ({ id, created: 1, name, cents, day, freq: 'monthly', month: null });
  return {
    'pocket-ledger:expenses': JSON.stringify(list),
    'pocket-ledger:bills': JSON.stringify([bill('b1', 'Rent', 160000, 1), bill('b2', 'Mobile plan', 4200, 3), bill('b3', 'Home broadband', 4500, 15), bill('b4', 'Utilities', 13840, 27)]),
    'pocket-ledger:settings': JSON.stringify({ budget: null, income: null, limits: {}, ...settings }),
    ...(prefs ? { 'pocket-ledger:prefs': JSON.stringify(prefs) } : {}),
  };
}

// A stand-in for localStorage. full: setItem throws. blocked: everything throws, as in some private modes.
export function fakeArea(initial = {}) {
  const map = new Map(Object.entries(initial));
  const box = { map, full: false, blocked: false, writes: [] };
  const check = () => { if (box.blocked) throw new Error('SecurityError'); };
  box.area = () => {
    check();
    return {
      getItem: (k) => { check(); return map.has(k) ? map.get(k) : null; },
      setItem: (k, v) => {
        check();
        if (box.full) throw new Error('QuotaExceededError');
        map.set(k, String(v));
        box.writes.push(k);
      },
      removeItem: (k) => { check(); map.delete(k); },
    };
  };
  return box;
}
// Every file of the app under these folders, as paths from the root.
export const filesUnder = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
