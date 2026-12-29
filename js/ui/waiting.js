// "jacket 120?", put off for a week: PL asks again, with an answer for today. One at a time.
import { askLater, dueNow, notAsked } from '../domain/afford.js';
import { isoDate } from '../domain/dates.js';
import { money, state } from '../state.js';
import { prefs, savePrefs } from '../storage/prefs.js';
import { showAnswer } from './afford.js';
import { els } from './dom.js';
import { weekdayDate } from './format.js';
import { coin } from './icons.js';
import { glide, leaveCard } from './motion.js';
import { logFrom } from './quick-add.js';
import { toast } from './toast.js';

const today = () => isoDate(new Date());
const due = () => (state.examples ? null : dueNow(prefs.waiting, state.expenses, state.currency, today()));
export function renderWaiting() {
  const w = due();
  els.waitCard.hidden = !w;
  if (!w) return;
  els.waitCoin.replaceChildren(coin(w.cat));
  els.waitNote.textContent = w.note;
  els.waitAmount.textContent = money(w.cents);
  showAnswer(els.waitAnswer, els.waitBar, w, `You asked on ${weekdayDate(w.asked)}. `);
}

// Answered: it goes out to the side, and the next one takes its place when there is one.
function answered(w, list, said) {
  prefs.waiting = list;
  savePrefs();
  leaveCard(els.waitCard);
  glide(renderWaiting);
  toast(said, {
    label: 'Undo',
    run: () => {
      prefs.waiting = [...notAsked(prefs.waiting, w.note), w];
      savePrefs();
      glide(renderWaiting);
    },
  });
}
els.waitLog.addEventListener('click', () => {
  const w = due();
  if (!w) return;
  leaveCard(els.waitCard);
  logFrom({ note: w.note, cat: w.cat, cents: w.cents, date: today() });
});
els.waitLater.addEventListener('click', () => {
  const w = due();
  if (!w) return;
  const list = askLater(prefs.waiting, w, state.currency, today());
  answered(w, list, `PL asks about ${w.note} again on ${weekdayDate(list[list.length - 1].again)}.`);
});
els.waitDrop.addEventListener('click', () => {
  const w = due();
  if (w) answered(w, notAsked(prefs.waiting, w.note), `Dropped ${w.note}.`);
});
