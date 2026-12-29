// The Today tab's rings and "This month so far" card, the calendar's category switch, big one-offs, and the app's
// name and icon. Phone-sized Chromium via Playwright. Run: node --test tests/*.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, serve, launch, openApp, inView, plainSeed, emptySeed, overSeed, iso } from './helpers.mjs';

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
  const { ctx, page } = await openApp(browser, srv.url, { now: DEC22, seed: plainSeed(), ...opts });
  try {
    await fn(page, ctx);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
const pause = (page, ms = 400) => page.waitForTimeout(ms);
// innerText keeps line breaks and the no-break spaces; one plain line is easier to match.
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ').trim();
const settled = (page) => page.waitForFunction(() => !document.querySelector('#sofarCard.is-cued, #sofarCard.is-playing'), null, { timeout: 4000 });
// The arcs glide their last few pixels after the card has stopped playing: on a busy machine that can take a moment.
const ringsStill = (page) => page.waitForFunction(() => {
  const rings = document.querySelector('#gauges');
  return rings.querySelector('.gauge-unit').textContent && !rings.matches('.is-cued, .is-playing') && rings.getAnimations({ subtree: true }).every((a) => a.playState !== 'running');
}, null, { timeout: 4000 });
// Where the third ring's arcs begin and end, in hundredths of the ring.
const arcs = (page) => page.evaluate(() => {
  const [day, bills] = ['is-everyday', 'is-bills'].map((c) => getComputedStyle(document.querySelector(`#ringBills .${c}`)));
  const long = parseFloat(bills.strokeDasharray);
  const from = long + 200 - parseFloat(bills.strokeDashoffset);
  return { everyday: 100 - parseFloat(day.strokeDashoffset), bills: { from, to: from + long }, shows: [day.opacity, bills.opacity], bead: getComputedStyle(document.querySelector('#ringBills .gauge-head')).opacity };
});
// A S$2,500 budget with S$299 of it left on the 22nd: S$29.90 a day.
function budgetSeed(...today) {
  const list = [['a', '2026-12-05', 'Groceries', 'groceries', 220100], ...today.map((cents, i) => [`t${i}`, '2026-12-22', 'Lunch', 'food', cents])];
  return {
    ...emptySeed(),
    'pocket-ledger:expenses': JSON.stringify(list.map(([id, date, note, cat, cents]) => ({ id, created: 1, date, note, cat, cents }))),
    'pocket-ledger:settings': JSON.stringify({ budget: 250000, income: null, limits: {} }),
  };
}

// Every test opens its own phone, so two can run next to each other.
describe('today and month', { concurrency: 2 }, () => {
test('the third ring is this month with bills, split into everyday and bills', async () => {
  await withApp({}, async (page) => {
    await pause(page, 900);
    // S$1,955 everyday and S$1,687 in bills so far.
    assert.equal(await text(page, '#ringBills .gauge-label'), 'With bills');
    await ringsStill(page);
    assert.equal(await text(page, '#ringBills .gauge-value'), 'S$ 3,641');
    assert.equal(await text(page, '#ringBills .gauge-unit'), 'S$138 due');
    assert.match(await text(page, '#ringBills .gauge-status'), /1,687 bills/);
    assert.match(await page.locator('#ringBills').getAttribute('aria-label'), /With bills: S\$3,641 this month.*S\$1,954 everyday.*S\$1,687 in bills \(46%\)\. S\$138 in bills still to come/);
    // The open end of the ring is the bill still to come: 3,641 of 3,780.
    const { everyday, bills } = await arcs(page);
    assert.ok(Math.abs(bills.to - 96.3) < 1, 'spent so far');
    assert.ok(Math.abs(everyday - 51.7) < 1, 'the everyday part');
    assert.ok(bills.from - everyday > 2.5 && bills.from - everyday < 4.5, 'and the bills a little after it');
    await page.locator('#ringBills').tap();
    assert.match(await text(page, '#ringDetail'), /S\$1,953\.55 everyday and S\$1,687\.00 in bills \(46%\)/);
    assert.match(await text(page, '#ringDetail'), /S\$138\.40 in bills still to come/);
    // The savings rate lost its ring, not its place: pay can still be added from here.
    await page.locator('#ringDetail .link-btn').tap();
    await pause(page);
    assert.ok(await page.locator('#sIncome').isVisible());
  });
});

test('each part of the third ring shows, however small, and the two never touch', async () => {
  const cap = 1.23; // a round end, in hundredths of the ring
  const seedOf = (everyday, paid, due) => ({
    ...emptySeed(),
    'pocket-ledger:expenses': JSON.stringify([['a', 'Lunch', 'food', everyday], ['b', 'Rent', 'bills', paid]].filter(([, , , cents]) => cents).map(([id, note, cat, cents]) => ({ id, created: 1, date: '2026-12-05', note, cat, cents }))),
    'pocket-ledger:bills': JSON.stringify(due ? [{ id: 'd', created: 1, name: 'Water', cents: due, day: 28, freq: 'monthly', month: null }] : []),
  });
  await Promise.all([[100000, 100, 0], [100, 100000, 0], [50000, 50000, 0], [50000, 100, 50000], [100000, 100, 100]].map((sums) => withApp({ seed: seedOf(...sums) }, async (page) => {
    await ringsStill(page);
    await pause(page, 700);
    const { everyday, bills, shows, bead } = await arcs(page);
    assert.deepEqual(shows, ['1', '1'], `${sums}`);
    assert.equal(bead, sums[2] > 1000 ? '1' : '0', `${sums}: a bead only while something is still to come`);
    assert.ok(bills.from - cap - (everyday + cap) > 0.5, `${sums}: ${everyday} then ${bills.from}`);
    assert.ok(bills.to >= bills.from && 100 - cap - (bills.to + cap) > 0.5, `${sums}: ends at ${bills.to}`);
  })));
  // Bills alone fill it from the top.
  await withApp({ seed: seedOf(0, 100000, 0) }, async (page) => {
    await ringsStill(page);
    await pause(page, 700);
    const { bills } = await arcs(page);
    assert.deepEqual([Math.round(bills.from), Math.round(bills.to)], [0, 100]);
  });
});

test('with take-home pay set, the savings rate is in the third ring\'s details', async () => {
  await withApp({ seed: plainSeed({ settings: { budget: 200000, income: 600000 } }) }, async (page) => {
    await page.locator('#ringBills').tap();
    assert.match(await text(page, '#ringDetail'), /savings rate of \d+%/);
  });
});

test('with no budget, the first two rings lead to setting one', async () => {
  await withApp({}, async (page) => {
    await page.locator('#ringMonth').tap();
    await page.locator('#ringDetail .link-btn').tap();
    await pause(page);
    assert.ok(await page.locator('#sBudget').isVisible());
  });
});

test('This month so far: a line against the same days last month, and the biggest rise', async () => {
  await withApp({}, async (page) => {
    await settled(page);
    assert.equal(await text(page, '#sofarMeta'), 'vs 1-22 Nov');
    assert.equal(await text(page, '#sofarGap'), 'S$997 more');
    assert.equal(await text(page, '#sofarSub'), '1,954 vs 957');
    assert.equal(await page.locator('#sofarChart path.sf-line').count(), 1);
    assert.equal(await page.locator('#sofarChart path.sf-prev').count(), 1);
    assert.match(await page.locator('#sofarChart').getAttribute('aria-label'), /S\$1,954 by 22 December.*S\$957 on the same days in November/);
    const labels = await page.locator('#sofarChart text').allTextContents();
    assert.ok(labels.includes('Dec') && labels.includes('Nov'), `lines are named: ${labels}`);
    assert.match(await text(page, '#sofarRise'), /Biggest rise \+S\$625 Leisure/);
    // The old cards and the hint are gone.
    for (const id of ['focusText', 'focusAction', 'contribs', 'contribMore', 'quickHint', 'ringSaving']) assert.equal(await page.locator(`#${id}`).count(), 0, id);
    assert.doesNotMatch(await page.locator('#todayPanel').innerText(), /Type an amount and a word|Today's focus/i);
  });
});

test('tapping the biggest rise opens those entries', async () => {
  await withApp({}, async (page) => {
    await page.locator('#sofarRise').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#sofarRise').tap();
    await pause(page, 700);
    assert.equal(await page.locator('#tabMonth').getAttribute('aria-current'), 'page');
    assert.ok(await inView(page, '#ledgerTitle'), 'entries heading in view');
    assert.match(await text(page, '#filterChip'), /Only Leisure/);
  });
});

test('touching the line shows that day in both months, until the next tap elsewhere', async () => {
  await withApp({}, async (page) => {
    await settled(page);
    await page.locator('#sofarCard').scrollIntoViewIfNeeded();
    await pause(page);
    const before = await text(page, '#sofarGap');
    const b = await page.locator('#sofarChart svg').boundingBox();
    await page.touchscreen.tap(b.x + b.width * 0.3, b.y + b.height / 2);
    assert.match(await text(page, '#sofarLabel'), /^By day \d+$/);
    assert.notEqual(await text(page, '#sofarGap'), before);
    await page.locator('#sofarTitle').tap();
    assert.equal(await text(page, '#sofarGap'), before);
    assert.equal(await text(page, '#sofarLabel'), 'Everyday');
  });
});

test('the line draws itself once per opening, and the figures land on the right number', async () => {
  await withApp({}, async (page) => {
    await page.locator('#sofarCard').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('#sofarCard.is-playing'), null, { timeout: 3000 });
    await settled(page);
    assert.equal(await text(page, '#sofarGap'), 'S$997 more');
    // Going to the other tab and back doesn't play it again.
    await page.locator('#tabMonth').tap();
    await page.locator('#tabToday').tap();
    await pause(page, 300);
    assert.equal(await page.locator('#sofarCard').evaluate((el) => /is-(cued|playing)/.test(el.className)), false);
  });
});

test('reduced motion shows the finished chart straight away', async () => {
  await withApp({ reduced: true }, async (page) => {
    assert.equal(await page.locator('#sofarCard').evaluate((el) => /is-(cued|playing)/.test(el.className)), false);
    assert.equal(await text(page, '#sofarGap'), 'S$997 more');
  });
});

test('This month so far copes with a first month, a quiet month and an empty ledger', async () => {
  const only = (list) => ({ ...plainSeed(), 'pocket-ledger:expenses': JSON.stringify(list), 'pocket-ledger:bills': '[]' });
  const e = (id, date, note, cat, cents) => ({ id, created: 1, date, note, cat, cents });
  await withApp({ seed: only([e('a', iso(2026, 12, 3), 'Lunch', 'food', 1200), e('b', iso(2026, 12, 4), 'Grab', 'transport', 900)]) }, async (page) => {
    await settled(page);
    assert.match(await text(page, '#sofarMeta'), /1-22 Dec/);
    assert.equal(await text(page, '#sofarGap'), 'S$21 spent');
    assert.match(await text(page, '#sofarSub'), /nothing on 1-22 Nov/);
    assert.equal(await page.locator('#sofarChart path.sf-prev').count(), 0);
    assert.match(await text(page, '#sofarRise'), /Most so far S\$12 Food/);
  });
  // Nothing is up, so it shows what has come down the most.
  await withApp({ seed: only([e('a', iso(2026, 11, 3), 'Shoes', 'shopping', 12000), e('b', iso(2026, 11, 4), 'Lunch', 'food', 1000), e('c', iso(2026, 12, 4), 'Lunch', 'food', 1000)]) }, async (page) => {
    await settled(page);
    assert.equal(await text(page, '#sofarGap'), 'S$120 less');
    assert.match(await text(page, '#sofarRise'), /Biggest fall -S\$120 Shopping/);
  });
  await withApp({ seed: emptySeed() }, async (page) => {
    assert.ok(await page.locator('#sofarCard').isHidden(), 'no empty chart');
  });
});

test('a bill logged for later in the month is still to come, not spent', async () => {
  const seed = plainSeed();
  const list = JSON.parse(seed['pocket-ledger:expenses']);
  list.push({ id: 'later', created: 999, date: iso(2026, 12, 28), note: 'School fees', cat: 'bills', cents: 50000 });
  seed['pocket-ledger:expenses'] = JSON.stringify(list);
  await withApp({ seed }, async (page) => {
    await pause(page, 900);
    await ringsStill(page);
    assert.equal(await text(page, '#ringBills .gauge-value'), 'S$ 3,641');
    assert.match(await page.locator('#ringBills').getAttribute('aria-label'), /S\$638 in bills still to come/);
    await page.locator('#ringBills').tap();
    assert.match(await text(page, '#ringDetail'), /S\$1,687\.00 in bills.*S\$638\.40 in bills still to come/);
  });
});

test('a rise of a few cents is not the biggest rise', async () => {
  const e = (id, date, note, cat, cents) => ({ id, created: 1, date, note, cat, cents });
  const list = [e('a', iso(2026, 11, 3), 'Bus', 'transport', 200), e('b', iso(2026, 12, 3), 'Bus', 'transport', 220), e('c', iso(2026, 11, 4), 'Shoes', 'shopping', 30000)];
  await withApp({ seed: { ...plainSeed(), 'pocket-ledger:expenses': JSON.stringify(list) } }, async (page) => {
    await settled(page);
    assert.match(await text(page, '#sofarRise'), /Biggest fall -S\$300 Shopping/);
  });
  await withApp({ seed: { ...plainSeed(), 'pocket-ledger:expenses': JSON.stringify(list.slice(0, 2)) } }, async (page) => {
    await settled(page);
    assert.match(await text(page, '#sofarRise'), /Biggest rise None/);
    assert.ok(await page.locator('#sofarRise').isDisabled(), 'nothing to open');
  });
});

test('coming back to the app after touching a day starts from today again', async () => {
  await withApp({}, async (page) => {
    await settled(page);
    await page.locator('#sofarCard').scrollIntoViewIfNeeded();
    await pause(page);
    const b = await page.locator('#sofarChart svg').boundingBox();
    await page.touchscreen.tap(b.x + b.width * 0.3, b.y + b.height / 2);
    assert.match(await text(page, '#sofarLabel'), /^By day \d+$/);
    // Away for ten minutes, then back.
    const visible = (v) => page.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !v });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await visible(false);
    await page.clock.setFixedTime(new Date(DEC22.getTime() + 10 * 60000));
    await visible(true);
    await page.waitForFunction(() => document.querySelector('#sofarCard.is-playing'), null, { timeout: 2000 });
    await page.waitForFunction(() => document.querySelector('#gauges.is-playing'), null, { timeout: 2000 }); // and the rings with it
    await ringsStill(page);
    assert.equal(await text(page, '#ringBills .gauge-value'), 'S$ 3,641');
    await settled(page);
    assert.equal(await text(page, '#sofarLabel'), 'Everyday');
    assert.equal(await text(page, '#sofarGap'), 'S$997 more');
    assert.equal(await text(page, '#sofarSub'), '1,954 vs 957');
    assert.equal(await page.locator('#sofarChart .ch-cross').getAttribute('visibility'), 'hidden');
  });
});

test('nothing in the app still points at the removed cards', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /Today's focus/i);
});

