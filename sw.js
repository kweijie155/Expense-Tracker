// Pocket Ledger offline support. Your entries live in this phone's storage, never in this file or online.
//
// Each version keeps its own complete copy of the app, and a copy never changes: every file is checked against its
// fingerprint, and a version that can't be fetched whole isn't used. A new version waits until the app is closed or
// Reload is tapped, so a window that is open never gets files from another version.

// Written by scripts/stamp.mjs.
// stamp:start
const VERSION = 'pocket-ledger-ring-percent-2026-12-22';
const BUILD = '13b2e906';
const FILES = {
  './': 'sha256-WYrzfoXNGV/xm+itW55XQrg0rWBwqYZkMsF5q3/t+M0=',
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
  'js/app.js': 'sha256-y7weqkSZBS0u4j5zVCw/5ZoEut3Own0yqUiMI0EbOOI=',
  'js/charts/donut.js': 'sha256-lFLcaR9Uexm47oh08FuuvYxShc+CQ2I71tVtoNT806A=',
  'js/charts/month-chart.js': 'sha256-J6pcyZL24oDsWWdpTirCbnkzKsqzMZ7g94y+9ITl8V0=',
  'js/charts/so-far.js': 'sha256-fbWlNrW3U5ImiNE8oVD6Luf+rl51vk0n9Pdw9vbjuRY=',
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
  'js/security/app-lock.js': 'sha256-Rb/y3yODXEBvhyOvAF5f8i9Z24aXEkLoZnzkHGBxiGE=',
  'js/security/passkey.js': 'sha256-3wEb+zQrLuzpta8QSCL+kCvy2IoIiZx5pxZVvmCxDnc=',
  'js/security/pin.js': 'sha256-UWFv1nTsBh9OIwTjjEW0WnnC4gtCuZvTDNSUns49CPo=',
  'js/state.js': 'sha256-xxHxAN+FV83JHQpQPvyjEwL17aUjpgvl3012tAmgAfs=',
  'js/storage/browser-storage.js': 'sha256-XNDVu/UfD0vZyIb/lZvIOsDk5nvpk8vueBqULN3G114=',
  'js/storage/ledger.js': 'sha256-RBRvmplJY6I5j/LguzpRhK5YRM3tgDhyrJ2c4FQgMFI=',
  'js/storage/prefs.js': 'sha256-0S9Ha857Duz/zQ2ssOacN+jhxcCekREJw9LtH8xvYTM=',
  'js/storage/store.js': 'sha256-RHyMvhCJG0QUiQAd+hCqDj/hf4RXgx8PoGH/v7oADOk=',
  'js/sync/engine.js': 'sha256-q4mtJ02/5bBKVm5Y7smrhUUh7VXzwAuOsDmVqmlGjNY=',
  'js/sync/sheets-client.js': 'sha256-PdiY9qYev6v7wLka5QWT/gN7gCb7dJwKIptpFOMs6e0=',
  'js/ui/bill-form.js': 'sha256-ttcU0+ryHm5Wxw2U34E8xR9mNOsuequEKOjoQchBI5w=',
  'js/ui/bills-card.js': 'sha256-us4VXDuMU/V7Gz2q3ur6mlthFfRu7kH36JIdmNaOjzU=',
  'js/ui/calendar.js': 'sha256-TWFVSzhHW1BoWQfBUS6hP75YxSzJlF+2UviV/uCdIo4=',
  'js/ui/category-card.js': 'sha256-E/Zgv/cCX4cI1eiQB/uoxYmYfuXPNOm6mKRxbWPBzVA=',
  'js/ui/cover.js': 'sha256-vl0dsevX6ripM81+9fc8SeZ9iYqiq3MAvsJwXZlRE2g=',
  'js/ui/dom.js': 'sha256-V9xuxbXOTl8FHkh+ryvIT/7N2ixsDKhOHIPqFPMI6fU=',
  'js/ui/entries.js': 'sha256-erwotGj4yRU35TcdB01LOcqQartxkBhhAEnV2qAJ4AA=',
  'js/ui/entry-form.js': 'sha256-pcEIPerqW4+r1Et4o6uQxwmJ0kq8bUij7CVSPgUhS0U=',
  'js/ui/export.js': 'sha256-u4LBotq0xsKVbPY8VHaH3DIIoAEM8XWUPvkpeL6fJ7k=',
  'js/ui/footer.js': 'sha256-fUQnpDHNKeSuLlLb7Pb4M5vddNOa5eQN2S65WfC05FI=',
  'js/ui/format.js': 'sha256-8QSVFB+yJTqDGX7Dx2uaMdgUV2X2sS99L25bitRXW/s=',
  'js/ui/forms.js': 'sha256-woWlCHlKus45Vn7ble4sbLW8a8ia9jnGHXe9JefNTI4=',
  'js/ui/import-csv.js': 'sha256-QqFRcAYz6KLdjHGBpfk4uqJka4v1vRzCOoJhi1PUh6o=',
  'js/ui/import.js': 'sha256-Deo9pSTse3rT4sWmBK8hhfGmVlc56cknkUJKBPW1B2g=',
  'js/ui/one-offs.js': 'sha256-8FTueIxqXL3h6i6iDNZ0YTwqZEPR//dyuMIsvh2q0oI=',
  'js/ui/opening.js': 'sha256-V/nQlou+dtt3liO9lEyv4cl5D7N7eAaBEcnhXXIIyB8=',
  'js/ui/quick-add.js': 'sha256-OC8kPWPDV4rHzjNmEg/hOL6fH3uMnxwJg33fXfMdsVA=',
  'js/ui/recap.js': 'sha256-z5bdI4UYwEuBHOesOongHoePMYs4/DLTcpycIeo0BSo=',
  'js/ui/recovery.js': 'sha256-RUXxA1sXAAoGOyA9CK0RbrHQEdBGH13/C3puwiHBhG4=',
  'js/ui/redraw.js': 'sha256-ZmxXzeni7ySgyjpTXBVIRdRpmS1UuNUu7/iNXbCR6Sk=',
  'js/ui/review-sheet.js': 'sha256-gem/+MGBq/Fk6bqPvcc/AAwMvbHsDaHDUWTUOVqUKxc=',
  'js/ui/rings.js': 'sha256-lQE0JsKWzDf61kHKojeTQ/+45a7N7BkZeWy1E57LyOU=',
  'js/ui/rows.js': 'sha256-iN6J+lbd27xpUg2c0XjDwQLRcdg13aS5aoZGL1jOT3s=',
  'js/ui/screen.js': 'sha256-l8u5nl+muKkyVb3mWA6BGy8ZELRRdBx59BPbAmMuyHk=',
  'js/ui/settings-form.js': 'sha256-lOtb4gQi5kQxGuy2/QbAsnY3YnB19PGuT6G4C0KIVoQ=',
  'js/ui/sheet.js': 'sha256-yy2eo8syaUcxVotzyYsf0X1Wu7N2dO56dMwdqoKzsA4=',
  'js/ui/sync-panel.js': 'sha256-ZKWBjFi4XbkKh/vQi9WI++MGkhZD5txvgMOGLXDrs8o=',
  'js/ui/tabs.js': 'sha256-flFJYk9cYGCgmcPgM4GWlqFS1Joq8tPCLQHOKFI3dgI=',
  'js/ui/toast.js': 'sha256-pwvlTy5ThOrouu6SZat5SpEj04uJSBux07S3XSR8GfI=',
  'js/ui/trend.js': 'sha256-Xjl1kTO2V9h3AYtz2i/hnmIA5StQa+MQV0jw3hvDCu4=',
  'manifest.webmanifest': 'sha256-8inX1l48vommhwy5gTglLIT8j3FQpq5CMmeZj+3A5cE=',
  'styles/base.css': 'sha256-tVusIWh5HeC3TqqQIYZuEnVpXwapdnPic1Rp/93F+3g=',
  'styles/fonts.css': 'sha256-OfuCCLdZ9iQHLtwgwbBGSkIIOKfRZGan2a0Z69GD47I=',
  'styles/lock.css': 'sha256-8a8S2s0ocuvwT46id/nbPdc0sAB1Umqkm1EplpXZVZk=',
  'styles/month.css': 'sha256-J+vCkLr6/526qZDtH0T/7dOTfzQu9YyLlxQGBD2sFRc=',
  'styles/motion.css': 'sha256-E6DWFEPkORcEZLimI4HgnwmjWmUriOrOrP31zN7U2U0=',
  'styles/phone.css': 'sha256-XwBeE5gtvBMMBD8vfDO6m1njAYxxGGEPXl7FpyEIwQs=',
  'styles/sheet.css': 'sha256-J2b/cvSCDjYTTZ8l6gWu6EDyT+TEnpPWcI3vyop6tDs=',
  'styles/tailwind.css': 'sha256-dLKKmki12zlbEF5AVAp7Zl5jhSPsKhK3yHWjhfCuBdA=',
  'styles/today.css': 'sha256-v8FMddEmkCfQi2HS4+fL1WS/QPTzrhlmjGXvlNiBLs4=',
  'styles/tokens.css': 'sha256-EznmvCSw/5n78ui15nhY3CWPqoaaPZNSqoTgrC5lmhE=',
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
