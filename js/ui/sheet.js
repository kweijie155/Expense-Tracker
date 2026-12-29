// The sheet that holds every form: opening, closing, dragging, Back, and the keyboard.
import { state } from '../state.js';
import { cover } from './cover.js';
import { els, mqReduce, mqSheetCard } from './dom.js';
import { coin } from './icons.js';
import { draw, play, pop, slide, stop } from './motion.js';
import { render } from './redraw.js';

// An open sheet adds one step to the browser history, so Back (or an edge swipe) closes the sheet
// instead of leaving the app. Closing it any other way takes that step back out again.
let sheetReturn = null;
let sheetCloseTimer = 0;
let sheetPushed = false;
export const sheetIsOpen = () => !els.sheet.hidden && !els.sheet.classList.contains('is-closing');
const onSheetEntry = () => Boolean(history.state && history.state.plSheet);
// The tile next to the title, what the sheet is about, changing while it is open: the new one draws itself.
export function sheetIcon(name) {
  const was = els.sheetIcon.firstElementChild;
  if (was && was.dataset.of === name) return;
  land();
  els.sheetIcon.replaceChildren(coin(name));
  pop(els.sheetIcon, 0.8);
  draw(els.sheetIcon, { ms: 420 });
}
// The tile of the row that was tapped goes along: a copy of it flies up to the title on the sheet's own curve, so both
// get there together. Not onto a card in the middle of a wide screen, which doesn't come from anywhere.
const RISE = 420; // as in styles/sheet.css
let flying = null;
function fly(from) {
  if (!from || mqReduce.matches || mqSheetCard.matches) return false;
  const a = from.getBoundingClientRect();
  const b = els.sheetIcon.getBoundingClientRect();
  const up = new DOMMatrixReadOnly(getComputedStyle(els.sheetPanel).transform).m42; // how far it still has to rise
  const copy = from.cloneNode(true);
  copy.classList.add('is-flying');
  copy.style.left = `${a.left}px`;
  copy.style.top = `${a.top}px`;
  document.body.append(copy);
  const there = `translate(${(b.left - a.left).toFixed(1)}px, ${(b.top - up - a.top).toFixed(1)}px)`;
  if (!play(copy, [{ transform: 'none' }, { transform: there }], { ms: RISE, ease: 'ease-sheet', kind: 'fly', fill: 'both', after: () => copy.remove() })) {
    copy.remove();
    return false;
  }
  flying = [copy, from, els.sheetIcon];
  // One tile, not three: the row's own and the one next to the title wait until it is there.
  for (const el of flying.slice(1)) play(el, [{ opacity: 0 }, { opacity: 0 }], { ms: RISE, kind: 'fly' });
  return true;
}
function land() {
  if (!flying) return;
  flying[0].remove();
  for (const el of flying) stop(el, 'fly');
  flying = null;
}
// from: the tile of the row that was tapped, when it shows what the sheet's does.
export function openSheet(form, title, focusEl, icon, from = null) {
  if (!sheetIsOpen()) {
    clearTimeout(sheetCloseTimer);
    els.sheet.classList.remove('is-closing');
    sheetReturn = whereFrom(document.activeElement);
    cover('sheet', true);
    if (!sheetPushed) {
      try {
        history.pushState({ plSheet: true }, '');
        sheetPushed = true;
      } catch (err) {}
    }
  }
  const already = sheetIsOpen() && form.hidden;
  const fresh = els.sheet.hidden;
  for (const f of els.sheet.querySelectorAll('.sheet-form')) f.hidden = f !== form;
  els.sheetTitle.textContent = title;
  els.sheet.hidden = false;
  els.sheetIcon.replaceChildren(coin(icon));
  // It rises by a transition, from wherever it is: one that was on its way out turns round.
  if (!els.sheet.classList.contains('is-open')) void els.sheetPanel.offsetWidth;
  land();
  if (!fresh || !fly(from)) draw(els.sheetIcon, { ms: 420, delay: 140 });
  letGo();
  els.sheet.classList.add('is-open');
  if (already) slide(form, 1); // the next step of the same thing
  // What is in it follows, one part a little later than the other. It can all be used from the first moment.
  else if (fresh) [...form.children].filter((el) => !el.hidden && !el.matches('.is-pinned')).slice(0, 9).forEach((el, i) => play(el, [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { ms: 420, delay: 60 + i * 32, kind: 'rise', sure: true }));
  els.sheetPanel.scrollTop = 0;
  document.body.classList.add('sheet-open');
  fitKeyboard();
  requestAnimationFrame(() => (focusEl || els.sheetTitle).focus({ preventScroll: true }));
}
// Where to go back to. Saving redraws the lists, so the row that opened the sheet is found again by what it stands for.
function whereFrom(el) {
  if (!el || el === document.body) return null;
  const data = [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  const box = el.parentElement.closest('[id]');
  return { el, find: el.id ? `#${CSS.escape(el.id)}` : data && `${box ? `#${CSS.escape(box.id)} ` : ''}${el.localName}${data}`, card: el.closest('section') };
}
const shows = (el) => Boolean(el) && document.contains(el) && el.getClientRects().length > 0;
function goBack(from) {
  // Something else has the focus already, or another sheet took over.
  if (sheetIsOpen() || !(document.activeElement === document.body || els.sheet.contains(document.activeElement))) return;
  let to = [from && from.el, from && from.find && document.querySelector(from.find)].find(shows);
  if (!to) {
    // It is gone (a deleted entry, an offer that was taken): the title of the card it was in, or of the page.
    const title = from && from.card && from.card.querySelector('h2');
    to = shows(title) ? title : els.todayTitle;
    if (!to.hasAttribute('tabindex')) to.tabIndex = -1;
  }
  to.focus({ preventScroll: true });
}
// Run when a sheet closes, for forms that need to tidy up.
const closeHooks = [];
export const onSheetClose = (fn) => closeHooks.push(fn);
export function closeSheet(opts = {}) {
  if (!sheetIsOpen()) return;
  document.body.classList.remove('sheet-open');
  state.editingId = null;
  state.editingBillId = null;
  for (const fn of closeHooks) fn();
  if (!opts.fromHistory && sheetPushed && onSheetEntry()) history.back();
  sheetPushed = false;
  // Out faster than in, from where it is, and by a flick as fast as the finger (a fade where motion is reduced).
  const ms = mqReduce.matches ? 120 : opts.ms || 240;
  els.sheet.style.setProperty('--out', `${ms}ms`);
  drag = null;
  land();
  letGo();
  els.sheet.classList.add('is-closing');
  els.sheet.classList.remove('is-open');
  clearTimeout(sheetCloseTimer);
  sheetCloseTimer = setTimeout(() => {
    els.sheet.hidden = true;
    els.sheet.classList.remove('is-closing');
  }, ms);
  cover('sheet', false);
  const from = sheetReturn;
  sheetReturn = null;
  queueMicrotask(() => goBack(from)); // once whoever closed it has redrawn the page
}
// No longer in the hand: the panel and the shade go on from where they were held.
function letGo() {
  if (els.sheet.classList.contains('is-held')) void els.sheetPanel.offsetWidth;
  els.sheet.classList.remove('is-held');
  els.sheetPanel.style.transform = '';
  els.sheetScrim.style.opacity = '';
}
window.addEventListener('popstate', () => {
  if (sheetIsOpen() && !onSheetEntry()) {
    sheetPushed = false;
    closeSheet({ fromHistory: true });
    render();
  }
});
// The page never moves when a sheet's history step is added or taken away: the app keeps each
// tab's scroll position itself, so the browser must not restore an old one on Back.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// A reload while a sheet was open leaves its history step behind; it means nothing now.
if (onSheetEntry()) {
  try { history.replaceState(null, ''); } catch (err) {}
}

// Drag the handle (or anywhere on the title row) down to close, as on iOS. A short drag springs back. It can be caught
// while it is still rising, and the shade behind it lifts as it goes down.
let drag = null;
els.sheetTop.addEventListener('pointerdown', (ev) => {
  if (drag || mqSheetCard.matches || ev.button > 0 || !sheetIsOpen() || ev.target.closest('button, a, input, select, textarea')) return;
  const at = new DOMMatrixReadOnly(getComputedStyle(els.sheetPanel).transform).m42;
  drag = { id: ev.pointerId, y0: ev.clientY - at, from: at, dy: at, tall: els.sheetPanel.offsetHeight, lastY: ev.clientY, lastT: performance.now(), v: 0 };
  try { els.sheetTop.setPointerCapture(ev.pointerId); } catch (err) {}
  land();
  els.sheet.classList.add('is-held');
  hold();
});
function hold() {
  els.sheetPanel.style.transform = `translateY(${drag.dy.toFixed(1)}px)`;
  els.sheetScrim.style.opacity = String(1 - Math.max(0, Math.min(1, drag.dy / drag.tall)));
}
els.sheetTop.addEventListener('pointermove', (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const raw = ev.clientY - drag.y0;
  drag.dy = raw >= 0 ? raw : -Math.min(24, Math.sqrt(-raw) * 2); // pulling up only gives a little
  const t = performance.now();
  if (t > drag.lastT) drag.v = (ev.clientY - drag.lastY) / (t - drag.lastT);
  drag.lastY = ev.clientY;
  drag.lastT = t;
  hold();
});
const endDrag = (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const { dy, from, tall } = drag;
  const moved = dy - from;
  // A finger that stopped before it let go isn't flicking.
  const v = performance.now() - drag.lastT > 80 ? 0 : drag.v;
  drag = null;
  // Far enough (110px), or a real flick downward: close from where the finger let go, at its speed.
  if (moved > 110 || (moved > 60 && v > 0.5)) {
    closeSheet({ ms: Math.round(Math.max(130, Math.min(240, v > 0 ? (tall - dy) / v : 240))) });
    render();
  } else letGo();
};
els.sheetTop.addEventListener('pointerup', endDrag);
els.sheetTop.addEventListener('pointercancel', endDrag);

// iOS lays the keyboard over the page, so a phone sheet is fitted to the part of the screen still
// showing (visualViewport), with its pinned buttons just above the keys.
const vv = window.visualViewport;
function fitKeyboard() {
  if (!vv || els.sheet.hidden) return;
  const zoomed = Math.abs(vv.scale - 1) > 0.01;
  const top = zoomed ? 0 : Math.max(0, vv.offsetTop);
  const bottom = zoomed ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  els.sheet.style.setProperty('--vv-top', `${Math.round(top)}px`);
  els.sheet.style.setProperty('--vv-bottom', `${Math.round(bottom)}px`);
}
if (vv) {
  vv.addEventListener('resize', fitKeyboard);
  vv.addEventListener('scroll', fitKeyboard);
}

els.sheet.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-close]')) {
    closeSheet();
    render();
  }
});
// Tab goes round inside the sheet, whatever had the focus: the title when it opens, or nothing at all once the button
// that was tapped has gone.
const TABBABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
function stops() {
  return [...els.sheetPanel.querySelectorAll(TABBABLE)].filter((el) => {
    if (el.disabled || !el.getClientRects().length) return false;
    if (el.type !== 'radio' || el.checked) return true;
    // Tab reaches one radio button of a group: the picked one, or the first when none is.
    const group = [...els.sheetPanel.querySelectorAll('input[type="radio"]')].filter((r) => r.name === el.name);
    return !group.some((r) => r.checked) && group[0] === el;
  });
}
document.addEventListener('keydown', (ev) => {
  if (!sheetIsOpen() || els.sheet.inert) return;
  if (ev.key === 'Escape') {
    ev.preventDefault();
    closeSheet();
    render();
    return;
  }
  if (ev.key !== 'Tab') return;
  const list = stops();
  if (!list.length) return;
  const at = list.indexOf(document.activeElement);
  const inside = els.sheetPanel.contains(document.activeElement);
  if (ev.shiftKey ? at === 0 || !inside || document.activeElement === els.sheetTitle : at === list.length - 1 || !inside) {
    ev.preventDefault();
    list[ev.shiftKey ? list.length - 1 : 0].focus();
  }
});