for (const width of [320, 375, 390]) {
  test(`This month so far keeps the chart left and the rise right (${width}px)`, async () => {
    await withApp({ width, height: width === 320 ? 568 : 844 }, async (page) => {
      await page.locator('#sofarCard').scrollIntoViewIfNeeded();
      await settled(page);
      const chart = await page.locator('#sofarChart').boundingBox();
      const rise = await page.locator('#sofarRise').boundingBox();
      assert.ok(chart.x + chart.width <= rise.x, 'side by side');
      assert.ok(chart.width >= 120, `chart is ${chart.width}px wide`);
      assert.ok(rise.width >= 84 && rise.height >= 44, `rise is ${rise.width} x ${rise.height}`);
      const spill = await page.evaluate(() => [...document.querySelectorAll('#sofarCard *, .gauge *')].filter((el) => {
        const box = el.closest('.gauge, .sofar-rise, .sofar-path');
        if (!box || !el.getClientRects().length || el.closest('svg')) return false;
        const r = el.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return r.right > b.right + 1.5 || r.left < b.left - 1.5;
      }).map((el) => el.id || el.className));
      assert.deepEqual(spill, [], 'nothing spills out of its column');
    });
  });
}

test('the calendar follows the category switch, in step with By category', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    const day1 = () => page.locator('#calendar [data-day="1"]').getAttribute('aria-label');
    assert.match(await day1(), /S\$68\.00 everyday/);
    // Switched on the calendar: the categories follow.
    await page.locator('#calCard [data-scope="all"]').tap();
    assert.match(await day1(), /S\$1,668\.00 with bills/);
    assert.equal(await page.locator('#calendar [data-day="1"]').getAttribute('data-lv'), '4');
    assert.equal(await page.locator('#scopeAll').getAttribute('aria-pressed'), 'true');
    assert.match(await text(page, '#donutWrap'), /With bills/);
    // Rent doesn't wash out the rest of the month.
    const steps = await page.locator('#calendar .cal-day').evaluateAll((els) => new Set(els.map((el) => el.dataset.lv)).size);
    assert.equal(steps, 5, 'every step in use');
    // Switched on By category: the calendar follows.
    await page.locator('#scopeFlex').tap();
    assert.equal(await page.locator('#calCard [data-scope="everyday"]').getAttribute('aria-pressed'), 'true');
    assert.match(await day1(), /S\$68\.00 everyday/);
  });
});

