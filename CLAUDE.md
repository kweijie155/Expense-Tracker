# Pocket Ledger: project notes

Read this first. It records how the app is built, how to test it, and the design decisions to keep.

## What this is

- An offline expense tracker (a PWA) in plain HTML, CSS and native ES modules. No framework, no runtime dependencies. The owner uses it as a home-screen app on an iPhone.
- Files:
  - `index.html` holds the page's markup. `js/app.js` starts the app.
  - `js/domain/`: the rules (amounts, dates, bills, statistics, imports, backups). No page, no storage, no network.
    - The log field: `quick-entry.js` reads the line, `sums.js` works out sums in it, `refunds.js` finds the purchase, `afford.js` answers "can I afford it?". `why.js` says why a category moved.
    - The same names in `js/ui/` put them on screen. `quick-add.js` is the log field itself, `waiting.js` the "Still want it?" card.
  - `js/storage/`: `store.js` keeps the ledger record, `ledger.js` ties it to what's on screen, `prefs.js` holds small choices.
  - `js/sync/`: `engine.js` decides what to send and when, `sheets-client.js` makes the request.
  - `js/security/`: PIN, passkey and the lock screen. `js/charts/` and `js/ui/`: what's on screen, one file per card or sheet.
  - `js/ui/motion.js` holds everything that moves by script (see Motion), `opening.js` what plays once per opening, `turn.js` going to another month.
  - `js/ui/icons.js` holds the line drawings and the tiles they stand on, `day-scale.js` the top of the page, `js/charts/morph.js` a chart on its way from one shape to the next.
  - `styles/`: `tokens.css` names colours, type sizes, spacing, corners and motion. `base.css` holds the shared parts, including the hidden scrollbars.
  - `sw.js` is the offline copy, `js/offline.js` the page's side of it. `scripts/stamp.mjs` writes the version and file list.
  - `manifest.webmanifest`.
  - `icons/`: the PL monogram. `icon.svg` is the drawing; the PNGs (180, 192, 512 and a maskable 512) are renders of it, so redo all of them if it changes.
  - `fonts/` holds Manrope, self-hosted.
  - `google-sheets-script.txt` is the Apps Script the owner pastes into their own Google Sheet for the optional sync.
- Hosted on GitHub Pages from `main`. There's no build step and nothing runs on a server.
- Data stays on the phone in localStorage, under keys that start with `pocket-ledger:`. The default currency is S$ (Singapore), and it can be changed.

## Working rules

- `main` is the live site. Work on a branch. Don't push to or merge into `main` without the owner's OK.
- **After any change to the app's files, run `npm run stamp`.** It writes every file's fingerprint into `sw.js` and the module list into `index.html`. Without it a phone can't fetch the new version, and `tests/modules.test.mjs` fails.
- For every change that ships, give it a new version: `npm run stamp -- pocket-ledger-what-changed-YYYY-MM-DD`. It sets `VERSION` in `sw.js` and the meta tag in `index.html`, which Settings shows.
- Category colours (`CAT_COLOR` in `js/domain/categories.js`) are repeated in `CATS` in `google-sheets-script.txt`. Change both together.
- Modules never import each other in a circle, and `js/domain/` and `js/storage/store.js` stay free of the page. `tests/modules.test.mjs` checks both.
- Changing `google-sheets-script.txt` means the owner has to paste it again and deploy a new version of the existing deployment. Publish the app first, then the script. If the messages between them change, raise `PROTOCOL` in both.

## Installing on an iPhone
- iOS keeps the icon and name an app had when it was added to the home screen. A new one only shows after adding it again.
- A second copy on the home screen starts empty, and removing a copy takes its data along. The safe order: back up, add the new one, restore the backup there, check it, and only then remove the old one. PIN and Face ID are set up again, and Google Sheets sync has to be linked to the new copy.

## Tests

