// What moves: that it never holds anything up, can be interrupted at any moment, leaves nothing behind, and stays calm
// with reduced motion. Phone-sized Chromium via Playwright. Run: node --test tests/*.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, serve, launch, openApp, ledger, still, plainSeed, emptySeed } from './helpers.mjs';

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
async function withApp(opts, fn) {
  const { ctx, page } = await openApp(browser, srv.url, { now: DEC22, seed: seed(), ...opts });
  try {
    await fn(page, ctx);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
// A budget, a bill still due, two paid, and last month to compare with.
function seed() {
  const e = [
    ['a', '2026-11-02', 'Flights', 'travel', 81000], ['b', '2026-11-18', 'Lunch', 'food', 2200], ['c', '2026-11-20', 'Phone', 'bills', 4500],
    ['d', '2026-12-05', 'Groceries', 'groceries', 21000], ['f', '2026-12-09', 'Dinner', 'food', 49000], ['g', '2026-12-10', 'Phone', 'bills', 4500],
    ['h', '2026-12-14', 'Uniqlo', 'shopping', 9100], ['i', '2026-12-21', 'Lunch', 'food', 1400], ['j', '2026-12-21', 'Bus', 'transport', 300],
  ].map(([id, date, note, cat, cents], n) => ({ id, created: n + 1, date, note, cat, cents }));
  const bill = (id, name, cents, day) => ({ id, created: 1, name, cents, day, freq: 'monthly', month: null });
  return {
    ...emptySeed(),
    'pocket-ledger:expenses': JSON.stringify(e),
    'pocket-ledger:bills': JSON.stringify([bill('p', 'Phone', 4500, 10), bill('u', 'Utilities', 14000, 27), bill('w', 'Water', 3000, 28)]),
    'pocket-ledger:settings': JSON.stringify({ budget: 250000, income: null, limits: {} }),
  };
}
const pause = (page, ms) => page.waitForTimeout(ms);
const opening = (page) => page.waitForFunction(() => document.body.classList.contains('ready') && !document.querySelector('#gauges.is-cued, #gauges.is-playing, #sofarCard.is-cued, #sofarCard.is-playing'), null, { timeout: 5000 });
// Copies, held heights and hand-set places that should be gone once nothing moves.
const leftovers = (page) => page.evaluate(() => [
  ...document.querySelectorAll('.is-ghost, .is-flying, .is-waving, .drop, .is-held, .is-closing, .is-leaving'),
  ...[...document.querySelectorAll('.card, .bill, .cat-row, .entry')].filter((el) => el.style.transform || el.style.minHeight || el.style.marginBottom),
].map((el) => el.className));
const clean = async (page) => {
  await still(page);
  await pause(page, 60);
  assert.deepEqual(await leftovers(page), []);
};

describe('nothing waits for it', () => {
  test('logging saves and counts at once, then the ring runs on to it', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      await page.fill('#quickInput', 'kopi 1.80');
      const now = await page.evaluate(() => {
        document.getElementById('quickAdd').click();
        const saved = JSON.parse(localStorage.getItem('pocket-ledger:ledger')).expenses.some((e) => e.cents === 180);
        return { saved, input: document.getElementById('quickInput').value, said: document.getElementById('quickDone').innerText, ring: document.getElementById('ringToday').getAttribute('aria-label') };
      });
      assert.ok(now.saved, 'saved in the same moment');
      assert.equal(now.input, '');
      assert.match(now.said, /Logged Kopi/);
      // The money on its way to the ring lies over everything and must not catch a tap.
      assert.equal(await page.locator('.drop').count(), 1);
      assert.equal(await page.locator('.drop').evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
      await clean(page);
      assert.equal(await page.locator('#ringToday').getAttribute('aria-label'), now.ring, 'the label had the right figure from the start');
      const shown = (await page.locator('#ringToday .gauge-value').textContent());
      assert.ok(now.ring.startsWith(`Today: ${shown} spent, `), `${shown} in the ring, "${now.ring}" on its label`);
    });
  });

  test('five entries in a row are five entries', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      const before = (await ledger(page)).expenses.length;
      for (let i = 1; i <= 5; i++) {
        await page.fill('#quickInput', `kopi ${i}`);
        await page.press('#quickInput', 'Enter');
      }
      assert.equal((await ledger(page)).expenses.length, before + 5);
      await clean(page);
    });
  });

  test('the + turns into a tick for a moment, but only when the entry was saved', async () => {
    const tick = (page) => page.evaluate(() => {
      const [plus, tick] = document.querySelectorAll('#quickAdd path');
      return [plus, tick].map((p) => p.getAnimations().length);
    });
    await withApp({}, async (page) => {
      await opening(page);
      await page.fill('#quickInput', 'kopi 1.80');
      await page.press('#quickInput', 'Enter');
      assert.deepEqual(await tick(page), [1, 1]);
      await page.fill('#quickInput', 'l');
      assert.deepEqual(await tick(page), [0, 0], 'a + again for the next one');
      assert.equal(await page.locator('.qa-tick').evaluate((el) => getComputedStyle(el).opacity), '0');
      await clean(page);
    });
    await withApp({ blockStorage: true }, async (page) => {
      await still(page);
      await page.fill('#quickInput', 'kopi 1.80');
      await page.press('#quickInput', 'Enter');
      assert.ok(await page.locator('#quickDone.is-warn').isVisible());
      assert.deepEqual(await tick(page), [0, 0]);
    });
  });

  test('typing moves nothing but the preview, once', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      await page.locator('#quickInput').focus();
      await page.keyboard.type('lunch');
      await clean(page);
      await page.keyboard.type(' 12');
      const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target.closest && a.effect.target.closest('.card') && !a.effect.target.closest('#quickPreview') && (a.effect.getKeyframes() || []).some((k) => k.transform)).length);
      assert.equal(moving, 0);
    });
  });
});

