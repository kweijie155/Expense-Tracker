// Going to another month. The new month is there at once; it comes in from the side it lies on, later months from the
// right and earlier ones from the left.
import { monthKey } from '../domain/dates.js';
import { state } from '../state.js';
import { els } from './dom.js';
import { draw, fade, glide, rise, slide } from './motion.js';
import { render } from './redraw.js';

export function turnTo(view) {
  const from = monthKey(state.view);
  state.view = view;
  const to = monthKey(view);
  if (from === to) return render();
  const dir = to > from ? 1 : -1;
  glide(render);
  slide(els.monthLabel, dir, 28);
  slide(els.chart.firstElementChild, dir);
  slide(els.calendar, dir);
  slide(els.ledger, dir);
  // The line draws; what lies under it and hangs on its end follows.
  draw(els.chart.querySelector('.ch-line'), { ms: 520, ease: 'ease-in-out' });
  fade(els.chart.querySelector('.ch-area'), 160);
  for (const el of els.chart.querySelectorAll('.is-end')) fade(el, 380);
  if (!els.recapCard.hidden) [...els.recapList.children].slice(0, 6).forEach((row, i) => rise(row, 60 + i * 35));
  return undefined;
}
