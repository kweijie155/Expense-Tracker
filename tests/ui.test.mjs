// Phone-sized browser tests (Chromium via Playwright). Run: node --test tests/*.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openApp, inView, overSeed, emptySeed, iso } from './helpers.mjs';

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

async function withApp(opts, fn) {
  const { ctx, page } = await openApp(browser, srv.url, opts);
  try {
    await fn(page);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
const sheetOpen = (page) => page.locator('#sheet').evaluate((el) => !el.hidden);
async function waitSheetClosed(page) {
  await page.waitForFunction(() => document.getElementById('sheet').hidden, null, { timeout: 2000 });
}
// The control that a tap at (x, y) lands on, so a hit area grown with ::after counts.
const hitAt = (page, x, y) => page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  return el ? (el.id || el.className || el.tagName) : null;
}, [x, y]);

test('phones get a tab bar: Today first, Month on tap', async () => {
  await withApp({}, async (page) => {
    assert.ok(await page.locator('#tabbar').isVisible());
    assert.equal(await page.locator('#tabToday').getAttribute('aria-current'), 'page');
    assert.ok(await page.locator('#quickInput').isVisible());
    assert.ok(await page.locator('#monthPanel').isHidden());
    await page.locator('#tabMonth').tap();
    assert.equal(await page.locator('#tabMonth').getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('#tabToday').getAttribute('aria-current'), null);
    assert.ok(await page.locator('#monthLabel').isVisible());
    assert.ok(await page.locator('#todayPanel').isHidden());
    // The tab bar stays on screen and nothing hides behind it at the end of the page.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const bar = await page.locator('#tabbar').boundingBox();
    const foot = await page.locator('.footer').boundingBox();
    assert.ok(bar.y + bar.height <= 844 + 1, 'tab bar at the bottom of the screen');
    assert.ok(foot.y + foot.height <= bar.y + 1, 'footer ends above the tab bar');
  });
});

test('the Today tab is short enough to take in at a glance', async () => {
  await withApp({}, async (page) => {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    assert.ok(h < 844 * 3.5, `Today is ${h}px tall`);
  });
});

test('wide screens keep both columns and no tab bar', async () => {
  await withApp({ width: 1100, height: 800 }, async (page) => {
    assert.ok(await page.locator('#tabbar').isHidden());
    assert.ok(await page.locator('#quickInput').isVisible());
    assert.ok(await page.locator('#monthLabel').isVisible());
  });
});

test('the + tab opens the log field from the Month tab', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.evaluate(() => window.scrollTo(0, 3000));
    await page.locator('#tabLog').tap();
    assert.equal(await page.locator('#tabToday').getAttribute('aria-current'), 'page');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'quickInput');
    assert.ok(await inView(page, '#quickInput'));
  });
});

test('Back closes a sheet instead of leaving the app', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    const len = await page.evaluate(() => history.length);
    await page.locator('.entry').first().tap();
    assert.ok(await sheetOpen(page));
    assert.equal(await page.evaluate(() => history.length), len + 1, 'opening a sheet adds one history step');
    await page.goBack();
    await waitSheetClosed(page);
    assert.ok(await page.locator('#monthLabel').isVisible(), 'still in the app');
    // Closing with the button also takes its history step back, so Back never needs two presses.
    await page.locator('.entry').first().tap();
    await page.locator('#sheet [data-close].icon-btn').tap();
    await waitSheetClosed(page);
    await page.locator('.entry').first().tap();
    await page.goBack();
    await waitSheetClosed(page);
  });
});

test('sheets sit at the bottom of a phone with Save in reach', async () => {
  await withApp({ width: 375, height: 667 }, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('.entry').first().tap();
    await page.waitForTimeout(450);
    const panel = await page.locator('.sheet-panel').boundingBox();
    assert.ok(Math.abs(panel.y + panel.height - 667) <= 1, `panel bottom at ${panel.y + panel.height}`);
    assert.ok(await page.locator('.sheet-grab').isVisible(), 'grab handle');
    // With an error showing, Save is still on screen.
    await page.locator('#eAmount').fill('');
    await page.locator('#entryForm button[type="submit"]').tap();
    const save = await page.locator('#entryForm button[type="submit"]').boundingBox();
    assert.ok(save.y + save.height <= 667 + 1 && save.y >= 0, `Save at ${save.y}`);
  });
});

test('a phone on its side keeps the bottom sheet, with Save on screen', async () => {
  await withApp({ width: 844, height: 390 }, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('.entry').first().tap();
    await page.waitForTimeout(450);
    const panel = await page.locator('.sheet-panel').boundingBox();
    assert.ok(Math.abs(panel.y + panel.height - 390) <= 1, `panel bottom at ${panel.y + panel.height}`);
    assert.ok(panel.width <= 562, `panel ${panel.width}px wide`);
    const save = await page.locator('#entryForm button[type="submit"]').boundingBox();
    assert.ok(save.y >= 0 && save.y + save.height <= 391, `Save at ${save.y}`);
  });
});