test('picking a category shows only that category on the calendar', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('.cat-row[data-cat="leisure"]').tap();
    await page.locator('#calCard').scrollIntoViewIfNeeded();
    await pause(page);
    assert.match(await text(page, '#calFilter'), /Only Leisure/);
    assert.ok(await page.locator('#calCard .scope').isHidden(), 'the chip takes the switch\'s place');
    assert.match(await page.locator('#calendar [data-day="6"]').getAttribute('aria-label'), /S\$640\.00 on Leisure/);
    assert.match(await page.locator('#calendar [data-day="8"]').getAttribute('aria-label'), /nothing on Leisure/);
    assert.equal(await page.locator('#calendar [data-day="8"]').getAttribute('data-lv'), '0');
    // The day's entries stay on that category too.
    await page.locator('#calendar [data-day="6"]').tap();
    assert.match(await text(page, '#calDetailText'), /S\$640\.00 on Leisure 1 entry/);
    await page.locator('#calSee').tap();
    await pause(page, 700);
    assert.ok(await page.locator('#filterChip').isVisible());
    assert.ok(await inView(page, '.day[data-date="2026-12-06"] .day-head'));
    // Clearing it on the calendar brings everything back.
    await page.locator('#calFilter').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#calFilter').tap();
    assert.ok(await page.locator('#calCard .scope').isVisible());
    assert.ok(await page.locator('#filterChip').isHidden());
  });
});

