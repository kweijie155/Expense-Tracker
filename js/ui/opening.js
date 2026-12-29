// What plays once each time the app is opened, on each card when it first comes on screen. Unlocking, and coming back
// after a while, count as opening too.
import { mqReduce } from './dom.js';
import { play } from './motion.js';

const all = [];
// A card's entrance. It waits (is-cued) until the card is on screen and the lock is off, then runs (is-playing) for
// `ms`. paint(t) draws the moment t milliseconds in; paint(Infinity) is how the card looks at rest, which is also how
// it is drawn without any of this. What CSS does by itself needs no paint. watch: the part that has to be in sight,
// where the card is a long one, and how much of it. A figure waits at nothing, so it has to be among them: a wrong amount
// must never be there to read.
export function entrance(card, { ms, paint = () => {}, reset = null, rootMargin = '0px', watch = card, threshold = 0.5 }) {
  let phase = 'idle';
  let seen = false;
  let timer = 0;
  const e = {
    get idle() { return phase === 'idle'; },
    get playing() { return phase === 'playing'; },
    // Drawn again while waiting: back to the start.
    redrawn() { if (phase === 'cued') paint(0); },
    done() {
      clearTimeout(timer);
      if (phase === 'idle') return;
      phase = 'idle';
      card.classList.remove('is-cued', 'is-playing');
      paint(Infinity);
    },
    cue() {
      if (mqReduce.matches || !window.IntersectionObserver || phase === 'playing') return;
      if (reset) reset();
      phase = 'cued';
      card.classList.add('is-cued');
      paint(0);
      e.play();
    },
    play() {
      if (phase !== 'cued' || !seen || document.hidden || document.documentElement.classList.contains('is-locked')) return;
      phase = 'playing';
      card.classList.replace('is-cued', 'is-playing');
      let t0 = null;
      const step = (t) => {
        if (phase !== 'playing') return;
        if (t0 == null) t0 = t;
        paint(t - t0);
        if (t - t0 < ms) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      clearTimeout(timer);
      timer = setTimeout(e.done, ms);
    },
  };
  if (window.IntersectionObserver) {
    const inside = new Set();
    const io = new IntersectionObserver((list) => {
      for (const x of list) inside[x.isIntersecting ? 'add' : 'delete'](x.target);
      seen = inside.size > 0;
      e.play();
    }, { threshold, rootMargin });
    for (const el of [watch].flat()) io.observe(el);
  }
  all.push(e);
  return e;
}
// The cards on screen come up one after the other, each a little sooner after the last.
export function arrive() {
  if (mqReduce.matches) return;
  let i = 0;
  for (const card of document.querySelectorAll('.col > .card')) {
    const r = card.getBoundingClientRect();
    if (!r.height || r.top > innerHeight || r.bottom < 0) continue;
    play(card, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { ms: 420, delay: Math.round(170 * (1 - 0.72 ** i)), kind: 'arrive' });
    i += 1;
  }
}
export function opened() {
  arrive();
  all.forEach((e) => e.cue());
}
export const resumed = () => all.forEach((e) => e.play());
// How far along something is that starts at `from` and takes `ms`, slowing down towards the end.
export const eased = (t, from, ms) => 1 - (1 - Math.max(0, Math.min(1, (t - from) / ms))) ** 3;