test('dragging the handle down closes a sheet; a short drag springs back', async () => {
  await withApp({}, async (page) => {
    await page.locator('#settingsBtn').tap();
    await page.waitForTimeout(450);
    const g = await page.locator('.sheet-grab').boundingBox();
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 30, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.ok(await sheetOpen(page), 'short drag keeps it open');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 220, { steps: 8 });
    await page.mouse.up();
    await waitSheetClosed(page);
  });
});

test('over budget, the rings fill in the alert colour instead of going blank', async () => {
  await withApp({ seed: overSeed() }, async (page) => {
    await page.waitForTimeout(1000);
    for (const id of ['#ringToday', '#ringMonth']) {
      const bar = await page.locator(`${id} .gauge-bar`).evaluate((el) => ({ cls: el.getAttribute('class'), opacity: getComputedStyle(el).opacity, offset: parseFloat(getComputedStyle(el).strokeDashoffset) }));
      assert.match(bar.cls, /lv-alert/, id);
      assert.equal(bar.opacity, '1', `${id} arc is drawn`);
      assert.ok(bar.offset < 1, `${id} ring is full (offset ${bar.offset})`);
      assert.ok(await page.locator(`${id} .gauge-unit.is-over`).isVisible(), `${id} says over in the alert colour`);
      const label = await page.locator(id).getAttribute('aria-label');
      assert.doesNotMatch(label, /Show (details|how)/, 'VoiceOver label has no instructions tacked on');
    }
  });
});

test('a picked category stays with its own entry, and the confirmation names the category', async () => {
  await withApp({}, async (page) => {
    await page.locator('#quickInput').tap();
    await page.locator('#quickInput').fill('kopi 1.80');
    await page.locator('#qpCat').tap();
    await page.locator('#qpCats [data-cat="groceries"]').tap();
    assert.equal(await page.locator('#qpCatLabel').textContent(), 'Groceries');
    await page.locator('#qpDate').tap();
    await page.locator('#qpDates [data-when="yesterday"]').tap();
    // Replace the text without emptying the field first: a new entry.
    await page.locator('#quickInput').fill('chicken rice 5.50');
    assert.equal(await page.locator('#qpCatLabel').textContent(), 'Food');
    assert.equal(await page.locator('#qpDateLabel').textContent(), 'Today');
    await page.locator('#quickAdd').tap();
    const done = await page.locator('#quickDoneText').textContent();
    assert.match(done, /Chicken rice/);
    assert.match(done, /Food/);
    assert.doesNotMatch(done, /Sun 20 Dec/);
    // Typing more of the same description keeps the pick.
    await page.locator('#quickInput').fill('chicken');
    await page.locator('#qpCat').tap();
    await page.locator('#qpCats [data-cat="family"]').tap();
    await page.locator('#quickInput').fill('chicken rice 8');
    assert.equal(await page.locator('#qpCatLabel').textContent(), 'Family');
  });
});

test('Log again gives a tick on the chip that was tapped', async () => {
  await withApp({}, async (page) => {
    const chip = page.locator('.repeat').first();
    const note = await chip.getAttribute('data-note');
    await chip.tap();
    const done = page.locator(`.repeat.is-done[data-note="${note}"]`);
    assert.ok(await done.isVisible(), 'tapped chip shows it was logged');
  });
});

test('typing an entry that clears the examples does not leave example chips behind', async () => {
  await withApp({}, async (page) => {
    assert.ok(await page.locator('.repeat[data-note="MRT"]').count(), 'examples offer MRT');
    await page.locator('#quickInput').fill('kopi 1.80');
    await page.locator('#quickInput').press('Enter');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.repeat[data-note="MRT"]').count(), 0, 'example chips are gone with the examples');
  });
});

test('"See entries" in Today\'s focus opens the Month tab at the filtered entries', async () => {
  const seed = overSeed();
  seed['pocket-ledger:settings'] = JSON.stringify({ budget: 999900, income: 420000, limits: { food: 30000 } });
  await withApp({ seed }, async (page) => {
    assert.equal(await page.locator('#focusAction').textContent(), 'See entries');
    await page.locator('#focusAction').tap();
    await page.waitForTimeout(700);
    assert.equal(await page.locator('#tabMonth').getAttribute('aria-current'), 'page');
    assert.ok(await inView(page, '#ledgerTitle'), 'entries heading in view');
    assert.ok(await page.locator('#filterChip').isVisible(), 'filter chip shows');
  });
});

