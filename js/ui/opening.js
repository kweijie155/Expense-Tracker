// What plays once each time the app is opened: the rings and This month so far. Unlocking, and coming back after a
// while, count as opening too.
import { mqReduce } from './dom.js';

const all = [];
// A card's entrance. It waits (is-cued) until the card is on screen and the lock is off, then runs (is-playing) for
// `ms`. paint(t) draws the moment t milliseconds in; paint(Infinity) is how the card looks at rest, which is also how
// it is drawn without any of this.
export function entrance(card, { ms, paint, reset = null, rootMargin = '0px' }) {
  let phase = 'idle';
  let seen = false;
  let timer = 0;
  const e = {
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
    new IntersectionObserver((list) => {
      seen = list[list.length - 1].isIntersecting;
      e.play();
    }, { threshold: 0.5, rootMargin }).observe(card);
  }
  all.push(e);
  return e;
}
export const opened = () => all.forEach((e) => e.cue());
export const resumed = () => all.forEach((e) => e.play());
// How far along something is that starts at `from` and takes `ms`, slowing down towards the end.
export const eased = (t, from, ms) => 1 - (1 - Math.max(0, Math.min(1, (t - from) / ms))) ** 3;
