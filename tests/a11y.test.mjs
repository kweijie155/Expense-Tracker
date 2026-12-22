// Keyboard and screen reader access: focus in and around sheets, looking at the charts by key, errors that go when
// they are put right, the examples' marker, and scrolling with no scrollbar in sight.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, ledger, openApp, plainSeed, serve } from './helpers.mjs';

let browser;
let site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser.close(); site.server.close(); });

const NOW = new Date('2026-12-22T10:00:00+08:00');
async function withApp(opts, fn) {
  const { ctx, page } = await openApp(browser, site.url, { seed: plainSeed(), now: NOW, ...opts });
  try {
    await fn(page, ctx);
    assert.deepEqual(page.errors, []);
  } finally {
    await ctx.close();
  }
}
const focus = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { id: a.id, data: { ...a.dataset }, text: (a.textContent || '').trim().slice(0, 40), inSheet: document.getElementById('sheetPanel').contains(a), body: a === document.body };
});
const opened = (page) => page.waitForFunction(() => document.activeElement && document.getElementById('sheetPanel').contains(document.activeElement));
const closed = (page) => page.waitForFunction(() => document.getElementById('sheet').hidden);
const seen = (page, sel) => page.locator(sel).first().isVisible();

const SHEETS = {
  settings: async (page) => { await page.focus('#settingsBtn'); await page.keyboard.press('Enter'); },
  entry: async (page) => { await page.click('#tabMonth'); await page.locator('#ledger .entry, .entry').first().focus(); await page.keyboard.press('Enter'); },
  bill: async (page) => { await page.locator('.bill-main').first().focus(); await page.keyboard.press('Enter'); },
  paste: async (page) => { await page.click('#settingsBtn'); await opened(page); await page.focus('#sPaste'); await page.keyboard.press('Enter'); },
  sync: async (page) => { await page.click('#settingsBtn'); await opened(page); await page.focus('#sSync'); await page.keyboard.press('Enter'); },
};

