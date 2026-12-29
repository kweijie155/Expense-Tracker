// Why a category went up or down, in a sentence: on Today for the biggest move, on Month under the category you tap.
import { catName } from '../domain/categories.js';
import { monthKey } from '../domain/dates.js';
import { plural } from '../domain/text.js';
import { whyMoved } from '../domain/why.js';
import { money, state, whole } from '../state.js';
import { h } from './dom.js';
import { monthLong, range, shortDate } from './format.js';

const b = (text) => h('strong', null, text);
const brief = (note) => (note.length > 30 ? `${note.slice(0, 29).trim()}…` : note); // names from a bank file go on and on
const more = (n) => (n > 0 ? 'more' : 'less');
const entries = (n) => `${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'} ${Math.abs(n) === 1 ? 'entry' : 'entries'}`;
// What each cost more, in cents while it's small: 14 entries at S$2 more are S$28.
function price(per) {
  const by = Math.abs(per) < 1000 ? money(Math.abs(per)).replace(/\.00$/, '') : whole(per);
  return `each cost ${/[1-9]/.test(by) ? by : 'a little'} ${more(per)}`;
}
const purchase = (x) => [`${whole(x.cents)} for `, b(brief(x.note))];

function reason(w, prev, when) {
  if (w.kind === 'began') return [', but nothing was logged before ', b(shortDate(w.since)), '.'];
  if (w.kind === 'counts') return [': ', b(w.count ? plural(w.count, 'entry', 'entries') : 'no entries yet'), `, after ${w.was || 'none'} ${when}.`];
  if (w.kind === 'parts') {
    if (!w.each) return [', all from ', b(entries(w.count)), '.'];
    if (!w.more) return [', because ', b(price(w.per)), ' on average.'];
    const sign = (c) => (w.more > 0 === w.each > 0 ? '' : c > 0 ? '+' : '-');
    const parts = [[w.more, ' from ', b(entries(w.count))], [w.each, ' because ', b(price(w.per)), ' on average']].sort((x, y) => Math.abs(y[0]) - Math.abs(x[0]));
    return parts.flatMap(([c, ...said], i) => [`${i ? ', ' : ': '}${sign(c)}${whole(c)}`, ...said]).concat('.');
  }
  // One or two purchases, this month's first. Then what is left of the difference, if anything.
  const [here, there] = [w.named.filter((x) => x.now), w.named.filter((x) => !x.now)];
  const month = monthLong(prev);
  const said = [];
  if (here.length === 1 && !there.length && !w.rest) said.push(', all for ', b(brief(here[0].note)), ` on ${shortDate(here[0].date)}`);
  else here.forEach((x, i) => said.push(i ? ', ' : ': ', ...purchase(x), ` on ${shortDate(x.date)}`));
  if (here.length && there.length) said.push(', after ', ...(there[0].note === here[0].note ? [whole(there[0].cents)] : purchase(there[0])), ` in ${month}`);
  else there.forEach((x, i) => said.push(i ? ' and ' : `: ${month} had `, ...purchase(x)));
  if (w.rest) {
    said.push(`, ${(w.delta - w.rest) * w.rest < 0 ? 'but' : 'and'} the rest is ${whole(w.rest)} ${more(w.rest)}`);
    if (w.count * w.rest > 0) said.push(`, with ${entries(w.count)}`);
  }
  return [...said, '.', w.came ? ` Last month it came on ${shortDate(w.came)}.` : ''];
}

// at: the month (y, m), the last day of it that counts (d), and what it is compared with (prev, up to its day cutoff, and
// partial when that isn't all of it). Null when there is nothing to explain.
export function whyLine(cat, { y, m, d, prev, cutoff, partial }, naming = true) {
  const w = whyMoved(state.expenses, cat, { key: monthKey({ y, m }), upTo: d }, { key: monthKey(prev), upTo: cutoff });
  if (!w) return null;
  const way = w.delta > 0 ? 'up' : 'down';
  const lead = naming ? `${catName(cat)} is ${way}` : way === 'up' ? 'Up' : 'Down';
  return [`${lead} ${whole(w.delta)}`, ...reason(w, prev, partial ? `on ${range(cutoff, prev)}` : `in ${monthLong(prev)}`)];
}
