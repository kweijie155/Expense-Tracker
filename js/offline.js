// Working offline, noticing a new version, and asking the phone to keep this data.

// Works offline once opened, looks for a new version on every open and every return to the app,
// and asks the phone to keep this app's data even when storage runs low.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  let controlled = Boolean(sw.controller);
  const check = () => sw.getRegistration().then((r) => r && r.update()).catch(() => {});
  addEventListener('load', () => sw.register('sw.js').then(check, () => {}));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  // A new version has taken over. The app offers a reload; the very first install is not an update.
  sw.addEventListener('controllerchange', () => {
    if (controlled) dispatchEvent(new CustomEvent('pocket-ledger:update'));
    controlled = true;
  });
}
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