- Run `npm test` (`node --test tests/*.test.mjs`). Plain `node --test tests/` doesn't find the files.
- `tests/logic.test.mjs`, `bills.test.mjs`, `import.test.mjs` and `storage.test.mjs` cover the rules, bills, bank files and saving, partly in the browser.
- `tests/sheets.test.mjs` runs the real Apps Script against a stand-in for Google (`fake-google.mjs`) and the sync engine against that. `sync-ui.test.mjs` does it on screen. **Neither says anything about Google itself:** only a real sheet does. `google-sheets-script-v1.txt` is the earlier script, kept to test that it still works with the app.
- `tests/logbox.test.mjs` covers sums, refunds and questions in the log field, `why.test.mjs` why a category moved: the rules first, then on screen.
- `tests/a11y.test.mjs` covers keyboard use, focus, form errors, and that everything scrolls with no scrollbar showing.
- `tests/offline.test.mjs` covers the service worker: offline opening, updates, and other apps on the same site. It is the only suite that lets the worker run (`workers: true`).
- `tests/modules.test.mjs` covers how the files fit together.
- `tests/motion.test.mjs` covers what moves: nothing waits for it, it can be interrupted, nothing is left behind (copies, held heights), the page never gets wider than the phone, and nothing moves with reduced motion. Extend its `walk` when a new thing moves.
  - Measuring something? Wait with `still(page)` from the helpers first. A chip that is popping in is smaller for a moment.
  - Reading a figure on the rings, the month's total or the donut? Wait until its card is neither `is-cued` nor `is-playing`. For the arcs of the rings, wait until nothing in `#gauges` is animating either (`ringsStill` in `today.test.mjs`).
- `tests/ui.test.mjs` runs phone-sized Chromium through Playwright:
  - touch emulation;
  - a fixed clock of Mon 21 Dec 2026, 10:00 Singapore time;
  - the built-in demo data.
- `tests/today.test.mjs` covers the rings, This month so far, the calendar's category switch, big one-offs, and the app's name and icon. It uses `plainSeed()`: no budget and no pay, on Tue 22 Dec 2026. The owner's own app was set up that way at first and has a S$2,500 budget since, on a screen about 402 px wide. Check new work in both states.
- `tests/features.test.mjs` covers the calendar, the recap, repeating expenses and Face ID, with the same setup.
  - Face ID runs on Chromium's virtual authenticator. It needs `host: 'localhost'`, because an IP address can't hold a passkey.
  - `openApp` also takes `now` (another date) and `setup(page, ctx)` (runs before the page loads).
- `tests/helpers.mjs` serves the repo on a local port and opens the app. Playwright and Chromium must be installed. The UI suite takes a few minutes.
- Chromium quirk: a tap within about 200 ms of a fast touch flick is swallowed. In scripts, pause about 400 ms after a scroll gesture. This isn't an app bug.
- No iOS Safari (WebKit) is available here. Check these on the real phone:
  - the keyboard over sheets;
  - the safe areas around the tab bar and home indicator;
  - the status-bar strip;
  - edge-swipe back;
  - Dynamic Type;
  - VoiceOver;
  - Face ID in the home-screen app: turning it on, being asked on opening, cancelling, and coming back from another app.

## How data is kept safe (Dec 2026, after an outside code review)

- **Never throw away records, convert a currency, or say "saved" or "synced" before it is.**
- **One record.** The whole ledger is one key, `pocket-ledger:ledger`, written in one step. The old separate keys are read once and then left as they were, as the copy from before the move.
- **Damaged is not empty.** A ledger that can't be read shows a recovery card alone (`ui/recovery.js`) and nothing is saved until the owner chooses. The damaged text is set aside under `pocket-ledger:damaged` first.
- **`saving.durable`** is about the ledger only. A preference that saved fine says nothing about it. A change that failed is tried again on return.
- **Two windows** merge what each of them did. A change beats a delete.
- **Amounts are read strictly** (`domain/money.js`). What could be read two ways is asked about. An amount in another currency is refused, also when there is another number next to it.
- **Imports are shown before they happen** (`review-sheet.js`): which rows come in, which are money in, which are already here, which can't be read. When the file doesn't make clear which sign means spending, the owner picks.
- **Another currency** is only taken over by an empty ledger, and amounts in Settings are then cleared.
- **Bill payments** carry the month (or year) they count for (`billFor`) and whether they settle it (`settles`). Less than the bill's amount leaves the rest due. `billFor: 'none'` keeps an entry apart from a bill of the same name.
- **Google Sheets sync:**
  - `acked` is this phone's revision the sheet confirmed, `rev` is the sheet's own count. A push names the `rev` it builds on and is refused when the sheet has moved on.
  - After a lost answer it asks what became of the push before sending again.
  - A `hold` stops all sending until the owner decides: bring in the sheet's entries, or keep this phone's copy (two taps). A failed restore never leads to a push.
  - The script keeps the last 5 copies and one a day for 10 earlier days, and checks everything before it changes anything.
  - Linking takes a 6-digit code from the sheet's own menu. The script keeps a fingerprint of the phone's key, never the key.
