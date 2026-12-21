# Pocket Ledger

K's personal expense tracker. A static Progressive Web App (PWA) that K uses on their iPhone, hosted on GitHub Pages:
https://kweijie155.github.io/Expense-Tracker/

## Working with K

- K is a GitHub beginner. Do the git and GitHub steps yourself (branch, commit, push, open the pull request) and explain results in plain, friendly language without jargon.
- When K asks you to merge, merge the pull request yourself into `main`. Don't ask K to click buttons on GitHub unless there is no other way.
- Keep replies short. K is usually on their phone.
- After a change goes live, remind K to close and reopen the app (sometimes twice) so the phone picks up the new version.

## Files

There is no build step, no package.json and no backend. Edit the files directly.

- `index.html`: the whole app in one file: markup, CSS (a precompiled Tailwind snippet plus hand-written styles) and the JavaScript.
  - The script block starting at `/* LOGIC START (pure functions, no DOM) */` holds the pure logic (categories, parsing, totals). The DOM code comes after it.
  - `<script type="text/plain" id="sheetScript">` near the bottom is an embedded copy of the Google Apps Script, which the app shows to K for copying. Keep it identical to `google-sheets-script.txt`.
- `sw.js`: service worker for offline use. `VERSION` is the cache name and `SHELL` lists the files to cache.
- `manifest.webmanifest`: PWA name, colours and icons.
- `icons/`: app icons (SVG, PNGs, maskable, apple-touch-icon).
- `fonts/`: self-hosted Manrope woff2 files (OFL licence).
- `google-sheets-script.txt`: the Apps Script web app that K pastes into their own Google Sheet for sync.
- `.nojekyll`: tells GitHub Pages to serve the files as they are.

All paths are relative (`./`), because the site lives under the `/Expense-Tracker/` subpath. Keep it that way.

## Data

- Everything is stored on the phone in `localStorage` under `pocket-ledger:*` keys (`expenses`, `bills`, `settings`, `currency`, `prefs`, `sheet`, `device`, `lock`). Amounts are stored as integer hundredths (cents).
- Never break existing saved data. When you add a setting, give it a safe default and sanitize old or missing values. Backups and Sheets restore go through the same sanitizers.
- No secrets live in the repo. The Google Sheets URL is entered by K inside the app at runtime.

## Features built so far

- Expenses with categories: Food, Groceries, Transport, Bills, Joint account, Shopping, Health & care, Leisure, Travel, Family, Gifts, Other. Categories are defined in `CATEGORIES` and colours in `CAT_COLOR` (the Sheets script has its own `CATS` list with the same ids and colours, so update it too); keyword guessing lives in the vocab maps next to them.
- Recurring bills (monthly and yearly).
- Monthly budget, income and per-category monthly limits (`settings.limits`).
- Joint account: a third group next to Everyday and Bills. K puts a set amount in each month (`settings.joint`, in cents) starting from `settings.jointSince` (`YYYY-MM`). That amount counts automatically every month, and a logged transfer counts only when it is larger. It stays out of the everyday budget and limits but is included in the "Everything" total in By category (views: Everyday / With bills / Everything).
- "Last 6 months" trend card, search with an "All months" toggle, CSV import/export and backups.
- Google Sheets sync: K deploys `google-sheets-script.txt` as an Apps Script web app and pastes its URL into the app. The app sends `text/plain` POSTs (actions hello / pull / push). The script locks to the first phone's device code and writes Entries, Bills and Summary tabs plus a hidden `_pocket_ledger_backup` tab. If you change the script, update both copies and tell K whether they need to re-paste it.
- PIN lock: optional 4-digit PIN, stored as a salted PBKDF2 hash in `pocket-ledger:lock`. It is not included in backups or Sheets and survives "Delete all data". "Forgot PIN" makes K wait 60 seconds on the lock screen, then removes only the PIN.

## Deploying

- Work on a branch, open a pull request into `main`, and merge when K says so. Merging to `main` puts the change live on GitHub Pages within a minute or two.
- Every change to `index.html` or other cached files must bump `VERSION` in `sw.js` (for example `pocket-ledger-<short-name>-YYYY-MM-DD`). Without a new cache name, phones keep showing the old version.
- If you add a new file the app needs offline, add it to `SHELL` in `sw.js`.

## Checking changes

There are no automated tests. Before opening a pull request, serve the folder (`python3 -m http.server`) and check the change in a phone-sized browser (Playwright with Chromium works in cloud sessions). Check that existing data still loads and nothing errors in the console.
