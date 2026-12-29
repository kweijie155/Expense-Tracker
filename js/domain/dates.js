// Local calendar dates as YYYY-MM-DD text, and month arithmetic.

export const pad = (n) => String(n).padStart(2, '0');
// Local calendar date, never UTC: in Singapore toISOString() reports yesterday until 8am.
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const isValidISO = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoDate(parseISO(s)) === s;
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const daysInMonth = (y, m) => new Date(y, m, 0).getDate(); // m is 1-12
export const shiftMonth = ({ y, m }, delta) => {
  const t = y * 12 + (m - 1) + delta;
  return { y: Math.floor(t / 12), m: (((t % 12) + 12) % 12) + 1 };
};
export const monthKey = ({ y, m }) => `${y}-${pad(m)}`;

export const dayOf = (e) => Number(e.date.slice(8, 10));
// A day in words. Its formatter is made once, which costs far more than using it, and goes by UTC: the phone may be in
// another time zone the next time.
export function dayWords(options) {
  const formatter = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return (y, m, d) => {
    const at = Date.UTC(y, m - 1, d);
    return Number.isNaN(at) ? '' : formatter.format(at);
  };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const valid = (y, m, d) => {
  const iso = `${y < 100 ? 2000 + y : y}-${pad(m)}-${pad(d)}`;
  return isValidISO(iso) ? iso : null;
};
// A date as people and banks write it. "05/12/2026" can be read two ways, so the caller says which: day first or month
// first. Null when it isn't a date.
export function readDate(raw, monthFirst = false) {
  const s = String(raw == null ? '' : raw).trim().replace(/^'/, '').replace(/[T ,]+\d{1,2}[:.]\d{2}([:.]\d{2}([.,]\d+)?)?\s*([ap]m)?\s*(Z|[+-]\d{2}:?\d{2})?$/i, '');
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)) || (m = /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(s))) return valid(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(s))) return monthFirst ? valid(+m[3], +m[1], +m[2]) : valid(+m[3], +m[2], +m[1]);
  const month = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1;
  if ((m = /^(?:[a-z]{3,9},? )?(\d{1,2})[-/. ]?([a-z]{3,9})\.?,?[-/. ]?(\d{4}|\d{2})$/i.exec(s)) && month(m[2])) return valid(+m[3], month(m[2]), +m[1]);
  if ((m = /^(?:[a-z]{3,9},? )?([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i.exec(s)) && month(m[1])) return valid(+m[3], month(m[1]), +m[2]);
  return null;
}
