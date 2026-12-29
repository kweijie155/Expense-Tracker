// Pocket Ledger offline support. Your entries live in this phone's storage, never in this file or online.
//
// Each version keeps its own complete copy of the app, and a copy never changes: every file is checked against its
// fingerprint, and a version that can't be fetched whole isn't used. A new version waits until the app is closed or
// Reload is tapped, so a window that is open never gets files from another version.

// Written by scripts/stamp.mjs.
// stamp:start
const VERSION = 'pocket-ledger-sums-ask-why-2026-12-29';
const BUILD = '92bc53c4';
const FILES = {
  './': 'sha256-1qTzioSPNpfhS5tFH2S1Eiys3lwGC5k1Ev5CVzjmVhI=',
  'fonts/OFL.txt': 'sha256-2CarZYOxLCaAfYcWpUW9u7Zy3wT0hgijZLqe/b5QHDA=',
  'fonts/manrope-latin-ext-wght-normal.woff2': 'sha256-ORG2bZ8uAFpLmJIjQF0OUDJhnGaFl7pGfMdqI8j//Ps=',
  'fonts/manrope-latin-wght-normal.woff2': 'sha256-ow3c00lwOv90ZMNL7z//3/QF7lDBE0QNfIaTwC0hCXI=',
  'fonts/manrope-vietnamese-wght-normal.woff2': 'sha256-a7sESrQg4H7bCjBC0usxS4XoOgGC6UWhWrO5CSZo39U=',
  'google-sheets-script.txt': 'sha256-yrxps1uCBKctpRzvb1q6IVyRQBfasIjAHW2Anx4YDTw=',
  'icons/apple-touch-icon.png': 'sha256-oIIMlgxcJ5Tfe06baOceZjqkcVoOhKkWP2eXxGUTC5A=',
  'icons/icon-192.png': 'sha256-Dd9o4d7cXywp+tXsvw8RJCGoYE1/tK/JQG7wK6yc1Jk=',
  'icons/icon-512.png': 'sha256-sW1623Pip1EiO+fBxQrmuw9XTb1CSnGfwaySlkVxFMQ=',
  'icons/icon-maskable-512.png': 'sha256-oU/jqopQ0zxuYAhKqysrgvAsLR9xexYju/7roWb3YaA=',
  'icons/icon.svg': 'sha256-cxgXZ81JJyfUWk7T2EIZ4NhROrBRhaF1pAIodR7LaO8=',
  'js/app.js': 'sha256-8htgtpBsd6JDpdI83RvfE9lfz9kx73ghzMfuaC/9RVc=',
  'js/charts/donut.js': 'sha256-PyTDsO4uwLly+VdYh/sL2iTC6oPPMPOvC5T+Atw0dlI=',
  'js/charts/month-chart.js': 'sha256-G2ItG+S23IfO4FFIFM/spIcA6InicIhHRBZRhvKCCYc=',
  'js/charts/morph.js': 'sha256-iHzbRUuf18/ihuia306XgkDOmHtLB/vCfDrHZRJSGX8=',
  'js/charts/so-far.js': 'sha256-Fs6PG0Tc6cP/OZEcL//fP4vdL/mH1aJByVPJcxgDiHQ=',
  'js/domain/afford.js': 'sha256-7fzHhU0L7mefWdoJ7kXzzZDjizF1pQi4BukD8UWtNtY=',
  'js/domain/backup.js': 'sha256-vzkbaztDIZXbvrSdANVMhNIBnp9Q1Ydwq5+B4rcS2rQ=',
  'js/domain/bills.js': 'sha256-18UWUU21vjvvG3Z8E5FwxEJkey0jA0a7LJk6P0h8/RE=',
  'js/domain/categories.js': 'sha256-s59gfiOgIwxZtFaEwyB8uUBvTZUmYaMMEaCiPQkY6/E=',
  'js/domain/categorize.js': 'sha256-FE/04kY+mmheR/g0fQA9Ug2DFYtVvn8k+rs9Sr8fJ+w=',
  'js/domain/chart-math.js': 'sha256-pF+nDrWuplHCepTRAONeM0HzbKtvIEZaLkqIhPY5MkA=',
  'js/domain/csv.js': 'sha256-amKdnR2z17YmfoXPSrd71C+bjtD6NAf5xJF2niZBUUw=',
  'js/domain/dates.js': 'sha256-tbtjh1bP4Sud4neyLWlgRm1lW7NcmIHVMFcXESWormc=',
  'js/domain/examples.js': 'sha256-0AKA1Xu7WqU5x7Qq4C8L3I3eTkj3lDt2fMdz3lReMho=',
  'js/domain/ids.js': 'sha256-2vJqsfDCcS1qchvNtyskmcy6sE77gbRAKjwkdK+wDSk=',
  'js/domain/insights.js': 'sha256-DkiY1vq/2HQg9Jhxl53BpTCsN7i0XFerQUAtiDDgxb0=',
  'js/domain/money.js': 'sha256-wMcF9GLZxld/pp7xzV3REf+kj5YpfBuREBMYmejadSo=',
  'js/domain/quick-entry.js': 'sha256-BSL7q2dI4iZat9qXhL7k3ozmcDpnV1//Tgr6u519EfA=',
  'js/domain/records.js': 'sha256-+dxVECnJy8KGdqm/un7dmMeaMBhhEcdm0XwJ0VawFQI=',
  'js/domain/refunds.js': 'sha256-5mqP40rsywJrfr/2Do5ZzWPFetG+3LtUP18ZFJoBFio=',
  'js/domain/statement.js': 'sha256-Tf/5xhUWiC6UD0GUnpGCDyT9U6UvlWBkRmG5B2wkedI=',
  'js/domain/sums.js': 'sha256-1jzw49j37Ogvy1WMWq4ftKJrVeUkFuv7VfZr22LafQY=',
  'js/domain/text.js': 'sha256-raI4drSkZzGnt32Yu+ZjvXroKw00IG/DcIIVogZIcWY=',
  'js/domain/vocabulary.js': 'sha256-KQ5RZFUzoYxF/xh9kkP/SH+RK34/13Uu0ZcWUzYqbZk=',
  'js/domain/why.js': 'sha256-WdbkG0R9FCrf4LuXqMb5BWpQCjWqbzQXxLJI11Lp8XY=',
  'js/offline.js': 'sha256-V+JgKZ3VrmF3shP/uLZokLHAlbeL5U9n7Ec65ik+doU=',
  'js/security/app-lock.js': 'sha256-2KGRUAJgPMyQ6WDZgfC4NGgIpaKHvsFfmL4mZFmDSMk=',
  'js/security/passkey.js': 'sha256-3wEb+zQrLuzpta8QSCL+kCvy2IoIiZx5pxZVvmCxDnc=',
  'js/security/pin.js': 'sha256-UWFv1nTsBh9OIwTjjEW0WnnC4gtCuZvTDNSUns49CPo=',
  'js/state.js': 'sha256-8nG/TaHHPtHo0XBLqIJs6E4XIYKB3jODjEuj/1lBGk8=',
  'js/storage/browser-storage.js': 'sha256-XNDVu/UfD0vZyIb/lZvIOsDk5nvpk8vueBqULN3G114=',
  'js/storage/ledger.js': 'sha256-RBRvmplJY6I5j/LguzpRhK5YRM3tgDhyrJ2c4FQgMFI=',
  'js/storage/prefs.js': 'sha256-Fmp/gMSwMWjGRb9Q5FC3peAU5KU/ZqFeqNPiRkzUb1g=',
  'js/storage/store.js': 'sha256-767DimLXQcZ8xyg5kEUPO85RTmOM2kC2EvmXSWDbqfc=',
  'js/sync/engine.js': 'sha256-q4mtJ02/5bBKVm5Y7smrhUUh7VXzwAuOsDmVqmlGjNY=',
  'js/sync/sheets-client.js': 'sha256-PdiY9qYev6v7wLka5QWT/gN7gCb7dJwKIptpFOMs6e0=',
  'js/ui/afford.js': 'sha256-S+Ok76S5gHfrB9TBkAhZ3EwXNlNoTJnNnw/cSyNONso=',
  'js/ui/bill-form.js': 'sha256-U07lQdqOLV6rgCAO8BIGY4VVsywEWF2RgbZFFGdibo4=',
  'js/ui/bills-card.js': 'sha256-CXAfr41PEhcoty3mYMghxk/WPxK66QEbkqACZYHIgyg=',
  'js/ui/calendar.js': 'sha256-vOWF71OKSWEnLLmHhv0isNRHeduZSbehzVlfC85VGMY=',
  'js/ui/category-card.js': 'sha256-d7mnZ0k9IrnkQ3tuGv8at1euIP+S/JKvssZ/azDK4EI=',
  'js/ui/cover.js': 'sha256-vl0dsevX6ripM81+9fc8SeZ9iYqiq3MAvsJwXZlRE2g=',
  'js/ui/day-scale.js': 'sha256-/jZGi2qpg30H6mKKvkYCkWPxaiQp13vhDfHxt25wyqQ=',
  'js/ui/dom.js': 'sha256-LWvaSDTsr/SdAI5GewgjPVDaevVZkl6UKxUllaCkYdI=',
  'js/ui/entries.js': 'sha256-rWNIlJCe3c9WvTP+w47Q+0ebPinFLE9EFbWU9nU+ygQ=',
  'js/ui/entry-form.js': 'sha256-907CsIOzaCrYFkEEdY89Z6Qw8KmHYiCZdwTWZh/5xhk=',
  'js/ui/export.js': 'sha256-0IAkgkWCKywYo0nrlOCn1hkCJRX/b2+lrcIzl+1gt4Q=',
  'js/ui/footer.js': 'sha256-fUQnpDHNKeSuLlLb7Pb4M5vddNOa5eQN2S65WfC05FI=',
  'js/ui/format.js': 'sha256-B//i2a2doxy8lOeiGCGj0gY1k4PqTqx7fDWqlwFT4Bw=',
  'js/ui/forms.js': 'sha256-jQZX5cfy6CI2dtuq2nG1RvhafvJ4wiwcrJAAV9XEKes=',
  'js/ui/icons.js': 'sha256-NSnXbYp7HBUBjdx/LM9WD6oZYq3T8ySFgQjwSBiG4Pg=',
  'js/ui/import-csv.js': 'sha256-QqFRcAYz6KLdjHGBpfk4uqJka4v1vRzCOoJhi1PUh6o=',
  'js/ui/import.js': 'sha256-AB38btgdxoKSsGPXdXks0RrMn+bRgPWudtOvYZwp+Vs=',
  'js/ui/motion.js': 'sha256-DF/3sbDjfdDn5wXL7bqclUXH0HYDapfYJl/rcW0g5a4=',
  'js/ui/one-offs.js': 'sha256-MSqbrB+OCOss6CtfaIjyP3INCCMEdxbHwXW+RB4cX/w=',
  'js/ui/opening.js': 'sha256-nybR3/PzH49xC2jjJHbG3fq3iWEB5WfJ+Q2IZUFQodw=',
  'js/ui/quick-add.js': 'sha256-mLSmcOq1Jyh+wC/NfyKLpZZgR7wieS05EGug8Xdk6oY=',
  'js/ui/recap.js': 'sha256-D3pAziBB6KLncYHJ59G5nE4i5SHQAkndIE03Kd9vACE=',
  'js/ui/recovery.js': 'sha256-RUXxA1sXAAoGOyA9CK0RbrHQEdBGH13/C3puwiHBhG4=',
  'js/ui/redraw.js': 'sha256-ZmxXzeni7ySgyjpTXBVIRdRpmS1UuNUu7/iNXbCR6Sk=',
  'js/ui/refund.js': 'sha256-7yvnrcw8A7JJEslMyc6flWeeQoTCMwe3+4euEae1W6U=',
  'js/ui/review-sheet.js': 'sha256-OoZQtbdkNioN5CbcZ4MYMX7Uhy9nKtr5A4a44UuPg3o=',
  'js/ui/rings.js': 'sha256-whqeDv9MAA3Wr3gLDjBpyxX/kA8DP/fR3/wdGQ9Asec=',
  'js/ui/rows.js': 'sha256-8BuGCYVThH1ESZ8VuOHYsZVAvEes3Nf7Z5ikPTf+LCs=',
  'js/ui/screen.js': 'sha256-yhPcoFgN2Xk3DwjTQL0a5oIRsgxfNJAtOxnOmaxdDvE=',
  'js/ui/settings-form.js': 'sha256-LOfQS6frH0T8yLCcu5iEWG3lkR0H+aHKCdtsEQNINus=',
  'js/ui/sheet.js': 'sha256-nlixLClPDT9e5BQ+zcP4G2RuAlvkhxMsl77Bgf8hm9k=',
  'js/ui/sync-panel.js': 'sha256-NQjERA9BIweIUP3Q0i48kD/tRSIvZfQk44Ho6LIezow=',
  'js/ui/tabs.js': 'sha256-947TsmlrHHApx4dyApZL8SRGC5iJrbC8rNkl+JVkViU=',
  'js/ui/toast.js': 'sha256-bwNPisEraj1fhXjhaHsz321YwurKCTmnJ/ioEwbCzVU=',
  'js/ui/trend.js': 'sha256-Ej29JkHAtnT+gZC3U7bo/hqOYv9Puxo4tDDJkMuAMI4=',
  'js/ui/turn.js': 'sha256-ZY/pdhwpyiPdy8us2qOy1/lbrks8vyi4xoqstyJ/zNE=',
  'js/ui/waiting.js': 'sha256-xMQnWk2KB5zjs5dzdWZkMZNcuVCjM6jXPCpz+U8ssyo=',
  'js/ui/why.js': 'sha256-pbv7458mMLhxI/CoOljwCHC1I7e30DSseh8C9jLQqls=',
  'manifest.webmanifest': 'sha256-ADV/KWMPoO0x7IROeH8rcdhLB67gTv9sY6tyZHhq5Xo=',
  'styles/base.css': 'sha256-pws5mUofAY+NGhd5TwG9/ZycPUPAGQeJZVHsTCFazNU=',
  'styles/fonts.css': 'sha256-OfuCCLdZ9iQHLtwgwbBGSkIIOKfRZGan2a0Z69GD47I=',
  'styles/lock.css': 'sha256-/VBRla3zCmxuP20L+3ZBsKfwBF8Mkp2zavZoigE2noA=',
  'styles/month.css': 'sha256-2Qk3N4RszJR0gGnb66LjFOXsfGZBlf5ZkfsIUZd9IBI=',
  'styles/motion.css': 'sha256-w5fqqKL1CV+hBDo+AaK++GdR1DvipA6hkxdBNIbizj4=',
  'styles/phone.css': 'sha256-riBrNwTfcSp0p+9L6VPST2OJf9mJhvAtlMWbXoejF7c=',
  'styles/sheet.css': 'sha256-WPtb4dMKMS0vVY7uJw305XS8X3juiJ7f0lwdpFpTJsk=',
  'styles/tailwind.css': 'sha256-dLKKmki12zlbEF5AVAp7Zl5jhSPsKhK3yHWjhfCuBdA=',
  'styles/today.css': 'sha256-JcJTaDufiosU2WOBMA9lNubUFujfV6qed0ynCeTuMN0=',
  'styles/tokens.css': 'sha256-iC9ZjLDQLZTtP0JBMmq4DJPL12XmUztYTWGVfrtu+t4=',
};
// stamp:end