test('big one-offs sit right before Entries, and open the entry', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    const rows = await page.locator('#oneOffs .entry-desc').allTextContents();
    assert.deepEqual(rows, ['Flight to Tokyo', 'Christmas gifts', 'Winter jacket']);
    assert.equal(await page.locator('#oneOffCard').evaluate((el) => el.nextElementSibling.id), 'ledgerCard');
    assert.equal(await text(page, '#oneOffMeta'), 'S$1,054');
    assert.match(await text(page, '#oneOffNote'), /54% of everyday spending/);
    await page.locator('#oneOffs .entry').first().scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#oneOffs .entry').first().tap();
    await pause(page);
    assert.equal(await page.locator('#eNote').inputValue(), 'Flight to Tokyo');
    await page.keyboard.press('Escape');
    await pause(page);
    // November had none, so there is no card.
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator('#prevMonth').tap();
    assert.ok(await page.locator('#oneOffCard').isHidden());
  });
});

test('the home-screen app is called PL and has its own icon set', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.match(html, /name="apple-mobile-web-app-title" content="PL"/);
  assert.equal(manifest.short_name, 'PL');
  assert.equal(manifest.name, 'Pocket Ledger');
  const size = (file) => {
    const b = fs.readFileSync(path.join(ROOT, 'icons', file));
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 };
  };
  // iOS paints see-through parts of an icon black, so none has any.
  assert.deepEqual(size('apple-touch-icon.png'), { w: 180, h: 180, alpha: false });
  assert.deepEqual(size('icon-192.png'), { w: 192, h: 192, alpha: false });
  assert.deepEqual(size('icon-512.png'), { w: 512, h: 512, alpha: false });
  assert.deepEqual(size('icon-maskable-512.png'), { w: 512, h: 512, alpha: false });
  assert.match(fs.readFileSync(path.join(ROOT, 'icons', 'icon.svg'), 'utf8'), /<title>PL<\/title>/);
});