- **The offline copy** is one complete version whose files are checked against their fingerprints, and it never changes while in use. A new version waits until the app is closed or Reload is tapped. It is not offered over an open form.
  - Only this app's caches are removed, because other apps share the site.
- **Going back to a version from before the split:** it reads the old keys, so it doesn't show anything logged since. Back up first, go back, then restore the file there. Sync has to be linked again.

## Design decisions

Keep these unless the owner says otherwise.

### The owner's standing requirements
- **No visible scrollbars anywhere.** Everything still scrolls by touch, wheel and keys (`scrollbar-width: none` plus `::-webkit-scrollbar`).
- **Dark, Oura-style look.**
  - Palette tokens live in `:root`, and the font is Manrope.
  - Today shows three rings: Today, Without bills and With bills, the last two for this month.
  - The status words are On track / Fair / Pay attention. That's Oura's ladder, chosen on purpose.
- **The app is called PL on the home screen,** short for Pocket Ledger. The full name stays inside the app and in the manifest's `name`.
- **No words for Face ID on the lock screen,** only the picture.
- **No hint text under the log field.**
- **Whole-unit amounts** in the rings, allowances and the donut centre, because false precision invites spending to the cent. Exact amounts are shown nearby.

### Look (Dec 2026, "make the app nicer")
- **Warm, not blue.** Neutrals come from the `oura` file of the design-md skill (cream ink on near-black with a little earth in it). That file describes a light website, so the dark version here is derived from it. Every grey keeps that warmth. Manrope stays, because Oura's own fonts are licensed.
- **Every category has a line drawing on a round tile** (`coin()`): the tile in the category's colour at a fifth of its strength, the drawing in a lighter shade of it (`LIT`, at least 6.6:1). The same tile stands in the chips, the rows, the limits, the recap and next to a sheet's title. A new category needs a drawing in `LINES` and a shade in `LIT`.
- **Large figures and the date are light (300).** Small text never is.
- **The top of the page:** the date, under it the month as a scale (one mark a day, Mondays longer, today in gold), and behind it a light that stands where today does and has the colour of how the month is going.
- **Cards** have 24 px corners, a hairline and a little light at the top edge. No shadows.
- **Rings** run from a lighter to a darker shade and carry a bead at the end of the arc. A full ring has no bead, and with nothing spent a dot stands where the arc is going to begin. In With bills the two arcs are separate pieces with a gap (`setPiece`). Painting a gap over one long arc left slivers of colour at its edges.
- **Lines are smooth** (`curve` in `js/domain/chart-math.js`), go through every amount, and never pass one or fall on the way up. A test checks that. Don't swap it for an ordinary spline.
- **The donut's slices** have rounded corners and a gap, with the share on the slice from 10%. The ring is just wide enough for "44%" to keep about 3 px on each side, so don't make it thinner.
- **A bill's due day** is a leaf of a calendar with a tick once paid (no leaf under 380 px). When all of this month's bills are paid, one line says so.
- **Settings** is grouped in boxes, with the data actions as tiles.
- **Under 430 px a category with a limit** gives the limit a line of its own, because the tile takes the room.
- **The icons on the home screen weren't touched,** so nothing has to be added again.

### Layout and navigation (Dec 2026 review)
- **Below 900 px:** a bottom tab bar with Today | + | Month (`#tabbar`, `body[data-tab]`).
  - Today: log, rings, last month's recap (first week of a month only), This month so far, Bills.
  - Month: month review chart, the month's recap (finished months only), Day by day, By category, Last 6 months, Big one-offs (when there are any), Entries.
  - **+** switches to Today, scrolls to the top and focuses the log field.
  - Each tab remembers its own scroll position. Tapping the tab you're already on scrolls it to the top.
  - `history.scrollRestoration = 'manual'`, so closing a sheet with Back doesn't make the browser jump the page.