const HOME = new URL(self.registration.scope);
// Other apps, and other copies of this one, can live on the same site: the name says whose this is.
const MINE = `pocket-ledger-app:${HOME.pathname}:`;
const CACHE = `${MINE}${VERSION}:${BUILD}`;
// Versions up to December 2026 named their cache by version alone, and mixed newer files into it while running.
const isEarly = (name) => /^pocket-ledger-(?!app:)/.test(name);

// Fetches what isn't there yet. Past the browser's own cache, which may still hold a file of the version before.
async function fill() {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([file, integrity]) => {
    if (await cache.match(file)) return;
    const res = await fetch(new Request(new URL(file, HOME), { cache: 'reload', integrity }));
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    await cache.put(file, res);
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await fill();
    // Those early versions can't be left running next to this one. Their page is a single file, already loaded whole.
    if ((await caches.keys()).some(isEarly)) await self.skipWaiting();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'pocket-ledger:use-now') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => isEarly(name) || (name.startsWith(MINE) && name !== CACHE));
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// The app's own files come from the saved copy. Anything else on this site, listed or not, is left to the browser.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== HOME.origin || !url.pathname.startsWith(HOME.pathname)) return;
  const path = url.pathname.slice(HOME.pathname.length);
  const file = path === '' || path === 'index.html' ? './' : path;
  if (!Object.hasOwn(FILES, file)) return;
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(file);
    if (saved) return saved;
    // The browser cleared the copy: use the network, and put the copy back while there is one.
    event.waitUntil(fill().catch(() => {}));
    return fetch(request);
  })());
});