describe('it can be interrupted', () => {
  test('a ring tapped five times fast ends as it should, and so does the page under it', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      const place = () => page.locator('#sofarCard').evaluate((el) => Math.round(el.getBoundingClientRect().top));
      const shut = await place();
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => document.getElementById('ringToday').click());
        await pause(page, 70);
      }
      await clean(page);
      assert.equal(await page.locator('#ringToday').getAttribute('aria-expanded'), 'true');
      assert.ok(await page.locator('#ringDetail').isVisible());
      assert.ok((await place()) > shut);
      // Turned round halfway, it goes on from where it was.
      await page.evaluate(() => document.getElementById('ringToday').click());
      await pause(page, 60);
      const jump = await page.evaluate(() => {
        const top = () => document.getElementById('sofarCard').getBoundingClientRect().top;
        const a = top();
        document.getElementById('ringToday').click();
        return Math.abs(top() - a);
      });
      assert.ok(jump < 2, `moved ${jump}px in one go`);
      await clean(page);
    });
  });

  test('a sheet closed while it rises, opened while it closes, and closed with Escape', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      const top = () => page.locator('#sheetPanel').evaluate((el) => el.getBoundingClientRect().top);
      // Timed in the page itself, so a busy computer can't stretch the moments in between.
      const [closing, back] = await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const jump = (sel) => {
          const at = () => document.getElementById('sheetPanel').getBoundingClientRect().top;
          const a = at();
          document.querySelector(sel).click();
          return Math.abs(at() - a);
        };
        document.getElementById('settingsBtn').click();
        await wait(90);
        const a = jump('#sheet button[data-close]');
        await wait(70);
        return [a, jump('#settingsBtn')];
      });
      assert.ok(closing < 3, `closes from where it is: ${closing}`);
      assert.ok(back < 3, `comes back from where it is: ${back}`);
      await still(page);
      const open = await top();
      assert.ok(await page.locator('#settingsForm').isVisible());
      assert.ok(open < 500, `${open}`);
      await page.keyboard.press('Escape');
      await pause(page, 60);
      await page.evaluate(() => document.getElementById('settingsBtn').click());
      await pause(page, 60);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await clean(page);
      assert.equal(await page.evaluate(() => Boolean(history.state && history.state.plSheet)), false, 'no history step left over');
    });
  });

  test('the page can be tapped while a sheet is still on its way out', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      await page.locator('#settingsBtn').tap();
      await still(page);
      const hit = await page.evaluate(() => {
        document.querySelector('#sheet button[data-close]').click();
        const r = document.getElementById('ringToday').getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
        return { covered: Boolean(el && el.closest('#sheet')), inert: Boolean(document.getElementById('ringToday').closest('[inert]')) };
      });
      assert.deepEqual(hit, { covered: false, inert: false });
    });
  });

  test('a sheet touched while it rises stays, and follows the finger down', async () => {
    await withApp({}, async (page, ctx) => {
      await opening(page);
      const cdp = await ctx.newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await page.evaluate(() => document.getElementById('settingsBtn').click());
      await pause(page, 110);
      const r = await page.locator('#sheetTop').evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left + 60, y: b.top + 14 }; });
      await touch('touchStart', r.x, r.y);
      await touch('touchEnd');
      await still(page);
      assert.ok(await page.locator('#settingsForm').isVisible(), 'a touch alone closes nothing');
      const at = await page.locator('#sheetTop').evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left + 60, y: b.top + 14, panel: document.getElementById('sheetPanel').getBoundingClientRect().top }; });
      await touch('touchStart', at.x, at.y);
      for (let i = 1; i <= 10; i++) await touch('touchMove', at.x, at.y + i * 16);
      await pause(page, 60);
      const held = await page.evaluate(() => ({ top: document.getElementById('sheetPanel').getBoundingClientRect().top, shade: Number(getComputedStyle(document.getElementById('sheetScrim')).opacity) }));
      assert.ok(Math.abs(held.top - at.panel - 160) < 4, `under the finger: ${held.top - at.panel}`);
      assert.ok(held.shade < 0.9 && held.shade > 0.5, `the shade lifts with it: ${held.shade}`);
      await touch('touchEnd');
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await clean(page);
    });
  });

  test('the tile of a tapped row goes up to the title with the sheet, and is gone the moment that is closed', async () => {
    await withApp({}, async (page) => {
      await page.locator('#tabMonth').tap();
      await page.locator('#ledger .entry').nth(1).scrollIntoViewIfNeeded();
      await still(page);
      const tap = () => page.evaluate(() => {
        document.querySelectorAll('#ledger .entry')[1].click();
        const copy = document.querySelector('.is-flying');
        const seen = [copy, document.querySelector('#ledger .entry:nth-of-type(1) .coin'), document.querySelector('#sheetIcon')];
        return { n: document.querySelectorAll('.is-flying').length, hidden: copy.getAttribute('aria-hidden'), taps: getComputedStyle(copy).pointerEvents, title: getComputedStyle(seen[2]).opacity };
      });
      assert.deepEqual(await tap(), { n: 1, hidden: 'true', taps: 'none', title: '0' });
      // Where it ends is where the real one is, once the sheet is up.
      await page.evaluate(() => {
        const [fly] = document.querySelector('.is-flying').getAnimations();
        fly.pause();
        fly.currentTime = 419.9;
      });
      await still(page);
      const off = await page.evaluate(() => {
        const [a, b] = ['.is-flying', '#sheetIcon'].map((s) => document.querySelector(s).getBoundingClientRect());
        return [a.left - b.left, a.top - b.top, a.width - b.width].map(Math.abs);
      });
      assert.ok(Math.max(...off) < 1, `${off}`);
      await page.evaluate(() => document.querySelector('.is-flying').getAnimations()[0].play());
      await clean(page);
      assert.equal(await page.locator('#sheetIcon').evaluate((el) => getComputedStyle(el).opacity), '1');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await tap();
      await pause(page, 90);
      const left = await page.evaluate(() => {
        document.querySelector('#sheet button[data-close]').click();
        return document.querySelectorAll('.is-flying').length;
      });
      assert.equal(left, 0);
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await clean(page);
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ledger .entry .coin')].filter((c) => getComputedStyle(c).opacity !== '1').length), 0);
    });
  });

  test('unlocked, the page opens up from the ring and can be used at once; locked again halfway, it is all covered', async () => {
    const salt = Buffer.alloc(16, 7);
    const lock = JSON.stringify({ v: 1, salt: salt.toString('base64'), hash: pbkdf2Sync('1234', salt, 1000, 32, 'sha256').toString('base64'), iter: 1000, after: 0, fails: 0, until: 0 });
    await withApp({ seed: { ...seed(), 'pocket-ledger:lock': lock } }, async (page) => {
      const unlock = async () => {
        for (const d of '1234') await page.evaluate((d) => document.querySelector(`#lockPad [data-digit="${d}"]`).click(), d);
        await page.waitForFunction(() => !document.documentElement.classList.contains('is-locked'));
        return page.evaluate(() => {
          const r = document.getElementById('ringToday').getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
          return { hole: getComputedStyle(document.getElementById('lock')).clipPath.slice(0, 13), page: Boolean(hit && hit.closest('#ringToday')), shut: Boolean(document.querySelector('.shell[inert]')) };
        });
      };
      assert.deepEqual(await unlock(), { hole: 'path(evenodd,', page: true, shut: false });
      await pause(page, 80);
      const again = () => page.evaluate(() => {
        const el = document.getElementById('lock');
        const look = getComputedStyle(el);
        return [el.hidden, look.clipPath, look.opacity, el.className, getComputedStyle(document.getElementById('lockPad')).opacity];
      });
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      assert.deepEqual((await again()).slice(0, 4), [false, 'none', '1', 'lock']);
      await pause(page, 700);
      assert.deepEqual(await again(), [false, 'none', '1', 'lock', '1'], 'and it stays that way');
      await unlock();
      await page.waitForFunction(() => document.getElementById('lock').hidden);
      await opening(page);
      await clean(page);
    });
  });

  test('months turned faster than they come in end on the right one', async () => {
    await withApp({}, async (page) => {
      await page.locator('#tabMonth').tap();
      for (let i = 0; i < 4; i++) {
        await page.evaluate(() => document.getElementById('prevMonth').click());
        await pause(page, 50);
      }
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => document.getElementById('nextMonth').click());
        await pause(page, 50);
      }
      await clean(page);
      assert.match(await page.locator('#monthLabel').innerText(), /November 2026/);
      assert.equal(await page.locator('#ledger .entry').count(), 3);
      assert.match((await page.locator('#chartTotal').innerText()).replace(/\s/g, ''), /832\.00/);
    });
  });

  test('switching tabs and the category switch fast leaves one screen, right', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      for (const id of ['tabMonth', 'tabToday', 'tabMonth', 'tabToday', 'tabMonth']) {
        await page.evaluate((id) => document.getElementById(id).click(), id);
        await pause(page, 50);
      }
      await page.locator('#catCard').scrollIntoViewIfNeeded();
      for (const s of ['everything', 'everyday', 'bills', 'everything', 'everyday', 'everything']) {
        await page.evaluate((s) => { const b = document.querySelector(`#catCard [data-scope="${s}"]`); if (b) b.click(); }, s);
        await pause(page, 50);
      }
      await page.waitForFunction(() => !document.querySelector('#catCard.is-cued, #catCard.is-playing'));
      await clean(page);
      await pause(page, 700);
      assert.ok(await page.locator('#monthPanel').isVisible());
      assert.ok(await page.locator('#todayPanel').isHidden());
      // The donut's slices and the rows tell the same story as a fresh drawing would.
      const total = await page.evaluate(() => [...document.querySelectorAll('#catCard .cat-row')].map((r) => r.dataset.cat).sort());
      assert.deepEqual(total, ['bills', 'food', 'groceries', 'shopping', 'transport']);
    });
  });
});