test('the rings lead with what was spent: today, the month without bills, the month with them', async () => {
  const rings = (page) => page.locator('.gauge-center').evaluateAll((l) => l.map((el) => [...el.children].map((c) => c.textContent.replace(/\s+/g, ' ')).join(' / ')));
  const arc = (page, id) => page.locator(`${id} .gauge-bar`).evaluate((el) => { const c = getComputedStyle(el); return { long: 100 - parseFloat(c.strokeDashoffset), shows: c.opacity, cls: el.getAttribute('class') }; });
  await withApp({ seed: budgetSeed() }, async (page) => {
    await ringsStill(page);
    await pause(page, 700);
    assert.deepEqual(await page.locator('.gauge-label').allTextContents(), ['Today', 'Without bills', 'With bills']);
    assert.equal(await text(page, '.gauges-span'), 'This month', 'the two on the right say which days they count');
    assert.deepEqual(await rings(page), ['S$0 / S$30 left', 'S$2,201 / S$299 left', 'S$2,201 / spent']);
    assert.equal(await page.locator('#ringToday').getAttribute('aria-label'), 'Today: S$0 spent, S$30 left of a S$30 allowance. On track.');
    assert.equal(await page.locator('#ringMonth').getAttribute('aria-label'), 'Without bills: S$2,201 spent this month, S$299 left of a S$2,500 everyday budget. Pay attention.');
    // They fill as money is spent. With nothing spent, a dot stands where the arc is going to begin.
    const [today, month] = [await arc(page, '#ringToday'), await arc(page, '#ringMonth')];
    assert.ok(today.long < 0.1 && today.shows === '1', JSON.stringify(today));
    assert.ok(Math.abs(month.long - 88.04) < 0.1, `${month.long}% of the ring for 88% of the budget`);
    // An even pace: 22 of 31 days are 255 degrees. The arc has passed it, and the ring says to pay attention.
    assert.equal(await page.locator('#ringTick').getAttribute('transform'), 'rotate(255.5 60 60)');
    await page.locator('#ringMonth').tap();
    assert.match(await text(page, '#ringDetail'), /S\$2,201 of your S\$2,500 everyday budget is used \(88%\), with 71% of the month gone/);
  });
  const today = [[10, 'S$0 / S$30 left', '<1% of it'], [1400, 'S$14 / S$16 left', '47% of it'], [2980, 'S$30 / S$0 left', '99% of it'], [3500, 'S$35 / S$5 over', '117% of it'], [40000, 'S$400 / S$370 over', 'S$400.00 today. ']];
  await Promise.all(today.map(([spent, want, used]) => withApp({ seed: budgetSeed(spent) }, async (page) => {
    await ringsStill(page);
    await pause(page, 700);
    assert.equal((await rings(page))[0], want, `${spent} cents spent today`);
    const { long, cls } = await arc(page, '#ringToday');
    assert.ok(Math.abs(long - Math.min(100, spent / 29.9)) < 0.1, `${spent} cents: ${long}% of the ring`);
    assert.equal(/lv-alert/.test(cls), spent > 2990);
    await page.locator('#ringToday').tap();
    assert.ok((await text(page, '#ringDetail')).includes(used), `${spent} cents are ${used}`);
  })));
  await withApp({}, async (page) => {
    await ringsStill(page);
    assert.deepEqual(await rings(page), ['S$68 / spent', 'S$1,954 / spent', 'S$3,641 / S$138 due'], 'no budget, nothing to be left of');
    assert.equal((await arc(page, '#ringMonth')).shows, '0', 'and nothing to fill up to');
  });
});

