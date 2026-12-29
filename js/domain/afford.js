// "jacket 120?": whether it fits in the month, and what to ask about again in a week. Nothing here is logged.
import { CAT_LABEL, isFlex, total } from './categories.js';
import { addDays, isoDate, isValidISO, monthKey, parseISO } from './dates.js';
import { CURRENCIES } from './money.js';
import { normalize } from './text.js';

// ds: this month's figures (see dashboard). What comes back, all in cents:
//   leaves      what stays of the budget, and what that is a day (now, and then) for the days left, today among them
//   short       it costs more than what is left, by `over`
//   over        nothing is left already: over by `over`, and by `then` with this
//   no-budget   this month with it, and all of last month to hold it against
//   apart       bills and the joint account don't come out of the everyday budget
// limit: set when it takes its category past the category's own limit.
export function afford(ds, item, entries, limits = {}) {
  if (!isFlex(item)) return { kind: 'apart', left: ds.leftMonth, limit: null };
  const spent = (key, cat = null) => total(entries.filter((e) => e.date.slice(0, 7) === key && isFlex(e) && (!cat || e.cat === cat)));
  const key = monthKey(ds);
  const cap = limits[item.cat] || 0;
  const inCat = cap ? spent(key, item.cat) : 0;
  const limit = cap && inCat + item.cents > cap ? { limit: cap, over: inCat + item.cents - cap, already: inCat > cap } : null;
  if (!ds.budget) return { kind: 'no-budget', then: spent(key) + item.cents, last: spent(monthKey(ds.prev)), limit };
  const left = ds.leftMonth - item.cents;
  if (ds.leftMonth <= 0) return { kind: 'over', over: -ds.leftMonth, then: -left, limit };
  if (left < 0) return { kind: 'short', left: ds.leftMonth, over: -left, limit };
  return { kind: 'leaves', left, days: ds.daysLeft, now: ds.leftMonth / ds.daysLeft, then: left / ds.daysLeft, limit };
}

// ---- Asking again in a week ----
const MOST = 20;
const nameOf = (x) => normalize(x.note) || x.note.trim().toLowerCase();
// Answered, or bought: the list without what has this name.
export const notAsked = (list, note) => list.filter((w) => nameOf(w) !== nameOf({ note }));
// The list with this one on it. The same name again: the new price and day take the place of the old ones.
export function askLater(list, { note, cents, cat, asked = null }, code, todayISO) {
  const again = isoDate(addDays(parseISO(todayISO), 7));
  return [...notAsked(list, note), { note, cents, cat, code, asked: asked || todayISO, again }].slice(-MOST);
}
// The one to ask about now: the longest due, unless something of that name was logged since.
export function dueNow(list, entries, code, todayISO) {
  const bought = (w) => entries.some((e) => e.date >= w.asked && nameOf(e) === nameOf(w));
  return list.filter((w) => w.code === code && w.again <= todayISO && !bought(w)).sort((a, b) => a.again.localeCompare(b.again))[0] || null;
}
export function readWaiting(raw) {
  if (!Array.isArray(raw)) return [];
  const right = (w) => w && typeof w === 'object' && typeof w.note === 'string' && w.note.trim() && Number.isInteger(w.cents) && w.cents > 0 && typeof CAT_LABEL[w.cat] === 'string' && Array.isArray(CURRENCIES[w.code]) && isValidISO(w.asked) && isValidISO(w.again);
  return raw.filter(right).map(({ note, cents, cat, code, asked, again }) => ({ note: note.slice(0, 80), cents, cat, code, asked, again })).slice(-MOST);
}
