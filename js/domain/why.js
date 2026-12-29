// Why a category costs more or less than on the same days of the month before.
import { OUTSIDE_CATS, total } from './categories.js';
import { dayOf, pad } from './dates.js';
import { firstTracked } from './insights.js';
import { normalize } from './text.js';

const wholeOf = (cents) => Math.sign(cents) * Math.round(Math.abs(cents) / 100) * 100 + 0;
// Whole amounts that still add up: what rounding leaves over goes to the part it changes least.
function inWhole(parts) {
  const out = parts.map(wholeOf);
  const add = (list) => list.reduce((s, c) => s + c, 0);
  let off = wholeOf(add(parts)) - add(out);
  while (off) {
    const step = Math.sign(off) * 100;
    const short = parts.map((c, i) => (c - out[i]) * step);
    out[short.indexOf(Math.max(...short))] += step;
    off -= step;
  }
  return out;
}
const most = (list) => Math.max(0, ...list.map((e) => e.cents));
const called = (list, e) => list.filter((x) => normalize(x.note) === normalize(e.note));

// now and before: { key: 'YYYY-MM', upTo: the last day that counts }. Null when it hasn't moved by a whole unit, or when
// there is nothing to compare with. Otherwise delta, and one of these reasons, whose amounts add up to it:
//   named:  one or two purchases that stand out, and what the rest did
//   parts:  more (or fewer) entries at what one cost before, and what each cost more (or less)
//   counts: only how many there are and were, when averages would say nothing
//   began:  the ledger itself only began then
export function whyMoved(entries, cat, now, before) {
  if (OUTSIDE_CATS.includes(cat)) return null;
  const within = ({ key, upTo }) => entries.filter((e) => e.cat === cat && e.date.slice(0, 7) === key && dayOf(e) <= upTo);
  const [here, there] = [within(now), within(before)];
  const moved = total(here) - total(there);
  const delta = wholeOf(moved);
  const from = firstTracked(entries, before.key);
  if (!delta || from > 31) return null;
  if (from > 7) return { kind: 'began', delta, since: `${before.key}-${pad(from)}` };

  // A fixed amount that comes once a month, such as an allowance, is no news, and would bend every average.
  const fixed = here.filter((e) => e.cents >= total(here) * 0.4 && called(here, e).length === 1 && called(there, e).length === 1 && called(there, e)[0].cents === e.cents);
  const rest = (list) => list.filter((e) => !called(fixed, e).length);
  const [a, b] = [rest(here), rest(there)];

  const few = a.length + b.length <= 2;
  const sizes = [...a, ...b].map((e) => e.cents).sort((x, y) => x - y);
  const typical = sizes[(sizes.length - 1) >> 1];
  // It makes up much of its month, or the other month had nothing like it.
  const standsOut = (mine, other) => (e) => few || (
    e.cents * 4 >= Math.abs(moved) && e.cents >= most(called(other, e)) * 3
    && (e.cents >= total(mine) * 0.4 || (e.cents >= typical * 2 && e.cents >= most(other) * 1.5)));
  const named = [...a.filter(standsOut(a, b)).map((e) => ({ e, now: true })), ...b.filter(standsOut(b, a)).map((e) => ({ e, now: false }))]
    .sort((x, y) => y.e.cents - x.e.cents).slice(0, 2)
    .sort((x, y) => y.now - x.now);
  if (named.length) {
    const signed = named.map(({ e, now: mine }) => (mine ? e.cents : -e.cents));
    const [others, ...cents] = inWhole([signed.reduce((s, c) => s - c, moved), ...signed]);
    const mine = named.filter((x) => x.now);
    const later = mine.length === 1 && entries.find((e) => e.cat === cat && e.date.slice(0, 7) === before.key && dayOf(e) > before.upTo && called([e], mine[0].e).length && e.cents * 2 >= mine[0].e.cents);
    return {
      kind: 'named', delta, rest: others, count: a.length - b.length - mine.length + (named.length - mine.length),
      named: named.map(({ e, now: x }, i) => ({ id: e.id, note: e.note, cents: Math.abs(cents[i]), date: e.date, now: x })),
      came: later ? later.date : null, // it isn't more, only earlier
    };
  }

  const gap = a.length - b.length;
  const more = b.length ? (gap * total(b)) / b.length : 0;
  if (!a.length || !b.length || (gap * moved > 0 && Math.abs(more) > Math.abs(moved) * 3)) return { kind: 'counts', delta, count: here.length, was: there.length };
  const [byCount, byPrice] = inWhole([more, moved - more]);
  return { kind: 'parts', delta, count: gap, more: byCount, each: byPrice, per: byPrice ? Math.round((moved - more) / a.length) : 0 };
}