test('tapping a category offers a way to its entries', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('.cat-row[data-cat="food"]').tap();
    const link = page.locator('#catShow');
    assert.ok(await link.isVisible());
    assert.match(await link.textContent(), /Food/);
    assert.ok(await inView(page, '#catShow'), 'link sits next to the list you tapped');
    await link.tap();
    await page.waitForTimeout(700);
    assert.ok(await inView(page, '#filterChip'));
    // Rows that are not selected stay readable: their text is not faded.
    const op = await page.locator('.cat-row[data-cat="transport"] .cat-name').evaluate((el) => getComputedStyle(el.closest('.cat-row')).opacity);
    assert.equal(op, '1');
  });
});

for (const width of [320, 390]) {
  test(`month name stays on one line and the arrows keep their place (${width}px)`, async () => {
    await withApp({ width }, async (page) => {
      await page.locator('#tabMonth').tap();
      const next1 = await page.locator('#nextMonth').boundingBox();
      await page.locator('#prevMonth').tap();
      const next2 = await page.locator('#nextMonth').boundingBox();
      const label = await page.locator('#monthLabel').boundingBox();
      assert.ok(Math.abs(next1.x - next2.x) < 1, `next arrow moved ${next2.x - next1.x}px`);
      assert.ok(label.height < 30, `label is ${label.height}px tall`);
      assert.ok(await page.locator('#thisMonth').isVisible(), 'a way back to this month');
    });
  });
}

test('a tap on the chart leaves that day\'s figures showing', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    const box = await page.locator('#chart svg').boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await page.waitForTimeout(200);
    assert.ok(await page.locator('.ch-tip').isVisible());
  });
});

test('blocked storage shows a lasting warning at the top', async () => {
  await withApp({ blockStorage: true }, async (page) => {
    assert.ok(await page.locator('#storageBanner').isVisible());
    assert.ok(await inView(page, '#storageBanner'));
    await page.locator('#quickInput').fill('kopi 1.80');
    await page.locator('#quickAdd').tap();
    assert.ok(await page.locator('#quickDone.is-warn').isVisible(), 'the logged line warns instead of ticking');
  });
});

test('with nothing logged at all, the Month tab shows one clear card', async () => {
  await withApp({ seed: emptySeed() }, async (page) => {
    await page.locator('#tabMonth').tap();
    assert.ok(await page.locator('#monthEmpty').isVisible());
    assert.ok(await page.locator('#trendCard').isHidden());
    assert.ok(await page.locator('#catCard').isHidden());
  });
});

test('controls are at least 44px to tap', async () => {
  await withApp({}, async (page) => {
    // Quick-add chips
    await page.locator('#quickInput').fill('kopi 1.80');
    await page.locator('#qpCat').tap();
    for (const sel of ['#qpCat', '#qpDate', '#qpCats [data-cat="food"]']) {
      const b = await page.locator(sel).boundingBox();
      assert.ok(b.height >= 44, `${sel} is ${b.height}px tall`);
    }
    await page.locator('#quickInput').fill('');
    // Scope switch and filter chip: their tap area reaches 44px even where the drawing is smaller.
    await page.locator('#tabMonth').tap();
    await page.locator('.cat-row[data-cat="food"]').tap();
    for (const sel of ['#scopeAll', '#filterChip', '#searchAll', '#search']) {
      await page.locator(sel).scrollIntoViewIfNeeded();
      const b = await page.locator(sel).boundingBox();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const id = sel.slice(1);
      assert.equal(await hitAt(page, cx, cy - 21), id, `${sel} top edge of a 44px target`);
      assert.equal(await hitAt(page, cx, cy + 21), id, `${sel} bottom edge of a 44px target`);
    }
    // Toast Undo
    await page.locator('.entry').first().tap();
    await page.locator('#eDelete').tap();
    const t = await page.locator('#toastAction').boundingBox();
    assert.ok(t.height >= 44, `Undo is ${t.height}px tall`);
  });
});

