// Money back: finding the purchase it came from, and taking it off there. The ledger has no amounts below zero (the
// Google Sheet refuses them), so a refund makes its purchase smaller, and `back` on it says how much came back.
import { linkPayment, settledBy } from './bills.js';
import { normalize } from './text.js';

// How a purchase's name fits the words that were typed: 0 the same, 1 has them all, 2 is a shorter form, null not at all.
function fit(typed, note) {
  if (typed === note) return 0;
  const [a, b] = [typed, note].map((s) => s.split(' '));
  if (a.every((w) => b.includes(w))) return 1;
  return b.every((w) => a.includes(w)) ? 2 : null;
}

// The purchases a refund may belong to, the likeliest first: the same amount, then the closest name, then the latest.
// With only an amount typed it has to be exact. most: the biggest one of that name, when none has that much in it.
export function purchasesFor(entries, { note, cents }, today) {
  const name = normalize(note);
  const found = entries.flatMap((e) => {
    const fits = e.date > today ? null : name ? fit(name, normalize(e.note)) : e.cents === cents ? 0 : null;
    return fits === null ? [] : [{ e, fits }];
  });
  const list = found
    .filter(({ e }) => !cents || e.cents >= cents)
    .sort((a, b) => Number(b.e.cents === cents) - Number(a.e.cents === cents) || a.fits - b.fits || b.e.date.localeCompare(a.e.date) || b.e.created - a.e.created)
    .map((x) => x.e);
  const most = list.length ? null : found.reduce((m, { e }) => (m && m.cents >= e.cents ? m : e), null);
  return { list, most };
}

// The entries after money came back on one of them. One that came back whole is gone. A bill that was paid stays paid.
export function takeBack(entries, bills, id, cents, today) {
  const e = entries.find((x) => x.id === id);
  if (!e || cents > e.cents) return entries;
  if (cents === e.cents) return entries.filter((x) => x !== e);
  const rest = { ...e, cents: e.cents - cents, back: (e.back || 0) + cents };
  const paid = settledBy(bills, entries, e, today);
  if (paid) linkPayment(rest, paid.bill.id, paid.period, true);
  return entries.map((x) => (x === e ? rest : x));
}

// An entry whose amount was corrected by hand. What it cost stays as it was, so more or less of it came back, or nothing.
export function correctAmount(e, cents) {
  const back = e.cents + (e.back || 0) - cents;
  e.cents = cents;
  if (e.back && back > 0) e.back = back;
  else delete e.back;
  return e;
}
