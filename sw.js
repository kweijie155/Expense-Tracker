// Pocket Ledger offline support. Your entries live in this phone's storage, never in this file or online.
//
// Each version keeps its own complete copy of the app, and a copy never changes: every file is checked against its
// fingerprint, and a version that can't be fetched whole isn't used. A new version waits until the app is closed or
// Reload is tapped, so a window that is open never gets files from another version.

// Written by scripts/stamp.mjs.
// stamp:start
const VERSION = 'pocket-ledger-motion-2026-12-23';
const BUILD = '3c6b94a9';
const FILES = {
  './': 'sha256-wRXevXsNTW+nURo1eetiOK20MjC0ob+SILE3nvV+YuE=',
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
  'js/charts/donut.js': 'sha256-+tsfpzRhlsd0dYtvzP66ckg7TDP7wgrkjzqmsHwsSEQ=',
  'js/charts/month-chart.js': 'sha256-yxeYezR8+eqWwKOrp6fgcIuScmmusTmnH1w10Nx+CDk=',
  'js/charts/so-far.js': 'sha256-1jEnLhfv3kT0RT0IFMacbGf4wEi75dKJvsYVKYxYDQ8=',
  'js/domain/backup.js': 'sha256-vzkbaztDIZXbvrSdANVMhNIBnp9Q1Ydwq5+B4rcS2rQ=',
  'js/domain/bills.js': 'sha256-QScIyT+XuAyUuUJuZxSHcTtZxj32u9ypQp027pZFYUY=',
  'js/domain/categories.js': 'sha256-s59gfiOgIwxZtFaEwyB8uUBvTZUmYaMMEaCiPQkY6/E=',
  'js/domain/categorize.js': 'sha256-FE/04kY+mmheR/g0fQA9Ug2DFYtVvn8k+rs9Sr8fJ+w=',
  'js/domain/chart-math.js': 'sha256-vZbEHoHkrI1bCE2Naft1Wi3fWyqePPxQC5uikI0skpo=',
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
  'js/ui/bill-form.js': 'sha256-H7N3g7w11iP7c37mq2oYAK1eFYWq7avxChUOZQdN6I4=',
  'js/ui/bills-card.js': 'sha256-isQi+YqHoOjMpzoHBICc5juaTCLcDmN4zHMnnNK+YaU=',
  'js/ui/calendar.js': 'sha256-tTrFjgxQcQrRlUz1CvpusIoI0Dlfd4NWyOZBgk52Fo4=',
  'js/ui/category-card.js': 'sha256-6UMF8reUVwzR9dQ227mKR/8pGY+FSB0OKzFBDiz9Mtw=',
  'js/ui/cover.js': 'sha256-vl0dsevX6ripM81+9fc8SeZ9iYqiq3MAvsJwXZlRE2g=',
  'js/ui/dom.js': 'sha256-V9xuxbXOTl8FHkh+ryvIT/7N2ixsDKhOHIPqFPMI6fU=',
  'js/ui/entries.js': 'sha256-IeouO7L1xvO7OiqKBFNW2QNEYB2gko2U3QR5mriTyBw=',
  'js/ui/entry-form.js': 'sha256-XUnhpvEN1sERvvtzyOuNa/2MCiC/95pq8rqRP+Nje/A=',
  'js/ui/export.js': 'sha256-u4LBotq0xsKVbPY8VHaH3DIIoAEM8XWUPvkpeL6fJ7k=',
  'js/ui/footer.js': 'sha256-fUQnpDHNKeSuLlLb7Pb4M5vddNOa5eQN2S65WfC05FI=',
  'js/ui/format.js': 'sha256-8QSVFB+yJTqDGX7Dx2uaMdgUV2X2sS99L25bitRXW/s=',
  'js/ui/forms.js': 'sha256-jQZX5cfy6CI2dtuq2nG1RvhafvJ4wiwcrJAAV9XEKes=',
  'js/ui/import-csv.js': 'sha256-QqFRcAYz6KLdjHGBpfk4uqJka4v1vRzCOoJhi1PUh6o=',
  'js/ui/import.js': 'sha256-Deo9pSTse3rT4sWmBK8hhfGmVlc56cknkUJKBPW1B2g=',
  'js/ui/motion.js': 'sha256-qkMIoXWb/PhsdCFMoF/CKcO+GQy0eVE4IJxgDVZwb3c=',
  'js/ui/one-offs.js': 'sha256-PwwnqRtck+LaKQDmVJuhblzpexu7QfKinaxxlJ50/wM=',
  'js/ui/opening.js': 'sha256-MnaB/KQUQ0Cwhl3ax0SKU0cbfkWELsTPTg9MpTTbrts=',
  'js/ui/quick-add.js': 'sha256-Q7ToPKgdLbkH4lKbnCoYRC8TeFV1ScVycHDaxUbr1Yw=',
  'js/ui/recap.js': 'sha256-NMXfVQMIFETF0DlfVMP0Yu0EBEDkezc6+RabwHsi5fc=',
  'js/ui/recovery.js': 'sha256-RUXxA1sXAAoGOyA9CK0RbrHQEdBGH13/C3puwiHBhG4=',
  'js/ui/redraw.js': 'sha256-ZmxXzeni7ySgyjpTXBVIRdRpmS1UuNUu7/iNXbCR6Sk=',
  'js/ui/review-sheet.js': 'sha256-gem/+MGBq/Fk6bqPvcc/AAwMvbHsDaHDUWTUOVqUKxc=',
  'js/ui/rings.js': 'sha256-8J35sY/oyDiL/SFKvet+qOubJKevvZmBXwm+JxkMXUc=',
  'js/ui/rows.js': 'sha256-5Xrfs5LyTc2upf0f8/BazaOutrfeutaQXAlDcEj97cI=',
  'js/ui/screen.js': 'sha256-iEzZKE/DRRJ9aPHF1n+xW/EyF0WLqd0bwzpZnYh8yOw=',
  'js/ui/settings-form.js': 'sha256-lOtb4gQi5kQxGuy2/QbAsnY3YnB19PGuT6G4C0KIVoQ=',
  'js/ui/sheet.js': 'sha256-0rXfaHKEAfDzpn1oymcfHDfLZC7Wjdd0/+jtcF6vVQQ=',
  'js/ui/sync-panel.js': 'sha256-ZKWBjFi4XbkKh/vQi9WI++MGkhZD5txvgMOGLXDrs8o=',
  'js/ui/tabs.js': 'sha256-UAjfIFq8R7phFHUp7hve/RL1uV1eciDd28lT/+Yhqts=',
  'js/ui/toast.js': 'sha256-bwNPisEraj1fhXjhaHsz321YwurKCTmnJ/ioEwbCzVU=',
  'js/ui/trend.js': 'sha256-Ej29JkHAtnT+gZC3U7bo/hqOYv9Puxo4tDDJkMuAMI4=',
  'js/ui/turn.js': 'sha256-4bKEa/oZqH62CINaMvsIa7oJZvgdU4QZ8+JctKTvnKE=',
  'manifest.webmanifest': 'sha256-8inX1l48vommhwy5gTglLIT8j3FQpq5CMmeZj+3A5cE=',
  'styles/base.css': 'sha256-H8w0JSEBt9I4EVyYpgf5KMbJRsWBiR9MIVq5TwlUm34=',
  'styles/fonts.css': 'sha256-OfuCCLdZ9iQHLtwgwbBGSkIIOKfRZGan2a0Z69GD47I=',
  'styles/lock.css': 'sha256-UCsxYRyC5F6ILWcSFEfQ6zFbmfSA1IVSxQ0dSj3vcmI=',
  'styles/month.css': 'sha256-hC6ZMe9WFqUWSRqdIjKthPiFg7bErQiq3SSUF1Sk08g=',
  'styles/motion.css': 'sha256-w5fqqKL1CV+hBDo+AaK++GdR1DvipA6hkxdBNIbizj4=',
  'styles/phone.css': 'sha256-8n5+JeDLZqOFJB0XsbEoJjBQS/+MKMjz8hIasT4BGfI=',
  'styles/sheet.css': 'sha256-43GNWj+dU65plXjGp84df7FkKTwDkTHKNzPO9KmGmXI=',
  'styles/tailwind.css': 'sha256-dLKKmki12zlbEF5AVAp7Zl5jhSPsKhK3yHWjhfCuBdA=',
  'styles/today.css': 'sha256-ZktmqgxfvQZadn0mAM2gEUNvG1lYT9vV9Cu5/MBRzGw=',
  'styles/tokens.css': 'sha256-PL7bElgOs+Dn50sxCiq/kX/FfnRz9y6NFyygJ8txMZk=',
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
