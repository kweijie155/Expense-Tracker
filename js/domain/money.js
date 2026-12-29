// Currencies, reading typed amounts, and showing them. Amounts are whole hundredths (cents).

// Display currency: [symbol, decimals shown]. Amounts are always stored in hundredths.
export const CURRENCIES = {
  SGD: ['S$', 2],
  USD: ['US$', 2],
  MYR: ['RM', 2],
  IDR: ['Rp', 0],
  THB: ['฿', 2],
  PHP: ['₱', 2],
  VND: ['₫', 0],
  EUR: ['€', 2],
};

// "S$ (SGD)": the symbol and the code, because several currencies share a dollar sign.
export const currencyName = (code) => `${(CURRENCIES[code] || [code])[0]} (${code})`;

// Other currencies, by the ways people write them. An amount marked with one of these is never read as this ledger's.
const FOREIGN = {
  SGD: ['sgd', 's$'], USD: ['usd', 'us$'], MYR: ['myr', 'rm'], IDR: ['idr', 'rp'], THB: ['thb', '฿'], PHP: ['php', '₱'], VND: ['vnd', '₫'], EUR: ['eur', '€'],
  JPY: ['jpy', '¥', 'yen'], GBP: ['gbp', '£'], AUD: ['aud', 'a$'], HKD: ['hkd', 'hk$'], NZD: ['nzd', 'nz$'], CAD: ['cad', 'c$'], CNY: ['cny', 'rmb'], KRW: ['krw', '₩', 'won'], TWD: ['twd', 'ntd', 'nt$'], INR: ['inr', '₹'], CHF: ['chf'],
};
const MARKS = Object.entries(FOREIGN).flatMap(([code, marks]) => marks.map((m) => [m, code])).sort((a, b) => b[0].length - a[0].length);
// Which currency a mark such as "S$", "usd" or "¥" stands for. A bare "$" is this ledger's own when it uses dollars.
export function currencyOf(mark, code = 'SGD') {
  const m = String(mark).toLowerCase();
  if (m === '$') return (CURRENCIES[code] || CURRENCIES.SGD)[0].includes('$') ? code : 'USD';
  const hit = MARKS.find(([x]) => x === m);
  return hit ? hit[1] : null;
}
// The same for a word in a typed line: "1200 yen", "80 ringgit". Won ton and pound cake are food.
const SPOKEN = { ringgit: 'MYR', baht: 'THB', rupiah: 'IDR', euro: 'EUR', euros: 'EUR', pound: 'GBP', pounds: 'GBP', dong: 'VND', peso: 'PHP', pesos: 'PHP', rupee: 'INR', rupees: 'INR', yuan: 'CNY' };
export function currencyAt(words, i, code = 'SGD') {
  const [w, next] = [words[i], words[i + 1]].map((x) => String(x || '').toLowerCase());
  if (/^(won ton|pound cake)/.test(`${w} ${next}`)) return null;
  return currencyOf(/^dollars?$/.test(w) ? '$' : w, code) || SPOKEN[w] || null;
}
const MARK_BEFORE = /^(s\$|us\$|a\$|hk\$|nz\$|nt\$|c\$|\$|[€£¥₩₹₱₫฿]|rm|rp|[a-z]{3})(?=[\d.,])/i;
const MARK_AFTER = /(?<=[\d.,])(s\$|\$|[€£¥₩₹₱₫฿]|[a-z]{3})$/i;

// The digits of an amount, checked strictly: grouping has to be right, and a decimal comma only counts when it can't
// be anything else. Returns hundredths, or why not.
function readDigits(s, decimals) {
  let whole;
  let frac = '';
  let m;
  if ((m = /^(\d+)(?:\.(\d*))?$/.exec(s)) || (m = /^()\.(\d+)$/.exec(s))) [, whole, frac = ''] = m; // 12  12.5  .5
  else if ((m = /^(\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/.exec(s))) { whole = m[1].replace(/,/g, ''); frac = m[2] || ''; } // 1,234.50
  else if ((m = /^(\d+),(\d{1,2})$/.exec(s))) [, whole, frac] = m; // 12,5
  else if ((m = /^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(s))) { whole = m[1].replace(/\./g, ''); frac = m[2]; } // 1.234,50
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) whole = s.replace(/\./g, ''); // 1.250.000
  else return { error: 'format' };
  if (frac.length === 3 && /^\d{1,3}\.\d{3}$/.test(s)) {
    // "125.000": thousands in IDR or VND. With cents, it could be either, so it isn't guessed.
    if (decimals !== 0) return { error: 'decimals' };
    whole += frac;
    frac = '';
  }
  if (/[1-9]/.test(frac.slice(2)) || frac.length === 3) return { error: 'decimals' };
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (cents === 0) return { error: 'zero' };
  return Number.isSafeInteger(cents) && cents < 1e14 ? { cents } : { error: 'large' };
}

// Reads one typed amount: "12.5", "1,234.56", "12,5", "S$7", "7 SGD". Gives { cents } or { error, currency }.
export function readAmount(raw, decimals = 2, code = 'SGD') {
  let s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
  if (!s) return { error: 'empty' };
  let marked = false;
  for (const re of [MARK_BEFORE, MARK_AFTER]) {
    const m = re.exec(s);
    if (!m) continue;
    const cur = currencyOf(m[1], code);
    if (!cur) return { error: 'format' };
    if (cur !== code) return { error: 'currency', currency: cur };
    marked = true;
    s = s.replace(re, '');
  }
  return { ...readDigits(s, decimals), marked };
}
export function parseAmount(raw, decimals = 2, code = 'SGD') {
  const r = readAmount(raw, decimals, code);
  return r.cents || null;
}
// What to say about an amount that can't be used.
export function amountProblem(raw, decimals = 2, code = 'SGD') {
  const r = readAmount(raw, decimals, code);
  if (r.cents) return '';
  if (r.error === 'currency') return `This ledger is in ${currencyName(code)}. Enter the amount in ${CURRENCIES[code][0]}.`;
  if (r.error === 'decimals') return 'Use at most two decimals, like 12.50.';
  if (r.error === 'large') return 'That amount is too large.';
  return 'Enter an amount above 0, like 12.50.';
}

// Making a formatter costs far more than using it, and a screen has hundreds of amounts: one for each number of decimals.
const formatters = new Map();
function inDigits(n, dec = 0) {
  if (!formatters.has(dec)) formatters.set(dec, new Intl.NumberFormat('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  return formatters.get(dec).format(n);
}
export function formatMoney(cents, code, withSymbol = true) {
  const [sym, dec] = CURRENCIES[code] || CURRENCIES.SGD;
  const n = inDigits(cents / 100, dec);
  return withSymbol ? sym + n : n;
}
// Whole units: used for allowances and "left" figures, where false precision invites spending to the cent.
export function formatWhole(cents, code) {
  const [sym] = CURRENCIES[code] || CURRENCIES.SGD;
  return sym + inDigits(Math.round(Math.abs(cents) / 100));
}
export function compactWhole(cents) {
  const v = Math.round(Math.abs(cents) / 100);
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(v >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return inDigits(v);
}
export function formatPct(ratio) {
  const a = Math.abs(ratio) * 100;
  return (a >= 100 ? inDigits(Math.round(a)) : a.toFixed(1)) + '%';
}
