// Calendar heatmap, month-end recap, repeating expenses offered as bills, and Face ID unlock.
// Phone-sized Chromium via Playwright. Run: node --test tests/*.test.mjs
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, openApp, inView, iso, ledger } from './helpers.mjs';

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
    await fn(page, ctx);
    assert.deepEqual(page.errors, [], 'no page errors');
  } finally {
    await ctx.close();
  }
}
const pause = (page, ms = 400) => page.waitForTimeout(ms);
// The saved ledger is one record; preferences and the like keep their own keys.
const stored = async (page, key) => (['expenses', 'bills', 'settings', 'currency'].includes(key) ? (await ledger(page))[key] : page.evaluate((k) => JSON.parse(localStorage.getItem(`pocket-ledger:${k}`)), key));

// Every test opens its own phone, so two can run next to each other.
describe('calendar, recap, repeating expenses and Face ID', { concurrency: 2 }, () => {
// ---- Calendar heatmap ----

test('Day by day: the month as a calendar, each day shaded by what was spent', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    assert.equal(await page.locator('#calendar .cal-day').count(), 31);
    assert.equal(await page.locator('#calendar button.cal-day').count(), 21, 'only the days so far can be tapped');
    // 1 December 2026 is a Tuesday, and the week starts on Monday.
    assert.equal(await page.locator('#calendar .cal-blank').count(), 1);
    const d16 = page.locator('#calendar [data-day="16"]');
    assert.match(await d16.getAttribute('aria-label'), /16 Dec.*S\$88\.15/);
    assert.notEqual(await d16.getAttribute('data-lv'), '0');
    assert.match(await page.locator('#calKey').innerText(), /S\$/);
    await d16.scrollIntoViewIfNeeded();
    await pause(page);
    await d16.tap();
    assert.equal(await d16.getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#calDetail').innerText(), /Wed 16 Dec[\s\S]*S\$88\.15/);
    await page.locator('#calSee').tap();
    await pause(page, 900);
    assert.ok(await inView(page, '#ledger .day[data-date="2026-12-16"]'), 'that day shows in the entries');
  });
});

test('the calendar follows the month you are looking at', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('#prevMonth').tap();
    assert.equal(await page.locator('#calendar .cal-day').count(), 30);
    assert.equal(await page.locator('#calendar button.cal-day').count(), 30, 'a past month: every day can be tapped');
  });
});

test('the calendar fits a 320px screen, with full-height days', async () => {
  await withApp({ width: 320, height: 568 }, async (page) => {
    await page.locator('#tabMonth').tap();
    const box = await page.locator('#calendar [data-day="1"]').boundingBox();
    assert.ok(box.height >= 44, `day is ${box.height}px tall`);
    assert.ok(box.width >= 32, `day is ${box.width}px wide`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `page is ${overflow}px too wide`);
  });
});

// ---- Month-end recap ----

test('a past month opens with its recap; the month in progress has none', async () => {
  await withApp({}, async (page) => {
    await page.locator('#tabMonth').tap();
    assert.ok(await page.locator('#recapCard').isHidden(), 'no recap while the month is running');
    await page.locator('#prevMonth').tap();
    const card = page.locator('#recapCard');
    assert.ok(await card.isVisible());
    assert.match(await page.locator('#recapTitle').innerText(), /November in review/);
    const text = await card.innerText();
    for (const part of [/Everyday/, /Bills/, /No-spend days/, /Busiest day/]) assert.match(text, part);
    assert.doesNotMatch(text, /Vs October/, 'nothing was logged in October, so there is nothing to compare');
  });
});

test('the recap compares with the month before when there is one', async () => {
  const entries = [
    { id: 'o1', created: 1, date: iso(2026, 10, 10), note: 'Dinner', cat: 'food', cents: 10000 },
    { id: 'n1', created: 2, date: iso(2026, 11, 10), note: 'Dinner', cat: 'food', cents: 15000 },
  ];
  await withApp({ seed: { ...spotifySeed(), 'pocket-ledger:expenses': JSON.stringify(entries) } }, async (page) => {
    await page.locator('#tabMonth').tap();
    await page.locator('#prevMonth').tap();
    assert.match(await page.locator('#recapList').innerText(), /Vs October[\s\S]*50\.0%/);
    assert.match(await page.locator('#recapLead').innerText(), /50\.0% more than October/);
  });
});