test('paying a bill moves it from what is due to what was spent', async () => {
  await withApp({ seed: plainSeed({ settings: { budget: 250000 } }) }, async (page) => {
    await ringsStill(page);
    const before = await text(page, '#ringMonth .gauge-center');
    await page.locator('.bill-pay').first().scrollIntoViewIfNeeded();
    await page.locator('.bill-pay').first().tap();
    // The label has it at once, and the figure runs on to it.
    assert.match(await page.locator('#ringBills').getAttribute('aria-label'), /With bills: S\$3,779 this month.*S\$1,825 in bills \(48%\)\.$/);
    await page.waitForFunction(() => document.querySelector('#ringBills .gauge-value').textContent === 'S$3,779');
    assert.equal(await text(page, '#ringBills .gauge-unit'), 'spent');
    assert.match(await text(page, '#ringBills .gauge-status'), /1,825 bills/);
    assert.equal(await text(page, '#ringMonth .gauge-center'), before, 'the month without bills stays as it was');
  });
});

test('the figures in the rings stay clear of the rings on every width', async () => {
  const heavy = (budget, spent, today) => ({ ...budgetSeed(), 'pocket-ledger:expenses': JSON.stringify([['a', '2026-12-05', spent], ['b', '2026-12-22', today]].map(([id, date, cents]) => ({ id, created: 1, date, note: 'Sofa', cat: 'shopping', cents }))), 'pocket-ledger:settings': JSON.stringify({ budget, income: null, limits: {} }) });
  // The longest there are: 9,900 over, 9,990 left, and a day of more than a thousand.
  const seeds = [budgetSeed(7800), overSeed(), plainSeed(), plainSeed({ settings: { budget: 1050000 } }), heavy(250000, 1080000, 160000), heavy(2000000, 880000, 121000)];
  for (const width of [320, 375, 390, 402]) await Promise.all(seeds.map(async (seed) => {
    await withApp({ seed, width }, async (page) => {
      await ringsStill(page);
      const room = await page.locator('.gauge').evaluateAll((list) => list.map((g) => {
        const v = g.querySelector('.gauge-viz').getBoundingClientRect();
        const inner = (v.width / 120) * 48; // the inside edge of the ring
        const range = document.createRange();
        return Math.min(...['.gauge-value', '.gauge-unit'].map((c) => {
          range.selectNodeContents(g.querySelector(c));
          const r = range.getBoundingClientRect();
          const mid = r.top + r.height / 2 - (v.top + v.height / 2);
          return inner - Math.hypot(r.width / 2, mid);
        }));
      }));
      const says = await page.locator('.gauge-center').allTextContents();
      for (const px of room) assert.ok(px >= 2, `${width}px: ${room.map((x) => x.toFixed(1))} for ${says}`);
    });
  }));
});