- **900 px and up:** two columns side by side, with no tab bar.
- **Jumps between sections:**
  - The biggest rise (in This month so far) and the "See N {Category} entries" link (under a tapped category) both move to the Month tab, at the filtered entries list.
  - Tapping a category also dims the other rows' swatches and bars, but not their text.
  - Tapping a month in Last 6 months scrolls to the review card, not to the month name, so the name stops clear of the iPhone's clock.
- **Month nav:** a fixed 44 px arrow on each side, with the month name on one line in between.
  - The current month shows "Day d of 31".
  - Other months show "Back to {month}".
- **Narrow screens (under 380 px):** the header shows the short month, and the search placeholder is just "Search".
- **6-month amounts** have no currency symbol, so the columns don't collide at 320 px.
- **Status-bar strip:** a solid strip behind the iOS status bar appears once the page scrolls (`body.is-scrolled`), because the app uses `black-translucent`.

### Rings and This month so far (Today tab)
- **The rings lead with what was spent,** and the small print says what that leaves (29 Dec 2026, the owner's request, after a week of leading with a percentage): "S$14, S$16 left", "S$2,201, S$299 left", "S$2,806, S$140 due".
  - Today: everyday spending today, against today's allowance. Without bills: everyday spending this month, against the budget. With bills: that plus the bills paid, and the bills still due.
  - **They fill as money is spent,** so the arc and the figure tell the same story, and what goes into the ring comes off the small print. Over budget the ring is full and the small print reads "S$5 over".
  - The dot outside the second ring is an even pace (the part of the month that is gone). An arc that has passed it is ahead of the month.
  - A bracket saying "This month" spans the last two, because their names don't. VoiceOver has it in each label.
  - The percentages are in the details that a tap opens. Past ten times over they are left out.
  - No budget: the first two say "spent" and their rings stay empty, as there is nothing to fill up to. With no bill due, the third says "spent" too.
  - One size for all three figures, smaller as soon as one of them has five characters (`has-long`), so their lines stand level.
  - The small print is 12 px, so "S$2,500 left" stays inside its ring. Under 380 px it drops the S$ (a test measures the room).
- **The With bills ring** is everyday spending (grey) plus bills paid (amber), the same colours as Last 6 months. The full ring is that plus the bills still due, so the open end is what is still to come (a bill logged with a later date counts as still to come). It needs no budget and no pay.
  - The savings rate moved into this ring's details, with the "Add take-home pay" link.
  - With no budget, the first two rings' details offer "Set a budget".
- **This month so far** replaced Today's focus and the old table of the same name (Dec 2026, the owner's request). Left: a line of everyday spending against the same days last month. Right: the biggest rise.
  - The two sides share a plot height and a baseline, and stay side by side at 320 px.
  - The figure is in words ("S$997 more"). The lines are named at their ends, and the gap between them is shaded.
  - Touching the line shows both months up to that day in the same figures. There's no floating tip, as there's no room for one.
  - Nothing up: it shows the biggest fall. Nothing last month: the top category, against everything. Nothing in either month: no card.
  - **The entrance plays once per opening,** when the card is on screen and the lock is off (`ui/opening.js`): lines draw, bars grow, figures count up, about 1.5 s in all. Unlocking, or coming back after five minutes, counts as opening. Changing tab doesn't. The rings use the same moment: they sweep round one after the other, everyday before bills, while their figures count up.
- Overdue bills and category limits lost their line in Today's focus. The Bills card and By category still show them.

- **Under both sides it says why** in one sentence (see Why a category moved).

### The log field (29 Dec 2026)
- **It reads sums:** `dinner 120/4`, `kopi 1.80 x3`, `lunch 14 + 3`, `dinner 50++`, `120 split 4`. The preview shows how it got there ("120 ÷ 4").
  - A sum counts only when it can be read one way. "1/2 chicken", "24/7 gym", "2 x 4 timber 50" and dates stay words. Two amounts in one line are asked about.
  - `++` is 10% service, then 9% GST on both, each to the cent, and only in S$. **When GST changes, change `GST` at the top of `js/domain/sums.js`.**
