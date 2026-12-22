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
