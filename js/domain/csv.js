// CSV out and in.
import { CAT_LABEL, categoryFromText, isFlex, isJoint } from './categories.js';
import { categorize, learnCategories } from './categorize.js';
import { isValidISO, pad } from './dates.js';
import { uid } from './ids.js';
import { CURRENCIES, parseAmount } from './money.js';

export function toCSV(list, code) {
  const cell = (v) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // A leading = + - @ makes spreadsheets run the text as a formula, so prefix an apostrophe.
  const safe = (s) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
  // Amounts always carry two decimals, so cents survive in currencies shown without them.
  const rows = [...list]
    .sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created)
    .map((e) => [e.date, safe(e.note), CAT_LABEL[e.cat] || 'Other', isFlex(e) ? 'Everyday' : isJoint(e) ? 'Joint account' : 'Bill', (e.cents / 100).toFixed(2), code]);
  const lines = [['Date', 'Description', 'Category', 'Type', 'Amount', 'Currency'], ...rows].map((r) => r.map(cell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n'; // BOM so Excel reads UTF-8
}

export function parseCSV(text) {
  const s = String(text || '').replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

// Accepts ISO dates, and day-first dates the way Excel re-saves them in Singapore.
function toISO(raw) {
  const s = String(raw || '').trim();
  if (isValidISO(s)) return s;
  let m = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(s);
  if (m) { const iso = `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`; return isValidISO(iso) ? iso : null; }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) { const iso = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`; return isValidISO(iso) ? iso : null; }
  return null;
}

// Bank files write money going out as "-12.50", "12.50-" or "(12.50)". Null when it isn't an amount.
function parseSigned(raw, decimals = 2) {
  let s = String(raw == null ? '' : raw).replace(/\s+/g, '').replace(/\u2212/g, '-');
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { negative = true; s = s.slice(1); }
  if (s.endsWith('-')) { negative = true; s = s.slice(0, -1); }
  const after = /^[A-Za-z$€£¥₱₫฿]+-/.exec(s); // "S$-12.50"
  if (after) { negative = true; s = s.slice(0, after[0].length - 1) + s.slice(after[0].length); }
  const cents = parseAmount(s, decimals);
  return cents == null ? null : { cents, negative };
}

// Column names for money going out, money coming in, and amounts either way.
const OUT_COLS = ['debit', 'withdrawal', 'spent', 'paid out', 'money out'];
const IN_COLS = ['credit', 'deposit', 'paid in', 'money in', 'received', 'refund'];
const AMOUNT_COLS = ['amount', 'cost', 'price'];
// Descriptions that mark money coming in: a salary, a refund, a card payment ("PAYMENT THANK YOU").
const MONEY_IN = /\b(salary|payroll|refund|reversal|cash ?back|interest|dividend|received|incoming|thank you|transfer in|transfer from)\b/i;

export function rowsToEntries(rows, stamp = 0, dec = 2, engine = learnCategories([])) {
  if (!rows.length) return { entries: [], skipped: 0, incoming: 0, currency: null, error: 'That file is empty.' };
  const head = rows[0].map((c) => c.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const iDate = col('date');
  // Money out beats a plain amount, and a credit or deposit column is never read as spending.
  const has = (h, words) => words.some((w) => h.includes(w));
  const ranks = head.map((h, i) => {
    if (i === iDate || h.includes('balance')) return 0;
    const out = has(h, OUT_COLS);
    const inn = has(h, IN_COLS);
    if (out !== inn) return out ? 3 : 1;
    return out || has(h, AMOUNT_COLS) ? 2 : 0;
  });
  const best = Math.max(0, ...ranks);
  const iAmt = best >= 2 ? ranks.indexOf(best) : -1;
  const iIn = ranks.indexOf(1);
  const iDesc = col('description', 'note', 'item', 'details', 'merchant', 'payee', 'memo');
  const iCat = col('category');
  // A file this page exported keeps its categories exactly, Other included.
  const own = head.join(',') === 'date,description,category,type,amount,currency';
  if (iDate < 0 || iAmt < 0) return { entries: [], skipped: Math.max(0, rows.length - 1), incoming: 0, currency: null, error: 'The file needs a Date column and an Amount column.' };
  const body = rows.slice(1);
  const amounts = body.map((r) => parseSigned(r[iAmt], dec));
  // One amount column with both signs: the sign most rows carry is the spending. A bank account is
  // mostly money out (negative); a card statement is mostly purchases (positive). Rows that read like
  // money in (salary, refund, "payment thank you") count against their side. A tie keeps the positives.
  let negScore = 0;
  let posScore = 0;
  amounts.forEach((a, k) => {
    if (!a) return;
    const vote = iDesc >= 0 && MONEY_IN.test(String(body[k][iDesc] || '')) ? -1 : 1;
    if (a.negative) negScore += vote;
    else posScore += vote;
  });
  const mixed = amounts.some((a) => a && a.negative) && amounts.some((a) => a && !a.negative);
  const spendNegative = negScore > posScore;
  const codes = new Set();
  const entries = [];
  let skipped = 0;
  let incoming = 0;
  let credits = 0;
  body.forEach((r, k) => {
    const date = toISO(r[iDate]);
    const a = amounts[k];
    if (date && a && mixed && a.negative !== spendNegative) {
      if (spendNegative) incoming += 1;
      else credits += 1;
      return;
    }
    if (date && !a && iIn >= 0 && parseSigned(r[iIn], dec)) {
      incoming += 1;
      return;
    }
    if (!date || !a) {
      skipped += 1;
      return;
    }
    const cents = a.cents;
    if (own && CURRENCIES[String(r[5] || '').trim()]) codes.add(String(r[5]).trim());
    let note = iDesc >= 0 ? String(r[iDesc] || '').trim() : '';
    if (/^'[=+\-@]/.test(note)) note = note.slice(1);
    const label = iCat >= 0 ? String(r[iCat] || '').trim() : '';
    // Keep the file's own category when it names one; otherwise sort the row by its description.
    const named = categoryFromText(label);
    let cat = named && (named !== 'other' || own) ? named : null;
    if (!cat) cat = (categorize(note, engine) || {}).cat || null;
    if (!cat && label) cat = (categorize(label, engine, { loose: false }) || {}).cat || null;
    cat = cat || 'other';
    const e = { id: uid(), date, cents, note: note.slice(0, 80) || CAT_LABEL[cat], cat, created: stamp + k };
    if (own && cat === 'other') e.catSource = 'user';
    entries.push(e);
  });
  // The app's own file says which currency it was in.
  return { entries, skipped, incoming, credits, currency: codes.size === 1 ? [...codes][0] : null };
}