describe('access', { concurrency: 4 }, () => {
  for (const [name, open] of Object.entries(SHEETS)) {
    test(`${name}: Tab and Shift+Tab stay inside from the first press, and nothing hides under the fixed parts`, async () => {
      await withApp({ width: 320, height: 568 }, async (page) => {
        await open(page);
        await opened(page);
        await page.waitForTimeout(400);
        assert.deepEqual(await page.evaluate(() => [document.querySelector('.shell').inert, document.getElementById('tabbar').inert, document.getElementById('sheet').inert]), [true, true, false]);
        await page.evaluate(() => document.getElementById('sheetTitle').focus());
        await page.keyboard.press('Shift+Tab');
        const last = await focus(page);
        assert.ok(last.inSheet, 'Shift+Tab from the title stays in the sheet');
        await page.keyboard.press('Tab');
        const first = await focus(page);
        assert.ok(first.inSheet);
        for (const key of ['Tab', 'Shift+Tab']) {
          for (let i = 0; i < 30; i++) {
            await page.keyboard.press(key);
            const at = await page.evaluate(() => {
              const a = document.activeElement;
              const panel = document.getElementById('sheetPanel');
              if (!panel.contains(a)) return { out: a.id || a.tagName };
              const r = a.getBoundingClientRect();
              const top = document.getElementById('sheetTop');
              const pinned = [...panel.querySelectorAll('.is-pinned')].find((x) => x.getClientRects().length);
              const under = (bar, over) => bar && !bar.contains(a) && r.height > 0 && over(bar.getBoundingClientRect());
              return { id: a.id || a.name, hidden: under(top, (b) => r.top + r.height / 2 < b.bottom) || under(pinned, (b) => r.top + r.height / 2 > b.top) || r.top >= innerHeight || r.bottom <= 0 };
            });
            assert.ok(!at.out, `${key} left the sheet for ${at.out}`);
            assert.ok(!at.hidden, `${key}: ${at.id} is covered`);
          }
        }
      });
    });
  }

  test('closing gives the focus back to what opened the sheet, however it closes', async () => {
    await withApp({}, async (page) => {
      const ways = { Escape: () => page.keyboard.press('Escape'), back: () => page.goBack(), close: () => page.locator('.sheet-head [data-close]').click() };
      for (const [name, close] of Object.entries(ways)) {
        await SHEETS.bill(page);
        await opened(page);
        await close();
        await closed(page);
        assert.ok((await focus(page)).data.bill, name);
        assert.equal(await page.evaluate(() => document.querySelector('.shell').inert), false, name);
      }
      // Saving redraws the list: the same row gets it, not the one that was thrown away.
      await SHEETS.entry(page);
      await opened(page);
      const id = await page.evaluate(() => document.activeElement && document.querySelector('.entry').dataset.id);
      await page.fill('#eNote', 'Changed');
      await page.press('#eNote', 'Enter');
      await closed(page);
      const now = await focus(page);
      assert.equal(now.data.id, id);
      assert.match(now.text, /Changed/);
      // Deleted: the title of the list it was in.
      await page.keyboard.press('Enter');
      await opened(page);
      await page.click('#eDelete');
      await closed(page);
      const gone = await focus(page);
      assert.ok(!gone.body && !gone.inSheet, JSON.stringify(gone));
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H2');
    });
  });

  test('Escape still closes when the button that was tapped has gone', async () => {
    await withApp({}, async (page) => {
      await SHEETS.settings(page);
      await opened(page);
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('Tab');
      assert.ok((await focus(page)).inSheet);
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('Escape');
      await closed(page);
    });
  });

  test('the lock over a sheet: what is behind stays out of reach until both are gone', async () => {
    await withApp({}, async (page) => {
      const inert = () => page.evaluate(() => ['.shell', '#tabbar', '#sheet', '#toast'].map((s) => document.querySelector(s).inert));
      await page.click('#settingsBtn');
      await opened(page);
      await page.click('#sLockSet');
      await page.waitForFunction(() => !document.getElementById('lock').hidden);
      assert.deepEqual(await inert(), [true, true, true, true]);
      await page.click('#lockCancel');
      await page.waitForFunction(() => document.getElementById('lock').hidden);
      assert.deepEqual(await inert(), [true, true, false, false], 'the sheet is still up');
      await page.keyboard.press('Escape');
      await closed(page);
      assert.deepEqual(await inert(), [false, false, false, false]);
    });
  });

  test('This month so far can be gone through by key: the same figures as by touch, in words too', async () => {
    await withApp({}, async (page) => {
      const day = page.locator('#sofarDay');
      const head = () => page.evaluate(() => ['sofarLabel', 'sofarGap', 'sofarSub'].map((id) => document.getElementById(id).textContent));
      await page.locator('#sofarCard').scrollIntoViewIfNeeded();
      // The figures count up once, on opening. Read them after that.
      await page.waitForFunction(() => document.getElementById('sofarGap').textContent !== 'S$0 more' && !document.querySelector('#sofarCard.is-cued, #sofarCard.is-playing'));
      const before = await head();
      await page.locator('#quickInput').focus();
      for (let i = 0; i < 40 && (await focus(page)).id !== 'sofarDay'; i++) await page.keyboard.press('Tab');
      assert.equal((await focus(page)).id, 'sofarDay', 'Tab gets there');
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.getElementById('sofarChart')).outlineStyle), 'none', 'and it shows');
      await page.keyboard.press('Home');
      for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
      const byKey = await head();
      assert.equal(byKey[0], 'By day 10');
      const says = await day.getAttribute('aria-valuetext');
      assert.match(says, /^By 10 December: S\$[\d,]+ (more|less)\. S\$[\d,]+, against S\$[\d,]+ by 10 November$/);
      for (const n of byKey[2].match(/[\d,]+/g)) assert.ok(says.includes(n), `${n} in "${says}"`);
      await page.keyboard.press('Tab');
      assert.deepEqual(await head(), before, 'leaving goes back to today');
      // The same day by touch says the same.
      const box = await page.locator('#sofarChart svg').boundingBox();
      await page.touchscreen.tap(box.x + 1 + ((box.width - 32) * 10) / 22, box.y + 40);
      assert.deepEqual(await head(), byKey);
    });
  });

  test('the month chart can be gone through by key', async () => {
    await withApp({}, async (page) => {
      await page.click('#tabMonth');
      await page.locator('#nextMonth').focus();
      for (let i = 0; i < 6 && (await focus(page)).id !== 'chartDay'; i++) await page.keyboard.press('Tab');
      assert.equal((await focus(page)).id, 'chartDay');
      await page.keyboard.press('ArrowLeft');
      const tip = page.locator('#chart .ch-tip');
      assert.match(await tip.textContent(), /21 Dec.*that day.*so far/);
      assert.equal(await page.getAttribute('#chartDay', 'aria-valuetext'), await tip.textContent());
      await page.keyboard.press('Home');
      assert.match(await tip.textContent(), /1 Dec/);
      await page.keyboard.press('Shift+Tab');
      assert.ok(await tip.isHidden());
      await page.click('#prevMonth');
      assert.equal(await page.getAttribute('#chartDay', 'max'), '30');
    });
  });

  test('a chart with nothing in it has no slider', async () => {
    await withApp({}, async (page) => {
      await page.click('#tabMonth');
      await page.click('#nextMonth').catch(() => {});
      for (let i = 0; i < 3; i++) await page.click('#prevMonth');
      assert.ok(await page.locator('#chartDay').isHidden());
    });
  });

  test('an error goes when the field is right, stays while it is wrong, and keeps what was typed', async () => {
    await withApp({}, async (page) => {
      const state = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return [el.getAttribute('aria-invalid'), Boolean(el.closest('[data-invalid]'))]; }, sel);
      await page.click('#settingsBtn');
      await opened(page);
      await page.fill('#sBudget', 'abc');
      await page.click('#settingsForm button[type="submit"]');
      assert.deepEqual(await state('#sBudget'), ['true', true]);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'sBudget');
      await page.fill('#sBudget', 'abcd');
      assert.deepEqual(await state('#sBudget'), ['true', true], 'still wrong');
      assert.notEqual(await page.textContent('#sBudgetError'), '');
      await page.fill('#sBudget', '1200');
      assert.deepEqual(await state('#sBudget'), [null, false]);
      assert.equal(await page.textContent('#sBudgetError'), '');
      assert.ok(await page.locator('#settingsForm button[type="submit"]').isEnabled());
      // Two limits share one message: it goes with the last of them.
      await page.evaluate(() => { document.getElementById('sLimitsBox').open = true; });
      const limits = page.locator('#sLimits input');
      await limits.nth(0).fill('x');
      await limits.nth(1).fill('-');
      await page.click('#settingsForm button[type="submit"]');
      assert.equal(await limits.nth(0).getAttribute('aria-describedby'), 'sLimitsError');
      await limits.nth(0).fill('10');
      assert.notEqual(await page.textContent('#sLimitsError'), '');
      assert.equal(await limits.nth(0).getAttribute('aria-invalid'), null);
      await limits.nth(1).fill('');
      assert.equal(await page.textContent('#sLimitsError'), '');
      await page.click('#settingsForm button[type="submit"]');
      await closed(page);
      assert.equal((await ledger(page)).settings.budget, 120000);

      await SHEETS.bill(page);
      await opened(page);
      await page.fill('#bDay', '40');
      await page.fill('#bName', '');
      await page.click('#billForm button[type="submit"]');
      await page.fill('#bName', 'Rent');
      assert.equal(await page.textContent('#bNameError'), '');
      assert.notEqual(await page.textContent('#bDayError'), '', 'the other one is still wrong');
      await page.fill('#bDay', '4');
      assert.equal(await page.textContent('#bDayError'), '');
    });
  });

  test('examples say so on both tabs, above the figures, and stop with the first entry', async () => {
    for (const width of [320, 390]) {
      await withApp({ seed: null, width }, async (page) => {
        const note = page.locator('#exampleNote');
        assert.match(await note.innerText(), /Example ledger/);
        for (const tab of ['#tabToday', '#tabMonth']) {
          await page.click(tab);
          const [a, b] = await page.evaluate(() => [document.getElementById('exampleNote').getBoundingClientRect(), document.querySelector('.layout').getBoundingClientRect()].map((r) => [r.top, r.bottom, r.width]));
          assert.ok(a[0] >= 0 && a[1] <= b[0], `${tab}: above the figures and on screen`);
          assert.ok(a[1] - a[0] <= 60, `one short strip, not ${a[1] - a[0]}px`);
        }
        await page.click('#tabToday');
        assert.equal(await page.locator('#quickForm .field-hint').count(), 0);
        await page.fill('#quickInput', 'kopi 1.80');
        await page.press('#quickInput', 'Enter');
        assert.ok(await note.isHidden());
        assert.match(await page.textContent('#quickDoneText'), /Examples cleared/);
        await page.click('#quickUndo');
        assert.ok(await note.isVisible(), 'Undo brings the examples and their marker back');
      });
    }
  });

  test('no scrollbar anywhere, and everything still scrolls: page, sheet, strips and lock', async () => {
    for (const [width, height] of [[320, 568], [844, 390], [1200, 700]]) {
      await withApp({ width, height }, async (page) => {
        const bars = () => page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => {
          const s = getComputedStyle(el);
          if (!el.getClientRects().length) return false;
          if (s.scrollbarWidth !== 'none') return true;
          if (!/(auto|scroll)/.test(s.overflowX + s.overflowY)) return false;
          return getComputedStyle(el, '::-webkit-scrollbar').display !== 'none' && el.offsetWidth - el.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) > 0.5;
        }).map((el) => el.id || el.className || el.tagName));
        const y = () => page.evaluate(() => scrollY);
        assert.deepEqual(await bars(), [], `${width}x${height}`);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 300);
        await page.waitForFunction(() => scrollY > 100);
        await page.evaluate(() => { scrollTo(0, 0); document.activeElement.blur(); });
        await page.keyboard.press('PageDown');
        await page.waitForFunction(() => scrollY > 100, null, { timeout: 3000 });
        await page.waitForTimeout(300);

        const was = await y();
        await page.evaluate(() => document.getElementById('settingsBtn').click());
        await opened(page);
        await page.waitForTimeout(400);
        assert.deepEqual(await bars(), [], 'with a sheet open');
        const top = () => page.evaluate(() => Math.max(document.getElementById('sheetPanel').scrollTop, document.getElementById('sheet').scrollTop));
        await page.keyboard.press('PageDown');
        await page.waitForTimeout(350);
        const byKey = await top();
        assert.ok(byKey > 50, `the sheet scrolls by key at ${width}x${height}: ${byKey}`);
        await page.mouse.wheel(0, 200);
        await page.waitForTimeout(350);
        assert.ok((await top()) > byKey, 'and by wheel');
        assert.equal(await y(), was, 'the page behind holds still');
        await page.keyboard.press('Escape');
        await closed(page);
        await page.evaluate(() => { scrollTo(0, 0); document.activeElement.blur(); });
        await page.keyboard.press('PageDown');
        await page.waitForFunction(() => scrollY > 100, null, { timeout: 3000 });

        // The strip of repeat chips goes sideways.
        await page.evaluate(() => scrollTo(0, 0));
        const strip = await page.evaluate(() => {
          const el = [...document.querySelectorAll('.shell *')].find((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 10 && x.getClientRects().length);
          if (!el) return null;
          el.scrollLeft = 40;
          return el.scrollLeft;
        });
        if (width === 320) assert.equal(strip, 40);
      });
    }
  });
});