test('tapping a month in Last 6 months stops with its name clear of the top edge, where the iPhone clock sits', async () => {
  await withApp({ reduced: true }, async (page) => {
    await page.locator('#tabMonth').tap();
    const nov = page.locator('.trend-col').nth(4);
    await nov.scrollIntoViewIfNeeded();
    await pause(page);
    await nov.tap();
    await pause(page, 300);
    const top = await page.locator('#monthLabel').evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(top >= 12 && top < 120, `month name is ${top}px from the top`);
  });
});

test('in the first week of a month, Today offers last month\'s recap until it is dismissed', async () => {
  await withApp({ now: new Date('2027-01-03T10:00:00+08:00') }, async (page) => {
    const card = page.locator('#recapToday');
    assert.ok(await card.isVisible());
    assert.match(await card.innerText(), /December 2026 in review/i, "names the year when it was last year");
    await page.locator('#recapTodaySee').tap();
    await pause(page, 900);
    assert.equal(await page.locator('body').getAttribute('data-tab'), 'month');
    assert.match(await page.locator('#monthLabel').innerText(), /December 2026/);
    assert.ok(await inView(page, '#recapCard'), 'the recap is on screen');
    await page.locator('#tabToday').tap();
    await page.locator('#recapTodayClose').tap();
    assert.ok(await card.isHidden());
    await page.reload();
    await pause(page, 300);
    assert.ok(await page.locator('#recapToday').isHidden(), 'stays dismissed');
  });
  await withApp({}, async (page) => {
    assert.ok(await page.locator('#recapToday').isHidden(), 'not past the first week');
  });
});

// ---- Repeating expenses offered as bills ----

function spotifySeed() {
  const entries = [
    { id: 's1', created: 1, date: iso(2026, 10, 5), note: 'Spotify', cat: 'leisure', cents: 1098 },
    { id: 's2', created: 2, date: iso(2026, 11, 6), note: 'Spotify', cat: 'leisure', cents: 1098 },
    { id: 's3', created: 3, date: iso(2026, 12, 5), note: 'Spotify', cat: 'leisure', cents: 1098 },
    { id: 'k1', created: 4, date: iso(2026, 12, 20), note: 'Kopi', cat: 'food', cents: 180 },
  ];
  return {
    'pocket-ledger:expenses': JSON.stringify(entries),
    'pocket-ledger:bills': '[]',
    'pocket-ledger:settings': JSON.stringify({ budget: 120000, income: 420000, limits: {} }),
  };
}

test('a monthly expense that is not a bill is offered as one, and Undo takes it back', async () => {
  await withApp({ seed: spotifySeed() }, async (page) => {
    const box = page.locator('#billSuggest');
    assert.ok(await box.isVisible());
    assert.match(await box.innerText(), /Spotify/);
    await box.scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#billSuggestYes').tap();
    await pause(page, 450);
    assert.equal(await page.locator('#bName').inputValue(), 'Spotify');
    assert.equal(await page.locator('#bAmount').inputValue(), '10.98');
    assert.equal(await page.locator('#bDay').inputValue(), '5');
    assert.match(await page.locator('#bSuggestHint').innerText(), /3 entries/);
    await page.locator('#billForm button[type="submit"]').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden, null, { timeout: 2000 });
    assert.ok(await box.isHidden(), 'no offer once it is a bill');
    const bills = await stored(page, 'bills');
    assert.deepEqual(bills.map((b) => [b.name, b.cents, b.day]), [['Spotify', 1098, 5]]);
    const moved = (await stored(page, 'expenses')).filter((e) => e.note === 'Spotify');
    assert.deepEqual(moved.map((e) => [e.cat, e.billId]), moved.map(() => ['bills', bills[0].id]));
    assert.match(await page.locator('#toastMsg').innerText(), /3 entries/);
    await page.locator('#toastAction').tap();
    await pause(page, 200);
    assert.deepEqual(await stored(page, 'bills'), []);
    const back = (await stored(page, 'expenses')).filter((e) => e.note === 'Spotify');
    assert.deepEqual(back.map((e) => [e.cat, e.billId || null]), back.map(() => ['leisure', null]));
    assert.ok(await box.isVisible(), 'offered again after Undo');
  });
});