describe('goodbyes', () => {
  test('a paid bill shows its tick, then goes, and what is left closes up', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      await page.locator('.bill-pay').first().scrollIntoViewIfNeeded();
      await pause(page, 700);
      const n = await page.locator('#billsList .bill-pay').count();
      const paid = await page.evaluate(() => {
        document.querySelector('#billsList .bill-pay').click();
        return JSON.parse(localStorage.getItem('pocket-ledger:ledger')).expenses.some((e) => e.note === 'Utilities' && e.cents === 14000);
      });
      assert.ok(paid, 'paid at once');
      assert.equal(await page.locator('#billsList .bill-pay').count(), n - 1, 'the real row is gone already');
      const copy = page.locator('.is-ghost');
      assert.equal(await copy.count(), 1);
      assert.deepEqual(await copy.evaluate((el) => [el.inert, el.getAttribute('aria-hidden'), el.querySelectorAll('[id]').length, /Paid/.test(el.innerText)]), [true, 'true', 0, true]);
      await clean(page);
    });
  });

  test('the last bill paid: that all are paid is said once its row has gone', async () => {
    const s = seed();
    s['pocket-ledger:bills'] = JSON.stringify(JSON.parse(s['pocket-ledger:bills']).slice(0, 2));
    await withApp({ seed: s }, async (page) => {
      await opening(page);
      await page.locator('.bill-pay').first().scrollIntoViewIfNeeded();
      await pause(page, 900);
      const both = await page.evaluate(async () => {
        document.querySelector('#billsList .bill-pay').click();
        const out = [];
        const seen = (sel) => { const el = document.querySelector(sel); return el ? Number(getComputedStyle(el).opacity) : 0; };
        for (const t0 = performance.now(); performance.now() - t0 < 1500;) {
          await new Promise(requestAnimationFrame);
          out.push(Math.min(seen('.is-ghost'), seen('.bills-clear')));
        }
        return Math.max(...out);
      });
      assert.ok(both < 0.2, `never both at once: ${both}`);
      assert.match(await page.locator('.bills-clear').innerText(), /Every bill due this month is paid/);
      await clean(page);
      assert.equal(await page.locator('.bills-clear').evaluate((el) => getComputedStyle(el).opacity), '1');
    });
  });

  test('Undo while the tick still plays brings the bill back once', async () => {
    await withApp({}, async (page) => {
      await opening(page);
      await page.locator('.bill-pay').first().scrollIntoViewIfNeeded();
      await pause(page, 700);
      await page.evaluate(() => document.querySelector('#billsList .bill-pay').click());
      await pause(page, 120);
      await page.evaluate(() => document.getElementById('toastAction').click());
      assert.equal(await page.locator('.is-ghost').count(), 0, 'the copy makes way for the real one');
      await clean(page);
      assert.equal(await page.locator('#billsList [data-bill="u"]').count(), 1);
      assert.equal((await ledger(page)).expenses.filter((e) => e.note === 'Utilities').length, 0);
    });
  });

  test('a deleted entry leaves, and Undo puts it back where it was', async () => {
    await withApp({}, async (page) => {
      await page.locator('#tabMonth').tap();
      const names = () => page.evaluate(() => [...document.querySelectorAll('#ledger .entry')].map((e) => e.innerText.split('\n')[0]));
      await page.locator('#ledger .entry').nth(1).scrollIntoViewIfNeeded();
      const before = await names();
      await page.locator('#ledger .entry').nth(1).tap();
      await page.locator('#eDelete').tap();
      assert.equal((await names()).length, before.length - 1);
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await page.locator('#toastAction').tap();
      await clean(page);
      assert.deepEqual(await names(), before);
    });
  });

  test('the message can be pushed down, and a small push springs back', async () => {
    await withApp({}, async (page, ctx) => {
      await page.locator('#tabMonth').tap();
      await page.locator('#ledger .entry').first().tap();
      await page.locator('#eDelete').tap();
      await page.waitForFunction(() => document.getElementById('sheet').hidden);
      await still(page);
      const cdp = await ctx.newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const b = await page.locator('#toast').boundingBox();
      const push = async (far, wait) => {
        await touch('touchStart', b.x + 24, b.y + b.height / 2);
        for (let i = 1; i <= 4; i++) await touch('touchMove', b.x + 24, b.y + b.height / 2 + (far * i) / 4);
        await pause(page, wait);
        await touch('touchEnd');
      };
      await push(12, 200);
      await still(page);
      assert.ok(await page.locator('#toast').isVisible());
      assert.ok(Math.abs((await page.locator('#toast').boundingBox()).y - b.y) < 1, 'back in its place');
      await push(60, 0);
      await page.waitForFunction(() => document.getElementById('toast').hidden, null, { timeout: 1000 });
      await clean(page);
    });
  });
});

