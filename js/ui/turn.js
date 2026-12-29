// Going to another month. The new month is there at once; it comes in from the side it lies on, later months from the
// right and earlier ones from the left. The line of the chart stays, and bends over to the new month's (js/charts/morph.js).
import { monthKey } from '../domain/dates.js';
import { state } from '../state.js';
import { els } from './dom.js';
import { glide, rise, slide } from './motion.js';
import { render } from './redraw.js';

export function turnTo(view) {
  const from = monthKey(state.view);
  state.view = view;
  const to = monthKey(view);
  if (from === to) return render();
  const dir = to > from ? 1 : -1;
  glide(render);
  slide(els.monthLabel, dir, 28);
  slide(els.calendar, dir);
  slide(els.ledger, dir);
  if (!els.recapCard.hidden) [...els.recapList.children].slice(0, 6).forEach((row, i) => rise(row, 60 + i * 35));
  return undefined;
}
