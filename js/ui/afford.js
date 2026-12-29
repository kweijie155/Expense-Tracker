// The answer to "jacket 120?": in a sentence, and as a bar of what is left this month with the purchase in it.
import { afford } from '../domain/afford.js';
import { catName } from '../domain/categories.js';
import { plural } from '../domain/text.js';
import { effLimits, state, whole } from '../state.js';
import { h } from './dom.js';
import { play } from './motion.js';
import { openSettings } from './settings-form.js';

const b = (text) => h('strong', null, text.replace(/ /g, '\u00a0')); // a figure and what it is stay on one line
function words(a, cat) {
  const { kind, left, over, now, then } = a;
  if (kind === 'apart') {
    const what = cat === 'bills' ? 'Bills are' : 'The joint account is';
    return left == null ? [`${what} kept out of everyday spending, so nothing changes there.`] : [`${what} kept out of the everyday budget, so that stays at `, b(`${whole(left)} left`), '.'];
  }
  if (kind === 'no-budget') {
    const set = h('button', { type: 'button', class: 'link-btn' }, 'Set a budget');
    set.addEventListener('click', () => openSettings('sBudget'));
    return ['Makes this month ', b(whole(then)), '. ', a.last ? `All of last month was ${whole(a.last)}. ` : '', set, ' to see what it would leave.'];
  }
  if (kind === 'over') return over < 50 ? ["Nothing is left of this month's budget. This would put it ", b(`${whole(then)} over`), '.'] : [`This month is already ${whole(over)} over its budget. With this it would be `, b(whole(then)), '.'];
  if (kind === 'short' && over >= 50) return ["That's ", b(`${whole(over)} more`), ` than the ${whole(left)} left this month.`];
  if (kind === 'short' || left < 50) return ['Uses up ', b(`all of the ${whole(state.dash.leftMonth)}`), ' left this month.'];
  if (a.days === 1) return ['Leaves ', b(whole(left)), ' for today, the last day of the month.'];
  const lead = ['Leaves ', b(whole(left)), ` for ${plural(a.days, 'day', 'days')}, `];
  if (whole(then) === whole(now)) return [...lead, `still about ${whole(now)} a day.`];
  return [...lead, 'so ', b(then < 100 ? `less than ${whole(100)} a day` : `${whole(then)} a day`), ` instead of ${whole(now)}.`];
}
const limitWords = ({ limit, over, already }, cat) => (already ? ` ${catName(cat)} is already over its ${whole(limit)} limit.` : ` It takes ${catName(cat)} ${whole(over)} over its ${whole(limit)} limit.`);

// text: where the sentence goes. bar: what is left this month, and how much of it this takes. When it takes more, the bar
// is the price, with a line where the money ends. lead: said before the answer.
export function showAnswer(text, bar, item, lead = '') {
  const ds = state.dash;
  const a = afford(ds, item, state.expenses, effLimits());
  const said = h('p', null, lead, ...words(a, item.cat), a.limit && limitWords(a.limit, item.cat));
  // Only when it says something else: VoiceOver reads it out each time it changes.
  if (said.textContent !== text.textContent) text.replaceChildren(...said.childNodes);
  const pct = (part, all) => `${((part / all) * 100).toFixed(2)}%`;
  bar.replaceChildren(...(a.kind === 'leaves' ? [h('i', { class: 'is-this', style: `--w: ${pct(item.cents, ds.leftMonth)}` })]
    : a.kind === 'short' ? [h('i', { class: 'is-this', style: `--w: ${pct(a.left, item.cents)}` }), h('i', { class: 'is-past', style: `--w: ${pct(a.over, item.cents)}` }), h('b', { style: `--at: ${pct(a.left, item.cents)}` })]
      : []));
}
export const barIn = (bar) => bar.querySelectorAll('.is-this, .is-past').forEach((el, i) => play(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], { ms: 420, delay: 120 + i * 260, kind: 'bar' }));