describe('opening', () => {
  const FIRST = (p) => p.addInitScript(() => {
    window.first = [];
    const look = () => {
      const c = document.querySelector('.col > .card');
      if (c) window.first.push(Number(getComputedStyle(c).opacity));
      if (window.first.length < 150) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  test('the cards come in once: they are never seen empty first', async () => {
    await withApp({ setup: async (p, ctx) => {
      await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await FIRST(p);
    } }, async (page) => {
      await page.waitForFunction(() => document.body.classList.contains('ready') && window.first.at(-1) === 1);
      const seen = await page.evaluate(() => window.first);
      assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'only ever more to see');
      assert.equal(seen[0], 0);
      // The date came in word by word, and is plain text again.
      await opening(page);
      await page.waitForFunction(() => !document.querySelector('.topbar.is-cued, .topbar.is-playing'));
      assert.equal(await page.locator('#todayTitle').innerHTML(), 'Tue 22 December');
    });
  });
  for (const [width, height] of [[390, 844], [568, 320], [320, 568]]) {
    test(`a figure in sight never stays at nothing, wherever the page is scrolled (${width} by ${height})`, async () => {
      await withApp({ width, height }, async (page) => {
        const stuck = [];
        for (const tab of ['#tabToday', '#tabMonth']) {
          await page.locator(tab).tap();
          stuck.push(...await page.evaluate(async () => {
            const { opened } = await import(new URL('js/ui/opening.js', location.href).href);
            const out = [];
            const bar = document.getElementById('tabbar').getBoundingClientRect().top;
            for (let y = 0; y < document.documentElement.scrollHeight - innerHeight + 60; y += 60) {
              scrollTo({ top: y, behavior: 'instant' });
              opened(); // as if the app had been opened right here
              await new Promise((r) => setTimeout(r, 70));
              for (const el of document.querySelectorAll('.gauge-value, #sofarGap, #sofarRiseValue, #chartTotal, .donut-center > :nth-child(2)')) {
                const r = el.getBoundingClientRect();
                if (r.height && r.top >= 0 && r.bottom <= bar && el.closest('.is-cued')) out.push(`${el.id || el.className} at ${y}`);
              }
            }
            return out;
          }));
        }
        assert.deepEqual(stuck, []);
      });
    });
  }
  test('the cards show even if the app trips over something while it starts', async () => {
    const { ctx, page } = await openApp(browser, srv.url, { setup: (p) => p.route('**/js/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("tripped")' })) });
    try {
      const seen = () => page.locator('.col > .card').first().evaluate((el) => getComputedStyle(el).opacity);
      assert.equal(await seen(), '0');
      await pause(page, 2200);
      assert.equal(await seen(), '1');
    } finally {
      await ctx.close();
    }
  });
});

