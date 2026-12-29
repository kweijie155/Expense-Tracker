// Movement that needs to know where things were: cards that close up, rows that change places, figures that count.
// The page is always changed first and at once. What plays afterwards only shows how it got there, so nothing here is
// ever waited for, and every piece starts from where it is now when it is interrupted. Reduced motion fades instead.
import { els, mqReduce } from './dom.js';

const root = document.documentElement;
// A curve from tokens.css, asked for once.
const curves = {};
const curve = (name) => curves[name] || (curves[name] = getComputedStyle(root).getPropertyValue(`--${name}`).trim()) || name;
const canPlay = typeof Element.prototype.animate === 'function';
const shown = (el) => Boolean(el) && el.isConnected && el.getClientRects().length > 0;
// Nobody would see it: no support, the first drawing, the app in the background, or behind the lock.
const asleep = () => !canPlay || document.hidden || root.classList.contains('is-locked') || !document.body.classList.contains('ready');
// Saving in a sheet changes the page while the sheet still covers it. What moves waits until it is on its way out.
const behindSheet = () => (els.sheet.classList.contains('is-closing') ? 150 : 0);

// One animation of a kind per element: a new one takes the place of the one still running.
const running = new WeakMap();
export function stop(el, kind = 'move') {
  const mine = running.get(el);
  if (mine && mine[kind]) mine[kind].cancel();
}
//   sure: it is known to show. For one of many: asking after each has started has the page laid out every time.
export function play(el, frames, { ms = 220, ease = 'ease-out', delay = 0, kind = 'move', fill = 'backwards', after = null, sure = false } = {}) {
  if (asleep() || !(sure || shown(el))) return null;
  let steps = frames;
  if (mqReduce.matches) {
    // Only what fades is left of it.
    if (!frames.some((f) => 'opacity' in f)) return null;
    steps = frames.map(({ opacity = 1 }) => ({ opacity }));
  }
  stop(el, kind);
  let a;
  try {
    a = el.animate(steps, { duration: mqReduce.matches ? 120 : ms, delay: mqReduce.matches ? 0 : delay, easing: curve(ease), fill });
  } catch (err) {
    return null; // a browser that doesn't know the curve or a property: it is simply there
  }
  const mine = running.get(el) || {};
  mine[kind] = a;
  running.set(el, mine);
  a.onfinish = a.oncancel = () => {
    if (mine[kind] === a) delete mine[kind];
    if (after) after();
  };
  return a;
}
// Coming in from the side it belongs to: -1 is the left, 1 the right. No further than the page's own margin (16px), or
// the page would be too wide for a moment and a phone could push it sideways.
export const slide = (el, dir, far = 16) => play(el, [{ opacity: 0, transform: `translateX(${dir * far}px)` }, { opacity: 1, transform: 'none' }], { ms: 240, kind: 'slide' });
export const rise = (el, delay = 0) => play(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { ms: 260, delay, kind: 'rise' });
// Words changing where they stand: a soft blur keeps the old and the new from reading as two things.
export const soften = (el) => play(el, [{ opacity: 0.25, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0)' }], { ms: 200, kind: 'soften' });
export const pop = (el, from = 0.9) => play(el, [{ transform: `scale(${from})` }, { transform: 'none' }], { ms: 420, ease: 'spring', kind: 'pop' });
// A sign going a little the way it points, and back.
export const nudge = (el, to, ms = 420) => play(el, [{ transform: 'none' }, { transform: to, offset: 0.35 }, { transform: 'none' }], { ms, ease: 'ease-in-out', kind: 'nudge' });
export const shake = (el) => play(el, ['none', 'translateX(-5px)', 'translateX(4px)', 'translateX(-3px)', 'translateX(1px)', 'none'].map((transform) => ({ transform })), { ms: 320, kind: 'shake' });
// The strokes of a drawing (a tick, a line), one after the other.
export function draw(el, { ms = 260, delay = 0, gap = 0, ease = 'ease-out' } = {}) {
  if (asleep() || !shown(el)) return;
  const paths = el.localName === 'path' ? [el] : [...el.querySelectorAll('path')];
  // A path that says its own length counts its dashes by that.
  const longs = paths.map((path) => path.getAttribute('pathLength') || String(Math.ceil(path.getTotalLength()) + 1));
  paths.forEach((path, i) => {
    const strokeDasharray = `${longs[i]} ${longs[i]}`;
    play(path, [{ strokeDasharray, strokeDashoffset: longs[i] }, { strokeDasharray, strokeDashoffset: '0' }], { ms, ease, delay: delay + i * gap, kind: 'draw', sure: true });
  });
}

// The cards of the screen that is showing, and the ones around it a change could bring into sight.
const cards = () => [...document.querySelectorAll('.col > .card, .footer')];
const inSight = (r) => r.bottom > -80 && r.top < innerHeight + 80;
// change() alters the page. Everything it moves then slides from where it was to its new place, a card that got taller
// opens up, and what is new comes in.
//   of: which things to watch, asked before and after. key: how to tell they are the same one after a redraw.
//   base: measure against this instead of the screen, for rows in a card that may itself be moving.
//   far: what has to go further than this comes in anew at its place, instead of crossing over the others.
let busy = false;
export function glide(change, { of = cards, key = (el) => el, base = null, ms = 280, delay = 0, fresh = true, far = Infinity } = {}) {
  if (asleep() || (busy && !base)) return change();
  const from = () => (base ? base.getBoundingClientRect() : { top: 0, left: 0 });
  const seen = () => new Map(of().filter(shown).map((el) => [key(el), el]));
  const at0 = from();
  const was = new Map([...seen()].map(([k, el]) => {
    const r = el.getBoundingClientRect();
    return [k, { top: r.top, left: r.left, bottom: r.bottom, height: base ? r.height : tallNow(el, r.height) }];
  }));
  const outer = busy;
  busy = true;
  let out;
  try {
    out = change();
  } finally {
    busy = outer;
  }
  if (!was.size) return out;
  const now = [...seen()];
  for (const [, el] of now) {
    stop(el, 'glide');
    if (!base) unsize(el);
  }
  const at1 = from();
  // Read everything, then move everything.
  const moves = now.map(([k, el]) => ({ k, el, old: was.get(k), at: el.getBoundingClientRect() }));
  const hold = behindSheet();
  let news = 0;
  for (const { k, el, old, at } of moves) {
    if (!inSight(at) && !(old && inSight(old))) continue;
    if (!old && copies.has(k)) copies.get(k).remove(); // it is back before its copy was gone
    if (!old || Math.abs(old.top - at0.top - (at.top - at1.top)) > far) {
      if (fresh) rise(el, hold + delay + Math.min(news++, 5) * 35);
      continue;
    }
    if (mqReduce.matches) continue;
    const dx = old.left - at0.left - (at.left - at1.left);
    const dy = old.top - at0.top - (at.top - at1.top);
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) play(el, [{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` }, { transform: 'none' }], { ms, delay: hold + delay, kind: 'glide' });
    if (!base && Math.abs(at.height - old.height) >= 1) resize(el, old.height, at.height, { ms, delay: hold + delay });
  }
  return out;
}
// A card opening up or closing. Its lower edge moves by clipping. While it closes it is still as tall as it was, and the
// margin makes up for it, so what lies under it has its new place already.
const sizing = new WeakMap();
function resize(el, from, to, opts) {
  const cut = Math.abs(to - from).toFixed(1);
  const closed = { clipPath: `inset(0 0 ${cut}px round ${curve('r-card')})` };
  const full = { clipPath: `inset(0 0 0px round ${curve('r-card')})` };
  if (to < from) el.style.cssText += `min-height: ${from}px; margin-bottom: ${to - from}px;`;
  const a = play(el, to > from ? [closed, full] : [full, closed], { ...opts, kind: 'size', after: () => { if ((sizing.get(el) || {}).a === a) unsize(el); } });
  if (a) sizing.set(el, { a, from, to });
  else unsize(el);
}
function unsize(el) {
  const now = sizing.get(el);
  sizing.delete(el);
  el.style.minHeight = '';
  el.style.marginBottom = '';
  if (now) now.a.cancel();
}
// How tall it looks at this moment.
function tallNow(el, tall) {
  const now = sizing.get(el);
  if (!now) return tall;
  const t = now.a.effect.getComputedTiming();
  return now.from + (now.to - now.from) * (t.progress == null ? (t.localTime > 0 ? 1 : 0) : t.progress);
}

// What is about to go: a copy of it that can't be tapped or read out stays behind in its place and plays its way out,
// so the real one can leave at once and the rest closes up. The copy lies in the card, and moves with it.
//   dress: changes the copy first, for something that says goodbye with a tick.
//   key: what glide knows it by, for something that may be back while its copy is still there.
const copies = new Map();
const AWAY = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }];
export function leave(el, { frames = AWAY, dress = null, key = null, delay = 0, ms = 200, home = el && el.closest('.card') } = {}) {
  if (asleep() || !shown(el) || !home) return;
  const r = el.getBoundingClientRect();
  if (!inSight(r)) return;
  const c = home.getBoundingClientRect();
  const copy = el.cloneNode(true);
  for (const x of [copy, ...copy.querySelectorAll('[id]')]) x.removeAttribute('id');
  copy.classList.add('is-ghost');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.style.cssText += `top: ${r.top - c.top - home.clientTop}px; left: ${r.left - c.left - home.clientLeft}px; width: ${r.width}px; height: ${r.height}px;`;
  home.append(copy);
  if (key != null) copies.set(key, copy);
  if (dress) dress(copy);
  const gone = () => {
    copy.remove();
    if (copies.get(key) === copy) copies.delete(key);
  };
  if (!play(copy, frames, { ms, delay: behindSheet() + delay, kind: 'leave', fill: 'both', after: gone })) gone();
}
// A whole card: its copy lies on the page.
export const leaveCard = (card) => leave(card, { home: document.querySelector('.shell') });

// A drop of gold from what was tapped to where the money went: the top of a ring. It goes across, then down, faster and
// faster, and what it drags behind it is as long as it is fast. Gives how long it is on its way, or null when it wouldn't be
// seen. All of it is one line drawn six times over: only the stretch that shows, and how wide, differ.
const FALL = 430;
const TRAILS = [[140, 1.5, 0.3], [90, 3, 0.35], [45, 5.5, 0.5], [20, 8.5, 0.7], [0, 26, 0.16], [0, 12, 1]]; // ms behind, width, how solid
export function drop(from, to) {
  if (asleep() || mqReduce.matches || !shown(from) || !shown(to)) return null;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (b.top < 0 || b.bottom > innerHeight || a.bottom < 0) return null;
  const [x1, y1] = [b.left + b.width / 2, b.top + b.height * 0.07];
  // It leaves at the edge on its way, so what is drawn in the middle (the +) stays in sight.
  let [x0, y0] = [a.left + a.width / 2, a.top + a.height / 2];
  if (Math.abs(x1 - x0) > 30) x0 += Math.sign(x1 - x0) * Math.min(14, a.width / 2);
  else y0 += Math.min(14, a.height / 2);
  const [left, top] = [Math.min(x0, x1) - 16, Math.min(y0, y1) - 16];
  const f = (n) => n.toFixed(1);
  const d = `M${f(x0 - left)} ${f(y0 - top)}Q${f(x1 - left)} ${f(y0 - top)} ${f(x1 - left)} ${f(y1 - top)}`;
  const box = document.createElement('div');
  box.className = 'drop';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left: ${f(left)}px; top: ${f(top)}px; width: ${f(Math.abs(x1 - x0) + 32)}px; height: ${f(Math.abs(y1 - y0) + 32)}px`;
  box.innerHTML = `<svg width="100%" height="100%">${TRAILS.map(([, w, o]) => `<path d="${d}" stroke-width="${w}" stroke-opacity="${o}"/>`).join('')}</svg>`;
  document.body.append(box);
  const lines = [...box.querySelectorAll('path')];
  const long = lines[0].getTotalLength();
  const all = FALL + TRAILS[0][0];
  const at = (ms) => { const p = Math.max(0, Math.min(1, ms / FALL)); return long * p * (0.35 + 0.65 * p); };
  const N = 18;
  const runs = lines.map((line, i) => {
    const late = TRAILS[i][0];
    const frames = Array.from({ length: N + 1 }, (_, k) => {
      const t = (all * k) / N;
      const tail = at(t - late);
      const shows = at(t) - tail + 0.01;
      const gap = long + 40;
      return { strokeDasharray: `${f(shows + 0.1)} ${f(gap)}`, strokeDashoffset: f(shows + 0.1 + gap - tail), opacity: t > FALL && !late ? 0 : 1 };
    });
    return play(line, frames, { ms: all, ease: 'linear', sure: true, after: i ? null : () => box.remove() });
  });
  if (!runs[0]) box.remove();
  return runs[0] ? FALL : null;
}

// steps(p) from 0 to 1, slowing down towards the end. Straight to 1 when nobody would see the way there.
const turns = new WeakMap();
export function tween(el, steps, ms = 600) {
  cancelAnimationFrame(turns.get(el));
  if (!ms || asleep() || mqReduce.matches || !shown(el)) return steps(1);
  let t0 = null;
  const step = (t) => {
    if (t0 == null) t0 = t;
    const p = Math.min(1, (t - t0) / ms);
    if (p < 1) turns.set(el, requestAnimationFrame(step));
    steps(1 - (1 - p) ** 4);
  };
  turns.set(el, requestAnimationFrame(step));
  return steps(0);
}
// A figure on its way from what it shows to its new value. paint(n) writes it. The first time it is simply written.
const figures = new WeakMap();
export function count(el, to, paint, ms) {
  const from = figures.has(el) ? figures.get(el) : to;
  tween(el, (p) => {
    const n = p === 1 ? to : from + (to - from) * p;
    figures.set(el, n);
    paint(n);
  }, from === to ? 0 : ms);
}