- **`refund uniqlo 39.90` comes off the purchase.** The Google Sheet refuses amounts that aren't above 0, so there are no negative entries: the purchase gets smaller and keeps what came back in `back`. One that came back whole is removed.
  - The preview names the purchase and what becomes of it, and a tap picks another. With no fitting purchase it says so and logs nothing. A minus sign isn't guessed at: it says how to write a refund.
  - Correcting the amount of such an entry keeps what it cost, so more or less of it came back. At its full price again, nothing did.
  - Known limit: after a whole refund, a bank file that has the purchase offers it again.
- **A question is never logged by itself** ("jacket 120?", "can I afford a jacket for 120"). The + becomes a ?, and the answer says what it leaves and what that is a day, then and now. A day is what is left over the days left, today included.
  - The bar is what is left this month and how much of that this takes. When it takes more, the bar is the price, with a line where the money ends. There is no bar without a budget.
  - Log it, Ask in a week and Drop it look the same on purpose, because the app shouldn't push anyone to buy.
  - What is put off is kept in `prefs.waiting`, on this phone only (not in backups or sync). A week later the "Still want it?" card asks, one thing at a time. Logging something of that name ends it.
- **The example in the empty field is all that teaches this,** because there is no hint text. It is another one each day and after each entry, and on small phones only the short ones. Whoever is new sees "kopi 1.80".

### Why a category moved (29 Dec 2026)
- One sentence, for the biggest move in This month so far and, on Month, under a tapped category: "Food is up S$76: S$48 from 4 more entries, S$28 because each cost S$2 more on average." The causes are in bold, and the whole amounts always add up.
- The first part is the extra entries at what one cost before, the second is the rest.
- **A purchase that stands out is named instead** ("all for Winter jacket on 12 Dec"), because it would bend every average. A fixed amount once a month, such as an allowance, is left out of the averages for the same reason.
- When averages say nothing it only gives the counts, and when the ledger itself began after the 7th of the month before, it says that.
- Not for Bills and the joint account.

### Day by day (calendar heatmap)
- **It follows the Everyday / With bills / Everything switch.** The switch is on this card and on By category, and both always show the same choice (`state.catScope`).
- **A picked category wins:** the calendar shows only that category, and its "Only {Category}" chip takes the switch's place.
- Weeks start on Monday.
- **One blue ramp** (`--heat-1` to `--heat-4`), brighter for more. Blue because gold means "selected" or "tap me", orange is Bills, and green, amber and red are the status colours. Every step is at least 3:1 against the card, and its day number at least 4.5:1.
- **The steps mean something:** half a day's budget, a day's budget, two days' budget. That only fits Everyday with a budget. In every other view they split the different daily amounts into four even groups, so one rent payment doesn't flatten the rest of the month.
- A day with nothing spent has an outline and no fill. Days still to come have neither and can't be tapped.
- Tapping a day shows its figures under the calendar, scrolled clear of the tab bar. "See entries" goes to that day, and keeps a picked category.
- Days before the very first entry don't count as no-spend days (`firstTracked`), here and in the recap.
- At 320 px the days are about 33 px wide (44 px tall). Seven columns don't fit otherwise.

### Month in review (recap)
- **Month tab:** a card on every finished month that has entries. Never on the month in progress.
- **Today tab:** a short version from the 1st to the 7th, until it's dismissed (`recapSeen` in prefs) or the week is over.
- It compares whole months, and uses today's budget and pay, because past budgets aren't stored. The "Vs" row is left out when the month before is empty.
- Status for everyday spending: within budget is On track, up to 5% over is Fair, more is Pay attention.

### Big one-offs (Month tab, right before Entries)
- `bigOneOffs`: everyday entries under a name that no other month has, logged at most twice that month, and large for this ledger: at least 50, three times a typical entry, and 5% of an ordinary month. The five biggest are shown.
- Something that carries on the next month drops off, because it wasn't a one-off.
- No card when there are none. Tapping a row opens the entry.

