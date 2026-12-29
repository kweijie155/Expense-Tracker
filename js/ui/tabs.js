// Today and Month on a phone, and the jumps between them.
import { parseISO } from '../domain/dates.js';
import { state } from '../state.js';
import { els, mqWide, smooth } from './dom.js';
import { draw, play, slide } from './motion.js';
import { render } from './redraw.js';
import { sheetIsOpen } from './sheet.js';
import { renderChart } from '../charts/month-chart.js';
import { renderSofar, sofarMove } from '../charts/so-far.js';

// One category's entries for a month (this month unless told otherwise), on the Month tab.
function showCategory(cat, view = null) {
  const t = parseISO(state.today);
  state.view = view || { y: t.getFullYear(), m: t.getMonth() + 1 };
  state.filter = cat;
  render();
  showEntries(setTab('month', { keepScroll: true }) ? 'auto' : smooth());
}
export function showEntries(behavior = smooth()) {
  els.ledgerCard.scrollIntoView({ behavior, block: 'start' });
}

// Each tab keeps its own scroll position. Tabs don't add history: Back is for sheets.
const tabScroll = { today: 0, month: 0 };
// Returns true when a phone moved to another tab, i.e. the screen changed.
export function setTab(tab, opts = {}) {
  const changed = tab !== state.tab;
  if (changed) tabScroll[state.tab] = window.scrollY;
  state.tab = tab;
  document.body.dataset.tab = tab;
  for (const b of [els.tabToday, els.tabMonth]) {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if (!changed) return false;
  // Drawn while hidden, a chart had no width to fit.
  if (tab === 'month') renderChart();
  else renderSofar();
  if (mqWide.matches) return false;
  if (!opts.keepScroll) window.scrollTo(0, tabScroll[tab]);
  // Today lies to the left of Month. + has no time for this: the log field is there at once.
  if (!opts.still) slide(tab === 'month' ? els.monthPanel : els.todayPanel, tab === 'month' ? 1 : -1);
  return true;
}
// + in the tab bar: straight to the log field, keyboard up (the focus stays inside the tap).
function goLog() {
  setTab('today', { keepScroll: true, still: true });
  play(els.tabLog.querySelector('svg'), [{ transform: 'rotate(-90deg)' }, { transform: 'none' }], { ms: 420, ease: 'spring' });
  window.scrollTo(0, 0);
  els.quickInput.focus({ preventScroll: true });
}

els.sofarRise.addEventListener('click', () => {
  const mv = sofarMove(state.dash);
  // Something that has stopped has no entries this month: last month has them.
  if (mv) showCategory(mv.cat, mv.cents ? null : state.dash.prev);
});

// "/" jumps to logging from anywhere outside a text field.
document.addEventListener('keydown', (ev) => {
  if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey || sheetIsOpen()) return;
  if (ev.target.closest && ev.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  ev.preventDefault();
  const moved = setTab('today', { keepScroll: true, still: true });
  els.quickInput.focus();
  els.quickInput.scrollIntoView({ behavior: moved ? 'auto' : smooth(), block: 'center' });
});

for (const b of [els.tabToday, els.tabMonth]) {
  b.addEventListener('click', () => {
    // Tapping the tab you are on goes back to its top, as in iOS.
    if (state.tab === b.dataset.tab) window.scrollTo({ top: 0, behavior: smooth() });
    else {
      setTab(b.dataset.tab);
      draw(b.querySelector('svg'), { ms: 460, gap: 45 }); // Today's arc sweeps, Month's bars grow
    }
  });
}
els.tabLog.addEventListener('click', goLog);
els.monthEmptyLog.addEventListener('click', goLog);
