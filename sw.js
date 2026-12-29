// Pocket Ledger offline support. Your entries live in this phone's storage, never in this file or online.
//
// Each version keeps its own complete copy of the app, and a copy never changes: every file is checked against its
// fingerprint, and a version that can't be fetched whole isn't used. A new version waits until the app is closed or
// Reload is tapped, so a window that is open never gets files from another version.

// Written by scripts/stamp.mjs.
// stamp:start
const VERSION = 'pocket-ledger-motion-2026-12-23';
const BUILD = '0d4c6083';
const FILES = {
  './': 'sha256-EmjB5YuDtwvdhj6FRkkpItUWQgJz1aZXipZk+X6C6So=',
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
  'js/app.js': 'sha256-0LAak2phe/45W62IMEdt3ZRbGH2Ro9mI+gwPezs3V7Y=',
  'js/charts/donut.js': 'sha256-IUjKBxaKUyUtDZvLHugihEUI2CTZ/PAKxRBJ6i9sIAU=',
  'js/charts/month-chart.js': 'sha256-G2ItG+S23IfO4FFIFM/spIcA6InicIhHRBZRhvKCCYc=',
  'js/charts/morph.js': 'sha256-iHzbRUuf18/ihuia306XgkDOmHtLB/vCfDrHZRJSGX8=',
  'js/charts/so-far.js': 'sha256-rfLVacYvJvlEWV7nR48v/86/Xfqgwqt3iYCTjWVE06Q=',
  'js/domain/backup.js': 'sha256-vzkbaztDIZXbvrSdANVMhNIBnp9Q1Ydwq5+B4rcS2rQ=',
  'js/domain/bills.js': 'sha256-QScIyT+XuAyUuUJuZxSHcTtZxj32u9ypQp027pZFYUY=',
  'js/domain/categories.js': 'sha256-s59gfiOgIwxZtFaEwyB8uUBvTZUmYaMMEaCiPQkY6/E=',
  'js/domain/categorize.js': 'sha256-FE/04kY+mmheR/g0fQA9Ug2DFYtVvn8k+rs9Sr8fJ+w=',
  'js/domain/chart-math.js': 'sha256-pF+nDrWuplHCepTRAONeM0HzbKtvIEZaLkqIhPY5MkA=',
  'js/domain/csv.js': 'sha256-amKdnR2z17YmfoXPSrd71C+bjtD6NAf5xJF2niZBUUw=',
  'js/domain/dates.js': 'sha256-E1JUBgyzwkMMLxgYaBX46Y3yT+Y0sfoYFpTlhIXWJIg=',
  'js/domain/examples.js': 'sha256-0AKA1Xu7WqU5x7Qq4C8L3I3eTkj3lDt2fMdz3lReMho=',
  'js/domain/ids.js': 'sha256-2vJqsfDCcS1qchvNtyskmcy6sE77gbRAKjwkdK+wDSk=',
  'js/domain/insights.js': 'sha256-DkiY1vq/2HQg9Jhxl53BpTCsN7i0XFerQUAtiDDgxb0=',
  'js/domain/money.js': 'sha256-9YE6FiQX4pM8a3jdozK43ISW+autyihWEniwQBXchik=',
  'js/domain/quick-entry.js': 'sha256-wfpfg8Yu/3xgN71OcLkJZVULD7TCLar8D85v+NEd9xM=',
  'js/domain/records.js': 'sha256-4EeDqvKGHbvQ1wFlG/Q4l/rCov+daMF3QM89CzeJyO8=',
  'js/domain/statement.js': 'sha256-yNpMDzXfBG7fTcPtj/wx8DL3tnL166Alk+sIMmk8mN4=',
  'js/domain/text.js': 'sha256-raI4drSkZzGnt32Yu+ZjvXroKw00IG/DcIIVogZIcWY=',
  'js/domain/vocabulary.js': 'sha256-P0OPvH7kW3T/ybjGMAgFtp9R3Wa9qd8gzqCErXBNMJI=',
  'js/offline.js': 'sha256-V+JgKZ3VrmF3shP/uLZokLHAlbeL5U9n7Ec65ik+doU=',
  'js/security/app-lock.js': 'sha256-fuCItNzySG2i/WoFNJVu9fuoSuGM8eu+gzdCdgRK0nk=',
  'js/security/passkey.js': 'sha256-3wEb+zQrLuzpta8QSCL+kCvy2IoIiZx5pxZVvmCxDnc=',
  'js/security/pin.js': 'sha256-UWFv1nTsBh9OIwTjjEW0WnnC4gtCuZvTDNSUns49CPo=',
  'js/state.js': 'sha256-xxHxAN+FV83JHQpQPvyjEwL17aUjpgvl3012tAmgAfs=',
  'js/storage/browser-storage.js': 'sha256-XNDVu/UfD0vZyIb/lZvIOsDk5nvpk8vueBqULN3G114=',
  'js/storage/ledger.js': 'sha256-RBRvmplJY6I5j/LguzpRhK5YRM3tgDhyrJ2c4FQgMFI=',
  'js/storage/prefs.js': 'sha256-0S9Ha857Duz/zQ2ssOacN+jhxcCekREJw9LtH8xvYTM=',
  'js/storage/store.js': 'sha256-RHyMvhCJG0QUiQAd+hCqDj/hf4RXgx8PoGH/v7oADOk=',
  'js/sync/engine.js': 'sha256-q4mtJ02/5bBKVm5Y7smrhUUh7VXzwAuOsDmVqmlGjNY=',
  'js/sync/sheets-client.js': 'sha256-PdiY9qYev6v7wLka5QWT/gN7gCb7dJwKIptpFOMs6e0=',
  'js/ui/bill-form.js': 'sha256-U07lQdqOLV6rgCAO8BIGY4VVsywEWF2RgbZFFGdibo4=',
  'js/ui/bills-card.js': 'sha256-+XEej97ciYmSS1YelKLRm/pjNkQc6AKRkowGJ0zMEAI=',
  'js/ui/calendar.js': 'sha256-tTrFjgxQcQrRlUz1CvpusIoI0Dlfd4NWyOZBgk52Fo4=',
  'js/ui/category-card.js': 'sha256-qyTYt26UAlDkK7g9s7yYRrt9o1hvBxD92LL4CdrzAVU=',
  'js/ui/cover.js': 'sha256-vl0dsevX6ripM81+9fc8SeZ9iYqiq3MAvsJwXZlRE2g=',
  'js/ui/day-scale.js': 'sha256-DdB7JjCLvCYS+5XRe9YTykSqJ1Zee7V9pHW/8YjmYqw=',
  'js/ui/dom.js': 'sha256-LWvaSDTsr/SdAI5GewgjPVDaevVZkl6UKxUllaCkYdI=',
  'js/ui/entries.js': 'sha256-IeouO7L1xvO7OiqKBFNW2QNEYB2gko2U3QR5mriTyBw=',
  'js/ui/entry-form.js': 'sha256-4/+u8tTSpbC9ig/IN0z+T1mLjgGxazE7LoL/fPvXMjI=',
  'js/ui/export.js': 'sha256-8rsaHNQFusjVBhM6DwtHWXYe4WiwMBu5Rc+U4+zjCtA=',
  'js/ui/footer.js': 'sha256-fUQnpDHNKeSuLlLb7Pb4M5vddNOa5eQN2S65WfC05FI=',
  'js/ui/format.js': 'sha256-8QSVFB+yJTqDGX7Dx2uaMdgUV2X2sS99L25bitRXW/s=',
  'js/ui/forms.js': 'sha256-jQZX5cfy6CI2dtuq2nG1RvhafvJ4wiwcrJAAV9XEKes=',
  'js/ui/icons.js': 'sha256-NSnXbYp7HBUBjdx/LM9WD6oZYq3T8ySFgQjwSBiG4Pg=',
  'js/ui/import-csv.js': 'sha256-QqFRcAYz6KLdjHGBpfk4uqJka4v1vRzCOoJhi1PUh6o=',
  'js/ui/import.js': 'sha256-AB38btgdxoKSsGPXdXks0RrMn+bRgPWudtOvYZwp+Vs=',
  'js/ui/motion.js': 'sha256-PqKHbKdJ17yOj98SBbh9ybB06O4OJGcY+iKtkXnEJSU=',
  'js/ui/one-offs.js': 'sha256-PwwnqRtck+LaKQDmVJuhblzpexu7QfKinaxxlJ50/wM=',
  'js/ui/opening.js': 'sha256-MnaB/KQUQ0Cwhl3ax0SKU0cbfkWELsTPTg9MpTTbrts=',
  'js/ui/quick-add.js': 'sha256-Y08BYnQ8wGXPIlNMm8o4ww9XavM/O2soK0OndJFJuhI=',
  'js/ui/recap.js': 'sha256-D3pAziBB6KLncYHJ59G5nE4i5SHQAkndIE03Kd9vACE=',
  'js/ui/recovery.js': 'sha256-RUXxA1sXAAoGOyA9CK0RbrHQEdBGH13/C3puwiHBhG4=',
  'js/ui/redraw.js': 'sha256-ZmxXzeni7ySgyjpTXBVIRdRpmS1UuNUu7/iNXbCR6Sk=',
  'js/ui/review-sheet.js': 'sha256-OoZQtbdkNioN5CbcZ4MYMX7Uhy9nKtr5A4a44UuPg3o=',
  'js/ui/rings.js': 'sha256-3Pkz9GJrd/bj4nct32xdj2PgZs3l4Y0GuDzPrkpPBmE=',
  'js/ui/rows.js': 'sha256-mQU8sHF5j3+UkIFshfYU1PONpVsZKFg08VmhzQUtDJo=',
  'js/ui/screen.js': 'sha256-66srGhVOg7NrpYfbBy+FIqeK/7NZ4YJQrMZivH550Sg=',
  'js/ui/settings-form.js': 'sha256-J3iHZpoGRJi2/9OkVxfZHguXtjLWkaRG5Oe61Y27Jig=',
  'js/ui/sheet.js': 'sha256-P8+61Ex1/G9mt4MdA0J7hetS+mH2rYapkYcDd5urNkY=',
  'js/ui/sync-panel.js': 'sha256-NQjERA9BIweIUP3Q0i48kD/tRSIvZfQk44Ho6LIezow=',
  'js/ui/tabs.js': 'sha256-UAjfIFq8R7phFHUp7hve/RL1uV1eciDd28lT/+Yhqts=',
  'js/ui/toast.js': 'sha256-bwNPisEraj1fhXjhaHsz321YwurKCTmnJ/ioEwbCzVU=',
  'js/ui/trend.js': 'sha256-Ej29JkHAtnT+gZC3U7bo/hqOYv9Puxo4tDDJkMuAMI4=',
  'js/ui/turn.js': 'sha256-ZY/pdhwpyiPdy8us2qOy1/lbrks8vyi4xoqstyJ/zNE=',
  'manifest.webmanifest': 'sha256-ADV/KWMPoO0x7IROeH8rcdhLB67gTv9sY6tyZHhq5Xo=',
  'styles/base.css': 'sha256-o+fJi76BdVzxTCsL2b/jO9HinMZ9YfrL+EaRsCsU57w=',
  'styles/fonts.css': 'sha256-OfuCCLdZ9iQHLtwgwbBGSkIIOKfRZGan2a0Z69GD47I=',
  'styles/lock.css': 'sha256-UjJkHJIdism/Z8nzYQki4U3JcD4kdS/05/r9Rq36Nrw=',
  'styles/month.css': 'sha256-CG469g7KQdXLoGSbEgKiVvPlqGj4TVryrctR+/C56pU=',
  'styles/motion.css': 'sha256-w5fqqKL1CV+hBDo+AaK++GdR1DvipA6hkxdBNIbizj4=',
  'styles/phone.css': 'sha256-riBrNwTfcSp0p+9L6VPST2OJf9mJhvAtlMWbXoejF7c=',
  'styles/sheet.css': 'sha256-T32j8Ck+KB8vgSQrixP4AMDg40aVwyPTiVpaOamG3bk=',
  'styles/tailwind.css': 'sha256-dLKKmki12zlbEF5AVAp7Zl5jhSPsKhK3yHWjhfCuBdA=',
  'styles/today.css': 'sha256-dblIKiZeFUEi29i91KbI3OBaKeWdtwCZc95vne3nWbo=',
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