### Repeating expenses offered as bills
- `repeatingBills` looks at the last six months: once a month, months in a row up to this or last month, within 6 days of each other, amounts within 10%. Two months are enough when the amount is identical or it's logged under Bills. Otherwise it takes three.
- One offer at a time, in the Bills card. Never on the examples.
- **Saving moves every past entry of that name to Bills,** not only the last six months, so its history isn't split. The sheet says so before you save, and there's an Undo.
- "Not a bill" is remembered in prefs (`notBills`). Delete all data clears it.

### Face ID (WebAuthn passkey)
- **It sits on top of the PIN and never replaces it.** Only offered once a PIN is set. Turning the lock off or using Forgot removes both. Changing the PIN keeps Face ID.
- The passkey's id is in the lock record (`bio`). With no server nothing checks the signature, so like the PIN it keeps people out of the screen and doesn't encrypt anything.
- iOS may accept the phone's own passcode in place of a face. Settings says so.
- It asks by itself when the lock comes up. A refusal stays quiet and leaves the PIN pad, and the Face ID picture in the ring asks again.
- **The prompt can hide the page.** `bioBusy` and `bioHid` stop that from counting as leaving the app, which would lock it again or ask in a loop. Entering the PIN cancels a prompt that is still open.
- The name comes from the screen's shape (`bioName`): long screens say Face ID, 16:9 iPhones say Touch ID.

### Lock screen
- **One ring does everything:** a quarter lights up per digit (there are no separate dots), it turns red for a wrong PIN and green for the right one, and an arc runs round it while Face ID is looking.
- In the middle: the PL mark, or the Face ID picture as a button when Face ID is on. It has no visible words, so it needs its `aria-label`.
- The message line always keeps room for two lines, so the keypad never moves under a finger.

### Sheets (edit expense, bills, settings, sync, paste)
- **Bottom sheets on phones, and on short screens such as a phone held sideways (under 560 px tall).** They have a grab handle and slide up.
  - Drag the handle down to close: more than 110 px, or a quick flick past 60 px. A shorter drag springs back.
  - Save and Delete are pinned to the bottom (`.sheet-actions.is-pinned`), so they stay in reach while the form scrolls.
  - `fitKeyboard()` uses `visualViewport` to keep the sheet above the iOS keyboard.
- **A centred card on screens at least 600 px wide and 560 px tall** (`mqSheetCard`).
- **Opening a sheet adds one history step,** so Back or edge-swipe closes the sheet and doesn't leave the app. Closing by the X, Escape, Save or a drag calls `history.back()`.

### Feedback and states
- **Over budget, a ring fills completely in the alert colour,** and its label reads "over" in the same colour. It never goes blank.
- **Quick add:**
  - A category or date picked from the chips only sticks while the text still matches the entry it was picked for (`quickPickApplies`).
  - The confirmation names the entry, amount and category, plus the date when it isn't today.
- **After a chip tap, the "Log again" chips stay where they are while the "Logged" line shows.** That way a second quick tap hits the same chip. The tapped chip shows a tick. A typed entry doesn't freeze the row, so example chips go as soon as the examples are cleared.
- **When storage is blocked** (private mode and similar):
  - a lasting banner shows at the top, with "Back up what's here";
  - the confirmation shows a warning icon, never a green tick.
- **With nothing logged at all,** the Month tab shows one card with a "Log an expense" button, not empty charts.
- **No Google Sheets error toast while the Google Sheets sheet is open,** because the sheet shows the error itself.
- **Toasts sit above the tab bar.**

### Touch and accessibility
- **An open sheet or the lock screen makes the page behind it `inert`** (`ui/cover.js`). Tab goes round inside the sheet, and closing gives the focus back to what opened it.
- **Both charts have a slider lying over them that can't be seen,** for the arrow keys and VoiceOver. Touch goes to the chart itself.
- **An error goes as soon as its field is right.** Forms use `validate` from `ui/forms.js`.
- **While the examples show, a strip under the top bar says so on both tabs,** with "Clear now".
- **Tap targets are at least 44 px.** Where a control looks smaller, an `::after` extends its hit area.
  - Examples: the Everyday / With bills / Everything switch, filter chips and Mark paid.
  - Known exceptions: the category-limit inputs are 42 px inside a 44 px box, and the 6-month columns are about 39 px wide at 320 px.
