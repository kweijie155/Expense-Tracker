// Working offline, noticing a new version, and asking the phone to keep this data.
// A new version is fetched on opening and on every return to the app. It then waits: nothing reloads by itself, so a
// half-filled form is never lost.
const sw = navigator.serviceWorker;
let reg = null;
let asked = false;
let tell = () => {};

// fn runs when a new version is ready to be used.
export const onUpdate = (fn) => { tell = fn; };
export const updateReady = () => Boolean(reg && reg.waiting && sw.controller);
// The owner said so: switch to the new version, then open it.
export function useUpdate() {
  if (!updateReady()) return location.reload();
  asked = true;
  reg.waiting.postMessage('pocket-ledger:use-now');
  setTimeout(() => location.reload(), 4000); // in case the change is never announced
  return undefined;
}

if (sw) {
  let controlled = Boolean(sw.controller);
  const check = () => reg && reg.update().catch(() => {});
  const watch = (worker) => worker && worker.addEventListener('statechange', () => { if (worker.state === 'installed' && updateReady()) tell(); });
  addEventListener('load', async () => {
    try {
      reg = await sw.register('sw.js');
    } catch (err) {}
    if (!reg) return;
    reg.addEventListener('updatefound', () => watch(reg.installing));
    watch(reg.installing);
    if (updateReady()) tell();
    check();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  sw.addEventListener('controllerchange', () => {
    if (asked) location.reload();
    else if (controlled) tell(); // another window switched; the very first install is not an update
    controlled = true;
  });
}
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