describe('calm where it should be', () => {
  // Every way of moving there is, watched while walking through the app.
  const WATCH = () => {
    window.moved = new Set();
    const look = () => {
      for (const a of document.getAnimations()) {
        const t = a.effect.target;
        if (a.playState !== 'running' || !t || a.effect.getComputedTiming().duration < 20) continue;
        for (const k of a.effect.getKeyframes()) {
          for (const p of ['transform', 'translate', 'scale', 'rotate', 'clipPath', 'strokeDashoffset', 'filter', 'left', 'top', 'height', 'width']) if (p in k) window.moved.add(`${p} on ${t.id || t.className.baseVal || t.className}`);
        }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  };
  // With something asked about last week, so its card is there.
  const asked = () => ({ ...seed(), 'pocket-ledger:prefs': JSON.stringify({ waiting: [{ note: 'Lamp', cents: 4000, cat: 'shopping', code: 'SGD', asked: '2026-12-14', again: '2026-12-21' }] }) });
  const walk = async (page) => {
    await page.fill('#quickInput', 'kopi 1.80');
    await page.press('#quickInput', 'Enter');
    // A question: its answer, put off and undone, and the one from last week.
    await page.fill('#quickInput', 'jacket 9000?');
    await pause(page, 150);
    await page.locator('#qpLater').tap();
    await pause(page, 150);
    await page.locator('#quickUndo').tap();
    await pause(page, 150);
    await page.locator('#qpDrop').tap();
    await page.locator('#waitDrop').tap();
    await pause(page, 150);
    // Money back: which purchase, and off it.
    await page.fill('#quickInput', 'refund uniqlo 20');
    await pause(page, 150);
    await page.press('#quickInput', 'Enter');
    await pause(page, 150);
    await page.locator('#ringMonth').tap();
    await pause(page, 150);
    await page.locator('.bill-pay').first().tap();
    await pause(page, 150);
    await page.locator('#tabMonth').tap();
    await pause(page, 150);
    await page.locator('#prevMonth').tap();
    await pause(page, 150);
    await page.locator('#nextMonth').tap();
    await page.locator('#catCard [data-scope="everything"]').tap();
    await pause(page, 150);
    await page.locator('#ledger .entry').first().tap();
    await pause(page, 200);
    await page.locator('#eDelete').tap();
    await pause(page, 400);
    await page.locator('#settingsBtn').tap();
    await pause(page, 250);
    await page.locator('#sheetTop button[data-close]').tap();
    await pause(page, 300);
  };
  test('with reduced motion nothing moves, and what appears still fades', async () => {
    await withApp({ seed: asked(), reduced: true, setup: (p) => p.addInitScript(WATCH) }, async (page) => {
      await walk(page);
      assert.deepEqual(await page.evaluate(() => [...window.moved]), []);
      assert.equal(await page.locator('.is-cued, .is-playing, .drop').count(), 0);
      await page.evaluate(() => document.getElementById('settingsBtn').click());
      assert.ok(await page.evaluate(() => document.getAnimations().some((a) => a.effect.target.id === 'sheetPanel')), 'the sheet fades in');
      await clean(page);
    });
  });
  test('without it, the same walk does move', async () => {
    await withApp({ seed: asked(), setup: (p) => p.addInitScript(WATCH) }, async (page) => {
      await walk(page);
      const moved = await page.evaluate(() => [...window.moved]);
      assert.ok(moved.length > 12, `${moved}`);
      await clean(page);
    });
  });

  test('nothing that moves makes the page wider than the phone', async () => {
    await withApp({ width: 320, height: 568, seed: asked(), setup: (p) => p.addInitScript(() => {
      window.wide = [];
      const look = () => {
        const d = document.documentElement;
        const panel = document.getElementById('sheetPanel');
        if (d.scrollWidth > d.clientWidth) window.wide.push(`page ${d.scrollWidth}`);
        if (panel && panel.scrollWidth > panel.clientWidth) window.wide.push(`sheet ${panel.scrollWidth}`);
        requestAnimationFrame(look);
      };
      document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(look));
    }) }, async (page) => {
      await walk(page);
      await page.locator('#toastAction').tap();
      await page.locator('#tabToday').tap();
      await pause(page, 300);
      await page.locator('#settingsBtn').tap();
      await pause(page, 300);
      await page.locator('#sheetTop button[data-close]').tap();
      await pause(page, 300);
      assert.deepEqual(await page.evaluate(() => [...new Set(window.wide)]), []);
    });
  });

  test('every card on both tabs ends at rest once it has been seen', async () => {
    await withApp({}, async (page) => {
      for (const tab of ['#tabToday', '#tabMonth']) {
        await page.locator(tab).tap();
        for (const card of await page.locator('.col > .card:visible').all()) {
          await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await pause(page, 60);
          await card.evaluate((el) => el.scrollIntoView({ block: 'end' }));
          await pause(page, 60);
        }
        await page.waitForFunction(() => ![...document.querySelectorAll('.col > .card')].some((c) => c.offsetParent && [...c.querySelectorAll('.is-cued, .is-playing')].some((x) => x.offsetParent)) && !document.querySelector('.col > .card.is-playing'), null, { timeout: 4000 });
      }
      await clean(page);
      const cued = await page.evaluate(() => [...document.querySelectorAll('.is-cued')].filter((c) => c.offsetParent).map((c) => c.id));
      assert.deepEqual(cued, []);
      // And everything that came in is really there.
      const faint = await page.evaluate(() => [...document.querySelectorAll('.cal-day, .cat-row, .entry, .bill, .oneoff, .gauge, .card')].filter((el) => el.offsetParent && Number(getComputedStyle(el).opacity) < 0.3).map((el) => el.className));
      assert.deepEqual(faint, []);
    });
  });

  test('only what is cheap to draw moves: no widths, heights or places in a transition or keyframe', () => {
    const css = fs.readdirSync(path.join(ROOT, 'styles')).map((f) => fs.readFileSync(path.join(ROOT, 'styles', f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const transitions = [...css.matchAll(/transition:([^;]+);/g)].map((m) => m[1]);
    for (const t of transitions) assert.doesNotMatch(t, /\b(all|width|height|top|left|right|bottom|margin|padding)\b/, t);
    for (const [, body] of css.matchAll(/@keyframes [\w-]+\s*\{((?:[^{}]*\{[^{}]*\})*)/g)) assert.doesNotMatch(body, /\b(width|height|top|left|margin|padding)\s*:/, body);
  });
});