- **Text contrast is at least 4.5:1, and non-text contrast at least 3:1.** Field outlines use `--field-line` (#6b6760, 3:1 against the card).
- **Every `:hover` rule sits inside `@media (hover: hover)`.** Otherwise iPhones keep the hover colour after a tap.
- **The "press / to log" tip only shows with a mouse or trackpad** (pointer: fine).
- **Ring VoiceOver labels give the figures only.** `aria-expanded` already says the ring opens details.

### Motion (Dec 2026, the owner asked for an app "packed with animation")
- **The page changes first, at once. What plays afterwards only shows how it got there.** Nothing is ever waited for: a tap saves, counts and redraws in the same moment, and the labels for VoiceOver have the final figure from the start.
- **How to add something:** use `js/ui/motion.js`, not a new keyframe.
  - `glide(change)` runs a change to the page and slides whatever it moved to its new place. Cards open and close by clipping. Every redraw goes through it (`setPainters` in `app.js`). For rows inside a card pass `of`, `key` and `base`.
  - `leave(el)` leaves a copy behind that plays its way out, so the real one can go at once. The copy is inert and has no ids. Give it a `key` when the thing may be back (Undo) before the copy is gone.
  - `rise`, `slide`, `soften`, `pop`, `shake`, `draw`, `count`: coming in, coming from a side, words changing in place, a small spring, a wrong field, a line or tick, a figure.
  - `nudge`: a sign going a little the way it points and back (the arrows, the knobs of Settings).
  - `drop(from, to)`: the gold drop from + or a chip into the ring that counts the entry (Today, Without bills, With bills). Not for the joint account, which no ring counts. It drags a tail as long as it is fast, and the ripple starts where it lands and passes on to the other rings (`landOn`).
  - `play` is what all of them use. Starting several at once: check first that they show, then start them with `sure: true`. Checking after each one has the page laid out every time.
  - `entrance` in `opening.js`: plays once per opening, when the card is first seen.
- **What plays when the app opens** (or is unlocked, or comes back after five minutes): the PL mark writes itself, the date comes word by word, the days light up as far as today and the light rises with them, the chips slide in, the cards rise one after the other, the rings sweep while the bracket over the last two opens from its words, This month so far draws and the bills' leaves fall open, about 1.5 s together. On Month each card plays when it first comes on screen: the line draws, the calendar fills from its corner, the donut sweeps and shows each share as it passes, tiles pop in and bars grow. Changing tab doesn't play them again.
  - **A figure in sight never waits at S$0.00.** Whatever counts up belongs in the entrance's `watch`, so it starts as soon as the figure itself is on screen, also with the phone held sideways. A test tries every scroll position.
  - The cards stay hidden until the app is `ready`, or they would show empty for a moment, vanish and rise. If starting up fails, they show after two seconds.
- **What a tap sets off:**
  - Logging: the + turns into a tick for a moment, but only when the entry was saved. Typing makes it a + again.
  - Opening an entry: its tile flies up to the sheet's title, and the rest of the sheet rises in turn. On phones only, where the sheet comes from below.
  - Paying a bill: its leaf turns over to a tick.
  - The category switch: the calendar changes colour in a wave. Another month: the charts bend over to it.
  - Unlocking: the page opens up from the ring outwards (`openUp` in `app-lock.js`). It goes in many small steps, because a browser may not know how to move from one cut to the next. Locked again halfway, all of it is covered at once.
- **Directions mean something.** Month lies to the right of Today, later months to the right of earlier ones. What goes leaves to the left. Messages and sheets come from the bottom and go back there.
- **It can be interrupted at any moment** and goes on from where it is: sheets and messages move by transitions, the rest by the Web Animations API with one animation of a kind per element. A sheet can be caught while it rises. A message can be pushed down with a finger.
- **Typing sets off nothing** except the first appearance of the preview and of an answer, a category that was just recognised, and the + turning into what the button does with the line (− for a refund, ? for a question). The + button in the tab bar doesn't slide the page: the field is there at once.
- **Only transform, opacity, clip-path, stroke dashes and a short blur move.** Never a width, a height or a place (a test checks the stylesheets). The page is never pushed further sideways than its 16 px margin, or a phone could move it sideways.
- **Curves and times** are in `tokens.css`. In: `--ease-out`. On screen from A to B: `--ease-in-out`. Sheets: `--ease-sheet`. A spring only for what pops where it stands, never for a marker, which would go past its place. Everyday things take under 300 ms, a sheet 0.42 s in and 0.24 s out.
- **Every button gives a little when pressed** (scale 0.97, 0.16 s). iPhones only show that because `app.js` listens for `touchstart`; don't remove that line.
- **A line that draws itself** (`pathLength="1"`) needs `stroke-dasharray: 1 2`. With `1` alone its round end shows as a dot before it has begun.
- **To look at something that moves,** put a clock moved by hand in place of `requestAnimationFrame`, `setTimeout` and `performance.now`, set every animation's `currentTime` along with it, and take a picture at each step.
- **Nothing plays behind the lock, in the background, or before the first drawing** (`asleep` in `motion.js`).
- **Reduced motion means gentler, not none.** Nothing moves, draws or counts. Sheets, messages and feedback fade in over 0.12 s.
- More than 400 entries on screen: the list changes without sliding, to stay quick.
- **Formatters are made once** (`inDigits` in `money.js`, `dayWords` in `dates.js`). Making one for each amount took a third of the time a tap needs. The ones for dates go by UTC, or they would be a day off after a flight.

### Considered and turned down (Dec 2026 review)
- **Making Today one big number.** The three rings are the point, and fixing the over-budget state gave that state its emphasis.
- **Renaming "Fair".** It's Oura's ladder, kept on purpose.
- **Recolouring categories away from red and green.** The palette is colour-blind checked, matches the Google Sheets script, and every swatch has its name next to it. Only the 6-month bar colours were fixed.
- **Shortening the 1.6 s highlight on an edited row.** It's how you find the row after the list moves.
- **Showing cents in the donut centre.** Whole units are deliberate (see above).
- **More motion that was tried on paper and left out (Dec 2026):** confetti, rolling digits, loops that never end, a light that moves as you scroll, the page shrinking behind a sheet, and cards that grow as they scroll in. They tire, cost battery, or get in the way of reading.

### Ideas not built yet
The list the owner was sent on 29 Dec 2026, with its numbers, because they may ask for one by number. 1, 2 and 4 are built (sums and refunds, "can I afford it?", why a category moved).
- **3. Bills that end or go up:** instalments ("5 of 12 paid"), trials, the cost a year, a note when a price rises.
- **5. Big costs ahead:** what to set aside each month for insurance or a holiday. The best evidence of them all.
- **6. A monthly check against a bank file.** Match by date and amount, because the names differ.
- **7. Trips in another currency,** with the owner's own rate.
- **8. A PayNow code for shared bills,** and who hasn't paid yet.
- **9. Card minimums and caps.**
- **10. Bill reminders through the iPhone's calendar.** Whether a home-screen app can hand over a calendar file has to be tried on the phone first.
- **11. The year in review.** Best on 1 January.
- **12. The bank's alert emails into a "To review" list,** through the Google Sheet. It needs a new script with permission to read Gmail. DBS alerts from S$0.01, but not for recurring charges. Open question to the owner: which bank, and do the alerts go to Gmail?
- **13. Logging from the Action button or the Lock Screen.** An iOS Shortcut asks for the text and posts it to the owner's Apps Script, which keeps it in an inbox tab until the app opens. It needs sync, a new "inbox" action with its own code in `google-sheets-script.txt`, and a redeploy by the owner.
  - A Shortcut that opens the app's link doesn't work: it opens Safari, which doesn't share storage with the home-screen app.

Also looked into:
- **Logging Apple Pay taps by an automation:** parked by the owner.
- **Notifications:** home-screen apps can get them since iOS 16.4, and the signature they need works in plain script. Sending one from Apps Script is untested, and some never arrive (bugs.webkit.org 319865).
- A badge on the app icon for overdue bills needs permission for notifications, and only changes while the app is open. A 12-month trend for each category is feasible. Receipt photos need IndexedDB, because localStorage is too small.
- Left out: bank links, an AI chat, a Lock Screen widget, haptics.