test('the rings sweep round once per opening, not with reduced motion', async () => {
  await withApp({
    seed: budgetSeed(),
    // Every step the month ring takes, from the first moment on: spent, and left.
    setup: (p) => p.addInitScript(() => {
      window.watchRing = (id) => {
        const el = document.querySelector(`${id} .gauge-center`);
        const amounts = () => [...el.children].map((c) => Number(c.textContent.replace(/[^0-9]/g, '')));
        window.watching?.disconnect();
        window.steps = [];
        window.watching = new MutationObserver(() => window.steps.push(amounts()));
        window.watching.observe(el, { childList: true, subtree: true, characterData: true });
      };
      document.addEventListener('DOMContentLoaded', () => window.watchRing('#ringMonth'));
    }),
  }, async (page) => {
    await ringsStill(page);
    const steps = await page.evaluate(() => window.steps);
    const sweep = steps.slice(steps.findLastIndex(([spent]) => spent === 0));
    assert.ok(sweep[0][0] === 0 && sweep.length > 5, `counts up from 0: ${sweep.join(' ')}`);
    assert.deepEqual(sweep.map(([spent]) => spent), sweep.map(([spent]) => spent).sort((a, b) => a - b), 'and never back');
    // What goes into the ring comes off what is left, at every step.
    for (const [spent, left] of sweep) assert.ok(Math.abs(spent + left - 2500) <= 1, `${spent} spent and ${left} left`);
    assert.deepEqual(sweep.at(-1), [2201, 299]);
    const offset = () => page.locator('#ringMonth .gauge-bar').evaluate((el) => parseFloat(el.style.strokeDashoffset));
    assert.ok(Math.abs((await offset()) - 11.96) < 0.1, 'the arc ends where it belongs');
    // Another tab and back isn't an opening.
    await page.locator('#tabMonth').tap();
    await page.locator('#tabToday').tap();
    assert.equal(await page.locator('#gauges.is-cued, #gauges.is-playing').count(), 0);
    // Logging while nothing plays: the ring says the new amounts at once, and its figures run on to them from the old.
    await page.evaluate(() => window.watchRing('#ringToday'));
    const log = async (entry) => {
      await page.fill('#quickInput', entry);
      await page.press('#quickInput', 'Enter');
    };
    const shows = (value) => page.waitForFunction((v) => document.querySelector('#ringToday .gauge-center').textContent === v, value, { timeout: 2000 });
    await log('lunch 14');
    assert.match(await page.locator('#ringToday').getAttribute('aria-label'), /S\$14 spent, S\$16 left of a S\$30 allowance/);
    await shows('S$14S$16 left');
    const up = await page.evaluate(() => window.steps);
    assert.deepEqual(up.map(([spent]) => spent), up.map(([spent]) => spent).sort((a, b) => a - b), `straight up to it: ${up.join(' ')}`);
    assert.deepEqual(up.map(([, left]) => left), up.map(([, left]) => left).sort((a, b) => b - a), `and straight down with what is left: ${up.join(' ')}`);
    // Past the allowance, left turns into over at once: 16 left doesn't run down to 4 over.
    await page.evaluate(() => { window.steps = []; });
    await log('taxi 20');
    assert.match(await text(page, '#ringToday .gauge-unit'), /^S\$4 over$/);
    await shows('S$34S$4 over');
    const over = await page.evaluate(() => window.steps.filter(([spent]) => spent > 14));
    assert.ok(over.length > 1 && over.every(([, by]) => by === 4), `${over.join(' ')}`);
  });
  await withApp({ seed: budgetSeed(), reduced: true }, async (page) => {
    assert.equal(await page.locator('#gauges.is-cued, #gauges.is-playing').count(), 0);
    assert.equal(await text(page, '#ringMonth .gauge-value'), 'S$ 2,201');
  });
});
});
