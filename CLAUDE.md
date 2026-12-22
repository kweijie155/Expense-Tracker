# Pocket Ledger: project notes

Read this first. It records how the app is built, how to test it, and the design decisions to keep.

## What this is

- A single-file, offline expense tracker (a PWA). The owner uses it as a home-screen app on an iPhone.
- Files:
  - `index.html` holds the HTML, CSS and JS.
  - `sw.js` is the offline cache.
  - `manifest.webmanifest`.
  - `icons/`.
  - `fonts/` holds Manrope, self-hosted.
  - `google-sheets-script.txt` is the Apps Script the owner pastes into their own Google Sheet for the optional sync.
- Hosted on GitHub Pages from `main`. There's no build step and nothing runs on a server.
- Data stays on the phone in localStorage, under keys that start with `pocket-ledger:`. The default currency is S$ (Singapore), and it can be changed.

## Working with the owner (K)

- K is a GitHub beginner and usually works from their phone. Do the git and GitHub steps yourself (branch, commit, push, open the pull request) and explain results in short, plain language without jargon.
- When K says to merge, merge the pull request into `main` yourself. Don't ask K to click buttons on GitHub unless there is no other way.
- After a change goes live, remind K to close and reopen the app (sometimes twice) so the phone picks up the new version.

## Working rules