test('Undo still puts the entries back when another tab saved in between', async () => {
  await withApp({ seed: spotifySeed() }, async (page) => {
    await page.locator('#billSuggest').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#billSuggestYes').tap();
    await pause(page, 450);
    await page.locator('#billForm button[type="submit"]').tap();
    await page.waitForFunction(() => document.getElementById('sheet').hidden, null, { timeout: 2000 });
    await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'pocket-ledger:ledger' })));
    await page.locator('#toastAction').tap();
    await pause(page, 200);
    const back = (await stored(page, 'expenses')).filter((e) => e.note === 'Spotify');
    assert.deepEqual(back.map((e) => [e.cat, e.billId || null]), back.map(() => ['leisure', null]));
  });
});

test('something already logged under Bills is not told it will move there', async () => {
  const seed = spotifySeed();
  seed['pocket-ledger:expenses'] = seed['pocket-ledger:expenses'].replaceAll('"leisure"', '"bills"');
  await withApp({ seed }, async (page) => {
    await page.locator('#billSuggest').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#billSuggestYes').tap();
    await pause(page, 450);
    const hint = await page.locator('#bSuggestHint').innerText();
    assert.match(hint, /3 entries/);
    assert.doesNotMatch(hint, /move|everyday/);
    await page.locator('#billForm button[type="submit"]').tap();
    await pause(page, 500);
    assert.doesNotMatch(await page.locator('#toastMsg').innerText(), /moved/);
  });
});

test('deleting all data also forgets the names you said are not bills, and Undo brings them back', async () => {
  const seed = { ...spotifySeed(), 'pocket-ledger:prefs': JSON.stringify({ catScope: 'all', recapSeen: '2026-11', notBills: ['spotify'] }) };
  await withApp({ seed }, async (page) => {
    await page.locator('#settingsBtn').tap();
    await pause(page, 450);
    await page.locator('#sClear').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#sClear').tap();
    await pause(page, 1200);
    await page.locator('#sClear').tap();
    await pause(page, 500);
    const gone = await stored(page, 'prefs');
    assert.deepEqual([gone.notBills, gone.recapSeen], [[], '']);
    await page.locator('#toastAction').tap();
    await pause(page, 200);
    const back = await stored(page, 'prefs');
    assert.deepEqual([back.notBills, back.recapSeen, back.catScope], [['spotify'], '2026-11', 'all']);
    assert.ok(await page.locator('#billSuggest').isHidden());
  });
});

test('"Not a bill" puts the offer away for good', async () => {
  await withApp({ seed: spotifySeed() }, async (page) => {
    await page.locator('#billSuggest').scrollIntoViewIfNeeded();
    await pause(page);
    await page.locator('#billSuggestNo').tap();
    assert.ok(await page.locator('#billSuggest').isHidden());
    await page.reload();
    await pause(page, 300);
    assert.ok(await page.locator('#billSuggest').isHidden(), 'still put away after a reload');
  });
});

test('the example data never offers a bill', async () => {
  await withApp({}, async (page) => {
    assert.ok(await page.locator('#billSuggest').isHidden());
  });
});

// ---- Face ID (a passkey on this phone) ----

async function setPin(page) {
  await page.locator('#settingsBtn').tap();
  await pause(page, 450);
  await page.locator('#sLockSet').scrollIntoViewIfNeeded();
  await page.locator('#sLockSet').tap();
  for (const round of [0, 1]) {
    for (const d of '1234') {
      await page.locator(`#lockPad [data-digit="${d}"]`).tap();
      await pause(page, 120);
    }
    if (!round) await page.waitForFunction(() => /again/.test(document.getElementById('lockTitle').textContent), null, { timeout: 3000 });
    await pause(page, 300);
  }
  await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 4000 });
}
// An iPhone with Face ID: the page sees an iPhone, and Chromium's virtual authenticator stands in for Face ID.
// page.faceId(false) makes it turn the face away.
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const platformAuthenticator = async (page, ctx) => {
  await page.addInitScript((ua) => Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua }), IPHONE_UA);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  page.faceId = (ok) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: ok });
};

