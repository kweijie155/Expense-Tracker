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

// "12.5", "1,234.56", "12,5", "S$7" -> hundredths. Returns null for anything else.
export function parseAmount(raw, decimals = 2) {
  let s = String(raw == null ? '' : raw).replace(/\s+/g, '');
  s = s.replace(/^[A-Za-z$€£¥₱₫฿]+/, '');
  if (decimals === 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "125.000" in IDR or VND
  s = /^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  const frac = m[2] || '';
  let cents = Number(m[1] || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (frac.length > 2 && frac[2] >= '5') cents += 1;
  return Number.isSafeInteger(cents) && cents > 0 && cents < 1e14 ? cents : null;
}

export function formatMoney(cents, code, withSymbol = true) {
  const [sym, dec] = CURRENCIES[code] || CURRENCIES.SGD;
  const n = (cents / 100).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return withSymbol ? sym + n : n;
}
// Whole units: used for allowances and "left" figures, where false precision invites spending to the cent.
export function formatWhole(cents, code) {
  const [sym] = CURRENCIES[code] || CURRENCIES.SGD;
  return sym + Math.round(Math.abs(cents) / 100).toLocaleString('en-US');
}
export function compactWhole(cents) {
  const v = Math.round(Math.abs(cents) / 100);
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (v >= 1e4) return (v / 1e3).toFixed(v >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return v.toLocaleString('en-US');
}
export function formatPct(ratio) {
  const a = Math.abs(ratio) * 100;
  return (a >= 100 ? Math.round(a).toLocaleString('en-US') : a.toFixed(1)) + '%';
}