- All paths are relative (`./`), because the site lives under the `/Expense-Tracker/` subpath (https://kweijie155.github.io/Expense-Tracker/). Keep it that way. If you add a file the app needs offline, add it to `SHELL` in `sw.js`.
- Never break saved data. A new setting gets a safe default, and old or missing values go through the sanitizers, which backups and Sheets restore also use. Amounts are stored as integer hundredths (cents).
- `index.html` embeds a copy of the Apps Script in `<script type="text/plain" id="sheetScript">`. Keep it identical to `google-sheets-script.txt`, and tell K whether they need to re-paste the script after a change.
- `main` is the live site. Work on a branch. Don't push to or merge into `main` without the owner's OK.
- For every change that ships, bump `VERSION` in `sw.js` and `<meta name="pocket-ledger-version">` in `index.html` to the same value. Settings shows the meta value, and a mismatch means the phone may still run old cached files.
- Category colours (`CAT_COLOR` in `index.html`) are repeated in `CATS` in `google-sheets-script.txt`. Change both together.
- Pure logic sits between `/* LOGIC START (pure functions, no DOM) */` and `/* LOGIC END */`. Keep the DOM out of it, because the tests load that block on its own.

## Features built so far

- Categories: Food, Groceries, Transport, Bills, Joint account, Shopping, Health & care, Leisure, Travel, Family, Gifts, Other (`CATEGORIES`; keyword guessing in the vocab maps next to it).
- Recurring bills (monthly and yearly), monthly budget and income, per-category limits (`settings.limits`), Last 6 months, search with an All months toggle, CSV import/export and backups.
- **Joint account:** a third group next to Everyday and Bills. K puts a set amount in each month (`settings.joint`, cents) from `settings.jointSince` (`YYYY-MM`). It counts automatically every month; a logged transfer counts only when larger. It stays out of the everyday budget and limits, but is included in the Everything total in By category.
- **Google Sheets sync:** K deploys `google-sheets-script.txt` as an Apps Script web app and pastes its URL into the app at runtime (no secrets in the repo). The app sends `text/plain` POSTs (hello / pull / push). The script locks to the first phone's device code and writes Entries, Bills and Summary tabs plus a hidden `_pocket_ledger_backup` tab.
- **PIN lock:** optional 4-digit PIN, a salted PBKDF2 hash in `pocket-ledger:lock`. Not in backups or Sheets, and it survives Delete all data. Forgot PIN = a 60-second wait on the lock screen, then only the PIN is removed.

## Tests

- Run `node --test tests/*.test.mjs`. Plain `node --test tests/` doesn't find the files.
- `tests/logic.test.mjs` covers the pure functions.
- `tests/ui.test.mjs` runs phone-sized Chromium through Playwright:
  - touch emulation;
  - a fixed clock of Mon 21 Dec 2026, 10:00 Singapore time;
  - the built-in demo data.
- `tests/helpers.mjs` serves the repo on a local port and opens the app. Playwright and Chromium must be installed. The UI suite takes a few minutes.
- Chromium quirk: a tap within about 200 ms of a fast touch flick is swallowed. In scripts, pause about 400 ms after a scroll gesture. This isn't an app bug.
- No iOS Safari (WebKit) is available here. Check these on the real phone:
  - the keyboard over sheets;
  - the safe areas around the tab bar and home indicator;
  - the status-bar strip;
  - edge-swipe back;
  - Dynamic Type;
  - VoiceOver.

## Design decisions

Keep these unless the owner says otherwise.

### The owner's standing requirements
- **No visible scrollbars anywhere.** Everything still scrolls by touch, wheel and keys (`scrollbar-width: none` plus `::-webkit-scrollbar`).
- **Dark, Oura-style look.**
  - Palette tokens live in `:root`, and the font is Manrope.
  - Today shows three rings: Today, This month and Savings.
  - The status words are On track / Fair / Pay attention. That's Oura's ladder, chosen on purpose.
- **Whole-unit amounts** in allowances, "left" figures and the donut centre, because false precision invites spending to the cent. Exact amounts are shown nearby.

### Layout and navigation (Dec 2026 review)
- **Below 900 px:** a bottom tab bar with Today | + | Month (`#tabbar`, `body[data-tab]`).
  - Today: log, rings, today's focus, This month so far, Bills.
  - Month: month review chart, By category, Last 6 months, Entries.
  - **+** switches to Today, scrolls to the top and focuses the log field.
  - Each tab remembers its own scroll position. Tapping the tab you're already on scrolls it to the top.
  - `history.scrollRestoration = 'manual'`, so closing a sheet with Back doesn't make the browser jump the page.
- **900 px and up:** two columns side by side, with no tab bar.
- **Jumps between sections:**
  - "See entries" (in today's focus) and the "See N {Category} entries" link (under a tapped category) both move to the Month tab, at the filtered entries list.
  - Tapping a category also dims the other rows' swatches and bars, but not their text.
- **Month nav:** a fixed 44 px arrow on each side, with the month name on one line in between.
  - The current month shows "Day d of 31".
  - Other months show "Back to {month}".
- **Narrow screens (under 380 px):** the header shows the short month, and the search placeholder is just "Search".
- **6-month amounts** have no currency symbol, so the columns don't collide at 320 px.
- **Status-bar strip:** a solid strip behind the iOS status bar appears once the page scrolls (`body.is-scrolled`), because the app uses `black-translucent`.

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
- **Tap targets are at least 44 px.** Where a control looks smaller, an `::after` extends its hit area.
  - Examples: the Everyday / With bills / Everything switch, filter chips and Mark paid.
  - Known exceptions: the category-limit inputs are 42 px inside a 44 px box, and the 6-month columns are about 39 px wide at 320 px.
- **Text contrast is at least 4.5:1, and non-text contrast at least 3:1.** Field outlines use `--field-line` (#5a6165, 3:1 against the card).
- **Every `:hover` rule sits inside `@media (hover: hover)`.** Otherwise iPhones keep the hover colour after a tap.
- **The "press / to log" tip only shows with a mouse or trackpad** (pointer: fine).
- **Ring VoiceOver labels give the figures only.** `aria-expanded` already says the ring opens details.

### Motion
- **Entrances** use `cubic-bezier(0.16, 1, 0.3, 1)`. Sheets slide up over 0.32 s with `cubic-bezier(0.32, 0.72, 0, 1)`.
- **Exits are faster:** 0.2 s ease-in.
- **Ring fill:** 0.6 s. **Chip press:** scale 0.96.
- **Reduced motion means gentler, not none.** Nothing moves; sheets, toasts and feedback fade in over 0.12 s.

### Considered and turned down (Dec 2026 review)
- **Making Today one big number.** The three rings are the point, and fixing the over-budget state gave that state its emphasis.
- **Renaming "Fair".** It's Oura's ladder, kept on purpose.
- **Recolouring categories away from red and green.** The palette is colour-blind checked, matches the Google Sheets script, and every swatch has its name next to it. Only the 6-month bar colours were fixed.
- **A collapse animation when a row is deleted.** The sheet covers the list at that moment, so nobody would see it. The Undo toast is the feedback.
- **A crossfade when changing month.** Repeated taps on the arrows should feel instant.
- **Shortening the 1.6 s highlight on an edited row.** It's how you find the row after the list moves.
- **Showing cents in the donut centre.** Whole units are deliberate (see above).

### Ideas not built yet (from the Dec 2026 review, most valuable first)
1. Month-end recap: what changed against last month, top categories, and bills paid. Feasible.
2. Calendar heatmap of spending per day. Feasible.
3. Bill reminders.
   - Push notifications: not feasible offline and without a server.
   - Through the Google Sheets Apps Script (an email or a calendar event): feasible.
4. A badge on the app icon for overdue bills. Needs iOS 16.4+ and notification permission, and only updates while the app is open.
5. Spot repeating entries and offer to turn them into a bill. Feasible.
6. Face ID unlock through WebAuthn as an alternative to the PIN. Possibly feasible; needs checking on the phone.
7. A 12-month trend for each category. Feasible.
8. Receipt photos. Only feasible with IndexedDB, because localStorage is too small.
9. Logging from the Lock Screen, the Action button or a widget. Not feasible for a web app.
10. Bank feeds and haptics. Not feasible.