test('Face ID unlocks the app; the PIN stays as the way back in', async () => {
  await withApp({ host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await setPin(page);
    const turnOn = page.locator('#sLockBio');
    assert.ok(await turnOn.isVisible(), 'offered once a PIN is set');
    assert.equal(await turnOn.innerText(), 'Use Face ID too', 'an iPhone calls it Face ID');
    await turnOn.tap();
    await page.waitForFunction(() => {
      const rec = JSON.parse(localStorage.getItem('pocket-ledger:lock'));
      return rec && rec.bio && rec.bio.id;
    }, null, { timeout: 4000 });
    assert.ok(await page.locator('#sLockBioOff').isVisible(), 'and can be turned off again');
    await page.reload();
    // Opening the app asks for Face ID straight away; the virtual authenticator says yes.
    await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 5000 });
    // If that first try doesn't go through, the button on the lock screen asks again.
    await page.faceId(false);
    await page.reload();
    await pause(page, 1000);
    assert.ok(await page.locator('#lock').isVisible());
    assert.equal(await page.locator('#gauges.is-cued').count(), 1, 'the rings wait behind the lock');
    await page.faceId(true);
    await page.locator('#lockBio').tap();
    await page.waitForFunction(() => document.querySelector('#gauges.is-playing'), null, { timeout: 5000 });
    await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 5000 });
    // Turning it off leaves the PIN alone.
    await page.locator('#settingsBtn').tap();
    await pause(page, 450);
    await page.locator('#sLockBioOff').scrollIntoViewIfNeeded();
    await page.locator('#sLockBioOff').tap();
    const rec = await stored(page, 'lock');
    assert.ok(rec.hash && !rec.bio, 'PIN kept, Face ID gone');
    assert.ok(await page.locator('#sLockBio').isVisible(), 'and it can be turned back on');
  });
});

test('the lock screen has a Face ID button, and a failed Face ID leaves the PIN pad', async () => {
  await withApp({ host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await setPin(page);
    await page.locator('#sLockBio').tap();
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('pocket-ledger:lock')) || {}).bio, null, { timeout: 4000 });
    // Face ID now fails (a face it doesn't know); open the app again.
    await page.faceId(false);
    await page.reload();
    await pause(page, 1200);
    assert.ok(await page.locator('#lock').isVisible(), 'still locked');
    assert.ok(await page.locator('#lockBio').isVisible(), 'a Face ID button to try again');
    assert.equal(await page.locator('#lockBio').getAttribute('aria-label'), 'Unlock with Face ID', 'named for VoiceOver');
    assert.doesNotMatch(await page.locator('#lock').innerText(), /use face id/i, 'the picture alone, no words');
    assert.ok(await page.locator('.lock-mark').isHidden(), 'it takes the place of the PL mark');
    assert.equal((await page.locator('#lockMsg').innerText()).trim(), '', 'the automatic try fails quietly');
    await page.locator('#lockBio').tap();
    await page.waitForFunction(() => /didn't unlock/.test(document.getElementById('lockMsg').textContent), null, { timeout: 4000 });
    for (const d of '1234') {
      await page.locator(`#lockPad [data-digit="${d}"]`).tap();
      await pause(page, 120);
    }
    await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 4000 });
  });
});

