// Pocket Ledger: starts the app. Everything else is imported from here.
import { plural } from './domain/text.js';
import { applySortOther, LEDGER_KEYS, loadState, onSaved, persist, refresh, restoreCats, saveAgain, saving } from './storage/ledger.js';
import { loadPrefs, prefs } from './storage/prefs.js';
import { state } from './state.js';
import { startLock } from './security/app-lock.js';
import { els, mqNarrow } from './ui/dom.js';
import { glide } from './ui/motion.js';
import { arrive, entrance, opened, resumed } from './ui/opening.js';
import { drawFooter } from './ui/footer.js';
import { syncSymbols } from './ui/forms.js';
import { render, setPainters } from './ui/redraw.js';
import { checkToday, drawReview, drawScreen } from './ui/screen.js';
import { disarmClear } from './ui/settings-form.js';
import { closeSheet, onSheetClose, sheetIsOpen } from './ui/sheet.js';
import { renderSheet, startSync, sync, SYNC_KEYS } from './ui/sync-panel.js';
import { toast } from './ui/toast.js';
import { chartHide, renderChart } from './charts/month-chart.js';
import { renderSofar, sofar } from './charts/so-far.js';
import { onUpdate, updateReady, useUpdate } from './offline.js';

// Whatever a redraw moves slides to its new place.
setPainters({ screen: () => glide(drawScreen), review: () => glide(drawReview), footer: drawFooter });
onSaved(() => sync.soon());
onSheetClose(disarmClear);

// iPhones only show a button as pressed (:active) on a page that listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

document.addEventListener('pointerdown', (ev) => {
  if (chartHide && !els.chart.contains(ev.target)) chartHide();
  if (sofar.hide && !els.sofarChart.contains(ev.target)) sofar.hide();
}, { passive: true });

// Once the page scrolls, the strip behind the status bar fades in so the clock stays readable.
let scrolledShown = false;
window.addEventListener('scroll', () => {
  const on = window.scrollY > 8;
  if (on === scrolledShown) return;
  scrolledShown = on;
  document.body.classList.toggle('is-scrolled', on);
}, { passive: true });
mqNarrow.addEventListener('change', render);

// Another tab changed the saved data: reload it.
window.addEventListener('storage', (ev) => {
  if (SYNC_KEYS.includes(ev.key)) return sync.reload();
  if (ev.key !== null && !LEDGER_KEYS.includes(ev.key)) return undefined;
  refresh();
  if (state.editingId && !state.expenses.some((e) => e.id === state.editingId)) closeSheet();
  syncSymbols();
  render();
  return undefined;
});

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (!saving.durable && saveAgain()) render();
    checkToday();
    if (updateWaits || updateReady()) offerUpdate();
  }
  // Back after a while counts as opening the app again, so the rings and the chart on Today draw once more.
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 5 * 60000) opened();
  else resumed();
});
window.addEventListener('pageshow', checkToday);
window.addEventListener('focus', checkToday);
setInterval(() => {
  if (!document.hidden) checkToday();
}, 60000);

// A new version is offered when there is nothing a reload could lose: no open form, and nothing that isn't saved yet.
let updateWaits = false;
function offerUpdate() {
  updateWaits = true;
  if (sheetIsOpen() || (!saving.durable && !state.recovery)) return;
  updateWaits = false;
  toast('Update ready.', { label: 'Reload', run: useUpdate }, 20000);
}
onUpdate(offerUpdate);
onSheetClose(() => { if (updateWaits) setTimeout(() => { if (updateWaits) offerUpdate(); }, 4000); }); // after what closing had to say

startSync();

let resizeFrame = 0;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    renderChart();
    renderSofar();
  });
});

entrance(document.querySelector('.topbar'), { ms: 900 }); // the mark writes itself (CSS)
startLock();

loadState();
loadPrefs();
state.catScope = prefs.catScope;
sync.load();
syncSymbols();
// Entries left in Other by an import or an older version get sorted once their description is known.
const sortedAtLoad = state.examples ? [] : applySortOther();
if (sortedAtLoad.length) persist();
render();
if (sortedAtLoad.length) {
  toast(`Sorted ${plural(sortedAtLoad.length, 'entry', 'entries')} out of Other.`, {
    label: 'Undo',
    run: () => {
      restoreCats(sortedAtLoad, true);
      persist();
      render();
      toast('Kept in Other.');
    },
  });
}
renderSheet();
// Changes made just before the app last closed go out now.
setTimeout(() => sync.wake(), 1500);
requestAnimationFrame(() => {
  document.body.classList.add('ready'); // from here on things move
  arrive();
});
opened();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderChart());