test('long text and huge amounts stay inside the screen at 320px', async () => {
  const LONG = 'Comprehensive family health insurance premium with rider plan';
  const seed = {
    'pocket-ledger:expenses': JSON.stringify([
      { id: 'a', created: 1, date: iso(2026, 12, 21), note: 'Birthday dinner for grandma at the seafood restaurant by the river with cousins', cat: 'shopping', cents: 98765432 },
      { id: 'b', created: 2, date: iso(2026, 12, 18), note: LONG, cat: 'bills', cents: 99999999 },
    ]),
    'pocket-ledger:bills': JSON.stringify([{ id: 'b1', created: 1, name: LONG, cents: 99999999, day: 28, freq: 'monthly', month: null }]),
    'pocket-ledger:settings': JSON.stringify({ budget: 999999900, income: 1250000000, limits: { shopping: 5000 } }),
  };
  await withApp({ width: 320, height: 568, seed }, async (page) => {
    const check = async () => page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('[hidden], .repeats')) continue;
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > vw + 1 || r.left < -1)) out.push(el.className || el.tagName);
      }
      return out;
    });
    assert.deepEqual(await check(), []);
    const bill = await page.locator('.bill-name').first().boundingBox();
    assert.ok(bill.width >= 150, `bill name column is ${bill.width}px`);
    assert.ok((await page.locator('#todayTitle').boundingBox()).height < 40, 'date heading on one line');
    await page.locator('#tabMonth').tap();
    assert.deepEqual(await check(), []);
    const amt = await page.locator('.cat-row .cat-amt').first().boundingBox();
    assert.ok(amt.height < 26, `category amount on one line (${amt.height}px)`);
    const scope = await page.locator('#scopeAll').boundingBox();
    assert.ok(scope.height < 40, 'scope labels on one line');
  });
});

test('reduced motion still opens sheets and shows feedback', async () => {
  await withApp({ reduced: true }, async (page) => {
    await page.locator('#settingsBtn').tap();
    assert.ok(await sheetOpen(page));
    assert.ok(await page.locator('#sBudget').isVisible());
    await page.locator('#sheet [data-close].icon-btn').tap();
    await waitSheetClosed(page);
  });
});

test('settings placeholders fit their boxes', async () => {
  await withApp({ width: 320, height: 568 }, async (page) => {
    await page.locator('#settingsBtn').tap();
    for (const id of ['sBudget', 'sIncome', 'sJoint']) {
      const fits = await page.locator(`#${id}`).evaluate((el) => {
        const c = document.createElement('canvas').getContext('2d');
        const cs = getComputedStyle(el, '::placeholder');
        c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return c.measureText(el.placeholder).width <= el.clientWidth - 2;
      });
      assert.ok(fits, `${id} placeholder fits`);
    }
  });
});

test('each tab keeps its place; tapping the open tab goes back to its top', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.locator('#tabToday').tap();
    assert.equal(await page.evaluate(() => window.scrollY), 0, 'Today starts at its own top');
    await page.locator('#tabMonth').tap();
    assert.equal(await page.evaluate(() => window.scrollY), 1800, 'Month is where it was left');
    await page.locator('#tabMonth').tap();
    await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 3000 });
    // Closing a sheet takes a history step back; the browser must not move the page when it does.
    assert.equal(await page.evaluate(() => history.scrollRestoration), 'manual');
  });
});

test('messages sit above the tab bar', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('.entry').first().tap();
    await page.locator('#eDelete').tap();
    const t = await page.locator('#toast').boundingBox();
    const bar = await page.locator('#tabbar').boundingBox();
    assert.ok(t.y + t.height <= bar.y, `toast ends at ${t.y + t.height}, bar starts at ${bar.y}`);
  });
});

test('six-month figures and category details stay readable at 320px', async () => {
  const seed = {
    'pocket-ledger:expenses': JSON.stringify([
      { id: 'a', created: 1, date: iso(2026, 12, 10), note: 'Dinner', cat: 'food', cents: 98765432 },
      { id: 'b', created: 2, date: iso(2026, 11, 10), note: 'Dinner', cat: 'food', cents: 311300 },
      { id: 'c', created: 3, date: iso(2026, 10, 10), note: 'Dinner', cat: 'food', cents: 264400 },
    ]),
    'pocket-ledger:bills': '[]',
    'pocket-ledger:settings': JSON.stringify({ budget: 999999900, limits: { food: 99999900 } }),
  };
  await withApp({ width: 320, height: 568, seed }, async (page) => {
    await page.locator('#tabMonth').tap();
    const boxes = await page.locator('.trend-amt').evaluateAll((els) => els.map((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const b = r.getBoundingClientRect();
      return [b.left, b.right];
    }));
    for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i][0] >= boxes[i - 1][1], `month ${i} label overlaps the one before`);
    const sub = await page.locator('.cat-row[data-cat="food"] .cat-sub').boundingBox();
    assert.ok(sub.height < 22, `the limit line under Food fits on one line (${sub.height}px)`);
  });
});

test('a tapped button does not keep its hover colour on a touch screen', async () => {
  await withApp({}, async (page) => {
    await page.locator('#quickInput').fill('kopi 1.80');
    await page.locator('#quickAdd').tap();
    const bg = await page.locator('#quickAdd').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(bg, 'rgb(216, 196, 135)');
  });
});