test('the ring on the lock screen counts the digits, and messages never move the keypad', async () => {
  await withApp({ host: 'localhost' }, async (page) => {
    await setPin(page);
    await page.reload();
    await pause(page, 700);
    assert.ok(await page.locator('.lock-mark').isVisible(), 'the PL mark, with no Face ID set up');
    const lit = () => page.locator('.lock-seg.is-on').count();
    const key = () => page.locator('#lockPad [data-digit="5"]').boundingBox().then((b) => Math.round(b.y));
    const at = await key();
    assert.equal(await lit(), 0);
    for (const d of '99') await page.locator(`#lockPad [data-digit="${d}"]`).tap();
    assert.equal(await lit(), 2);
    assert.equal(await page.locator('#lockDots').getAttribute('aria-label'), '2 of 4 digits entered');
    await page.locator('#lockDel').tap();
    assert.equal(await lit(), 1);
    for (const d of '999') await page.locator(`#lockPad [data-digit="${d}"]`).tap();
    await page.waitForFunction(() => /Wrong PIN/.test(document.getElementById('lockMsg').textContent), null, { timeout: 4000 });
    await pause(page, 900);
    assert.equal(await lit(), 0, 'and starts over after a wrong one');
    assert.equal(await key(), at, 'the keypad stays put');
  });
});

test('without Face ID on the device, it is not offered', async () => {
  await withApp({ host: 'localhost' }, async (page) => {
    await setPin(page);
    assert.ok(await page.locator('#sLockBio').isHidden());
  });
});

// Leaving the app and coming back, as the page sees it.
const setHidden = (page, hidden) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
async function faceIdOn(page) {
  await setPin(page);
  await page.locator('#sLockBio').tap();
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('pocket-ledger:lock')) || {}).bio, null, { timeout: 4000 });
  await pause(page, 200);
}
const locked = (page) => page.locator('#lock').isVisible();

test('the app still locks the first time you leave after turning Face ID on', async () => {
  await withApp({ host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await faceIdOn(page);
    await setHidden(page, true);
    assert.ok(await locked(page), 'covered before the app switcher takes its picture');
    await setHidden(page, false);
    await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 4000 });
  });
});

test('a Face ID prompt that hides the page neither locks the app again nor asks twice', async () => {
  await withApp({ host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await faceIdOn(page);
    // The prompt hides the page, answers, and the page only hears it is visible again a little later.
    await page.evaluate(() => {
      const real = navigator.credentials.get.bind(navigator.credentials);
      const say = (h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      window.asked = 0;
      window.refuse = false;
      navigator.credentials.get = async (o) => {
        window.asked += 1;
        say(true);
        try {
          if (window.refuse) throw new DOMException('cancelled', 'NotAllowedError');
          return await real(o);
        } finally {
          setTimeout(() => say(false), 400);
        }
      };
    });
    await setHidden(page, true);
    await setHidden(page, false);
    await pause(page, 2000);
    assert.equal(await page.evaluate(() => window.asked), 1, 'asked once');
    assert.equal(await locked(page), false, 'and stays open');
    // Cancelled: back to the PIN pad, without asking again.
    await page.evaluate(() => { window.asked = 0; window.refuse = true; });
    await setHidden(page, true);
    await setHidden(page, false);
    await pause(page, 2000);
    assert.equal(await page.evaluate(() => window.asked), 1, 'a cancelled prompt does not come back by itself');
    assert.ok(await locked(page));
  });
});

test('using the PIN while Face ID is still asking does not leave the app unlocked next time', async () => {
  await withApp({ host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await faceIdOn(page);
    await page.evaluate(() => {
      navigator.credentials.get = (o) => new Promise((_, no) => o.signal && o.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
    });
    await setHidden(page, true);
    await setHidden(page, false);
    await pause(page, 500);
    for (const d of '1234') {
      await page.locator(`#lockPad [data-digit="${d}"]`).tap();
      await pause(page, 120);
    }
    await page.waitForFunction(() => document.getElementById('lock').hidden, null, { timeout: 4000 });
    await setHidden(page, true);
    assert.ok(await locked(page), 'locks when you leave');
  });
});

test('a Face ID iPhone with Display Zoom is still called Face ID', async () => {
  await withApp({ width: 320, height: 693, host: 'localhost', setup: platformAuthenticator }, async (page) => {
    await setPin(page);
    assert.equal(await page.locator('#sLockBio').innerText(), 'Use Face ID too');
  });
});
});
