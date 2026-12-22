// Pocket Ledger offline support. Your entries live in this phone's storage, never in this file or online.
const VERSION = 'pocket-ledger-pl-so-far-2026-12-22';
const SHELL = [
  './',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'google-sheets-script.txt',
  'fonts/manrope-vietnamese-wght-normal.woff2',
  'fonts/manrope-latin-ext-wght-normal.woff2',
  'fonts/manrope-latin-wght-normal.woff2',
  'styles/base.css',
  'styles/fonts.css',
  'styles/lock.css',
  'styles/month.css',
  'styles/motion.css',
  'styles/phone.css',
  'styles/sheet.css',
  'styles/tailwind.css',
  'styles/today.css',
  'styles/tokens.css',
  'js/app.js',
  'js/charts/donut.js',
  'js/charts/month-chart.js',
  'js/charts/so-far.js',
  'js/domain/backup.js',
  'js/domain/bills.js',
  'js/domain/categories.js',
  'js/domain/categorize.js',
  'js/domain/chart-math.js',
  'js/domain/csv.js',
  'js/domain/dates.js',
  'js/domain/examples.js',
  'js/domain/ids.js',
  'js/domain/insights.js',
  'js/domain/money.js',
  'js/domain/quick-entry.js',
  'js/domain/records.js',
  'js/domain/statement.js',
  'js/domain/text.js',
  'js/domain/vocabulary.js',
  'js/offline.js',
  'js/security/app-lock.js',
  'js/security/passkey.js',
  'js/security/pin.js',
  'js/state.js',
  'js/storage/browser-storage.js',
  'js/storage/ledger.js',
  'js/storage/prefs.js',
  'js/storage/store.js',
  'js/sync/engine.js',
  'js/sync/sheets-client.js',
  'js/ui/bill-form.js',
  'js/ui/bills-card.js',
  'js/ui/calendar.js',
  'js/ui/category-card.js',
  'js/ui/cover.js',
  'js/ui/dom.js',
  'js/ui/entries.js',
  'js/ui/entry-form.js',
  'js/ui/export.js',
  'js/ui/footer.js',
  'js/ui/format.js',
  'js/ui/forms.js',
  'js/ui/import-csv.js',
  'js/ui/import.js',
  'js/ui/one-offs.js',
  'js/ui/quick-add.js',
  'js/ui/recap.js',
  'js/ui/recovery.js',
  'js/ui/redraw.js',
  'js/ui/review-sheet.js',
  'js/ui/rings.js',
  'js/ui/rows.js',
  'js/ui/screen.js',
  'js/ui/settings-form.js',
  'js/ui/sheet.js',
  'js/ui/sync-panel.js',
  'js/ui/tabs.js',
  'js/ui/toast.js',
  'js/ui/trend.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Open instantly from the saved copy and refresh it in the background,
// so a new version shows up the next time the app is opened.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? './' : req;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const saved = await cache.match(key, { ignoreSearch: true });
    const update = fetch(req).then((res) => {
      if (res && res.ok && !res.redirected) cache.put(key, res.clone());
      return res;
    });
    if (saved) {
      event.waitUntil(update.catch(() => {}));
      return saved;
    }
    return update.catch(() => cache.match('./'));
  })());
});
