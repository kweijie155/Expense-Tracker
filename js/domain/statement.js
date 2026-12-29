// Reading a CSV from a bank, a card, or this app: which columns hold what, which way the money went, and what an
// import would add. Nothing here changes the ledger; the plan is shown first (see ui/import-csv.js).
import { CAT_LABEL, categoryFromText } from './categories.js';
import { categorize } from './categorize.js';
import { parseCSV } from './csv.js';
import { readDate } from './dates.js';
import { uid } from './ids.js';
import { CURRENCIES, currencyOf, readAmount } from './money.js';
import { dupKey } from './records.js';

const OWN = 'date,description,category,type,amount,currency';
// Column names for money going out, money coming in, and amounts either way.
const OUT_COLS = ['debit', 'withdrawal', 'spent', 'paid out', 'money out'];
const IN_COLS = ['credit', 'deposit', 'paid in', 'money in', 'received', 'refund'];
const AMOUNT_COLS = ['amount', 'cost', 'price', 'value', 'total'];
const DESC_COLS = ['description', 'merchant', 'payee', 'particulars', 'narrative', 'details', 'item', 'note', 'memo', 'name', 'reference'];
const WAY = /^(d|c|dr|cr|debit|credit)$/i;
// Descriptions that mark money coming in: a salary, a refund, a card payment ("PAYMENT THANK YOU").
export const MONEY_IN = /\b(salary|payroll|refund(ed)?|reversal|cash ?back|rebate|interest|dividends?|received|incoming|thank you|transfer in|transfer from|deposit)\b/i;

const has = (h, words) => words.some((w) => h.includes(w));
const clean = (c) => String(c == null ? '' : c).trim();

// "-12.50", "12.50-", "(12.50)" and "S$-12.50" carry a minus; "12.50 CR" and "12.50 DR" say the direction outright.
export function readSigned(raw, dec, code) {
  let s = clean(raw).replace(/\s+/g, '').replace(/[\u2212\u2013]/g, '-');
  if (!s) return null;
  let negative = false;
  let way = null;
  const mark = /(cr|dr)$/i.exec(s);
  if (mark && /\d/.test(s)) { way = mark[1].toLowerCase() === 'cr' ? 'in' : 'out'; s = s.slice(0, -2); }
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/^[+-]/.test(s)) { negative = negative || s[0] === '-'; s = s.slice(1); }
  if (/[+-]$/.test(s)) { negative = negative || s.endsWith('-'); s = s.slice(0, -1); }
  const after = /^([^\d+-]+)([+-])/.exec(s);
  if (after) { negative = negative || after[2] === '-'; s = after[1] + s.slice(after[0].length); }
  const r = readAmount(s, dec, code);
  return { ...r, negative, way };
}
// The currency written next to an amount, if any.
function writtenCurrency(raw, code) {
  const m = /(?:^|[^a-z])(s\$|us\$|a\$|hk\$|nz\$|nt\$|c\$|[€£¥₩₹₱₫฿]|[a-z]{3})(?=[\s\d.+(-])|(?<=[\d.)\s])([a-z]{3})$/i.exec(clean(raw));
  return m ? currencyOf(m[1] || m[2], code) : null;
}
const looksLikeAmount = (c) => /\d/.test(c) && Boolean((readSigned(c, 0, 'SGD') || {}).cents || /^[^\d]{0,4}\d[\d.,]*[^\d]{0,4}$/.test(clean(c)));

const isDateName = (h) => /\bdate\b|\bposted\b|\bwhen\b/.test(h);
// How much a column reads like spending: 3 money out, 2 an amount either way, 1 money in, 0 neither.
function amountRank(h) {
  if (isDateName(h) || /balance|foreign|original|rate|limit|number|card|\bno\b|type|currency/.test(h.replace(/\(.*?\)/g, ''))) return 0;
  const out = has(h, OUT_COLS);
  const inn = has(h, IN_COLS);
  if (out !== inn) return out ? 3 : 1;
  return out || has(h, AMOUNT_COLS) ? 2 : 0;
}
const isHeader = (row) => {
  const head = row.map((c) => clean(c).toLowerCase());
  const date = head.findIndex(isDateName);
  return date >= 0 && !row.some((c) => readDate(c)) && head.some((h, i) => i !== date && amountRank(h) > 0);
};
const isData = (row) => {
  const date = row.findIndex((c) => readDate(c) || readDate(c, true));
  return date >= 0 && row.some((c, i) => i !== date && looksLikeAmount(c));
};
const usual = (list) => {
  const n = new Map();
  for (const x of list) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [0, 0];
};

// The table inside the text: its separator, its header (banks put a few lines above it), and its rows.
export function readTable(text) {
  const tries = [',', ';', '\t'].map((sep) => {
    const { rows, lines, open } = parseCSV(text, sep);
    let at = rows.slice(0, 30).findIndex(isHeader);
    const headed = at >= 0;
    if (!headed) at = rows.slice(0, 30).findIndex(isData);
    const [width, agree] = usual(rows.slice(Math.max(0, at)).map((r) => r.length));
    return { rows, lines, open, at, headed, width, score: (at >= 0 ? 1e6 : 0) + (width > 1 ? agree : 0) };
  });
  const t = tries.reduce((a, b) => (b.score > a.score ? b : a));
  if (!t.rows.length) return { error: 'empty' };
  if (t.at < 0) return { error: 'columns' };
  const head = t.headed ? t.rows[t.at].map(clean) : null;
  const from = t.at + (t.headed ? 1 : 0);
  const rows = t.rows.slice(from).map((cells, i) => ({ cells, line: t.lines[from + i] }));
  const width = head ? head.length : t.width;
  // Headings in words the app doesn't know still name the columns for the owner.
  const above = !head && t.at > 0 && t.rows[t.at - 1].length === width ? t.rows[t.at - 1].map(clean) : null;
  const cols = Array.from({ length: width }, (_, i) => ({ index: i, name: (head || above || [])[i] || '', sample: clean((rows.find((r) => clean(r.cells[i])) || { cells: [] }).cells[i]) }));
  return { head, cols, rows, width, open: t.open, own: Boolean(head) && head.map((h) => h.toLowerCase()).join(',') === OWN, above: t.headed ? t.at : 0 };
}

// The best first guess at which column is which; the owner can change it. -1 stands for none.
export function guessColumns(t) {
  const names = t.cols.map((c) => c.name.toLowerCase());
  const values = (i) => t.rows.map((r) => clean(r.cells[i])).filter(Boolean);
  if (!t.head) {
    const date = t.cols.findIndex((c) => values(c.index).some((v) => readDate(v) || readDate(v, true)));
    const share = (i) => values(i).filter(looksLikeAmount).length / Math.max(1, values(i).length);
    const out = t.cols.map((c) => c.index).filter((i) => i !== date && share(i) > 0.5)[0];
    return { date, out: out == null ? -1 : out, in: -1, desc: longest(t, values, [date, out]), way: -1, cat: -1, cur: -1 };
  }
  const way = t.cols.findIndex((c) => values(c.index).length > 0 && values(c.index).every((v) => WAY.test(v)));
  const ranks = names.map((h, i) => (i === way ? 0 : amountRank(h)));
  const best = Math.max(0, ...ranks);
  const out = best >= 2 ? ranks.indexOf(best) : -1;
  const inn = best === 3 || out < 0 ? ranks.indexOf(1) : -1;
  const date = names.findIndex(isDateName);
  const cat = names.findIndex((h) => h.includes('category'));
  const cur = names.findIndex((h) => /^(currency|ccy|cur|currency code)$/.test(h));
  const taken = [date, out, inn, way, cat, cur];
  let desc = -1;
  for (const w of DESC_COLS) if (desc < 0) desc = names.findIndex((h, i) => !taken.includes(i) && h.includes(w) && values(i).length > 0);
  // A bank's "reference" is often a short code, with the merchant in a longer column next to it.
  const long = longest(t, values, taken);
  if (desc < 0 || (/reference/.test(names[desc]) && long >= 0)) desc = long;
  return { date, out, in: inn, desc, way, cat, cur };
}
// The column with the longest text that isn't dates or numbers.
function longest(t, values, skip) {
  let best = -1;
  let most = 0;
  for (const { index } of t.cols) {
    if (skip.includes(index)) continue;
    const v = values(index).filter((x) => /\p{L}/u.test(x) && !readDate(x));
    const size = v.reduce((s, x) => s + x.length, 0);
    if (size > most) { most = size; best = index; }
  }
  return best;
}

// One amount column: does a minus mean spending, or money coming back? Suggested from the rows, and `sure` only when
// they clearly agree. A single mixed pair, or a tie, is left for the owner to say.
export function suggestSign(rows) {
  let minus = 0;
  let plus = 0;
  let negatives = 0;
  for (const r of rows) {
    const spends = !MONEY_IN.test(r.note);
    if (r.negative) negatives += 1;
    if (r.negative === spends) minus += 1;
    else plus += 1;
  }
  const n = rows.length;
  if (!n) return { sign: null, sure: false };
  const sign = minus > plus ? 'minus' : plus > minus ? 'plus' : null;
  const big = Math.max(minus, plus);
  const small = Math.min(minus, plus);
  // Nothing in the file has a minus, or everything has: there is nothing to tell apart unless the words disagree.
  if (negatives === 0 || negatives === n) return { sign, sure: small === 0 };
  return { sign, sure: big >= 3 && big >= small * 4 };
}

// What an import would do. ctx: { currency, empty, existing, engine, include: Set of 'maybe', stamp, newId }.
// Returns { ask } while something has to be chosen first, { blocked } when it can't be imported, and always the groups.
export function planImport(t, map, ctx) {
  const newId = ctx.newId || uid;
  const groups = { add: [], maybe: [], in: [], dup: [], bad: [] };
  const plan = { groups, entries: [], sign: null, currency: ctx.currency, stated: false, adopts: false, blocked: null, ask: null, monthFirst: false };
  if (map.date < 0) return { ...plan, ask: 'date' };
  if (map.out < 0 && map.in < 0) return { ...plan, ask: 'amount' };

  // Which currency the file is in, from its Currency column, a heading like "Amount (USD)", or the amounts themselves.
  const codes = new Set();
  let unknown = '';
  let blank = false;
  for (const i of [map.out, map.in]) {
    const m = i >= 0 && t.head ? /\(?\b([A-Z]{3}|[A-Z]{1,2}\$)\)?$/.exec(t.head[i]) : null;
    const c = m && currencyOf(m[1], ctx.currency);
    if (c) codes.add(c);
  }
  for (const r of t.rows) {
    if (map.cur >= 0) {
      const v = clean(r.cells[map.cur]).toUpperCase();
      if (!v) blank = true;
      else if (CURRENCIES[v]) codes.add(v);
      else unknown = v;
    }
    for (const i of [map.out, map.in]) {
      const c = i >= 0 ? writtenCurrency(r.cells[i], ctx.currency) : null;
      if (c) codes.add(c);
    }
  }
  if (unknown) return { ...plan, blocked: { why: 'unknown', code: unknown } };
  if (codes.size > 1) return { ...plan, blocked: { why: 'mixed', codes: [...codes].sort() } };
  const [code] = codes;
  if (code && code !== ctx.currency && !ctx.empty) return { ...plan, blocked: { why: 'currency', code } };
  plan.currency = code || ctx.currency;
  plan.stated = Boolean(code) && !blank;
  plan.adopts = plan.currency !== ctx.currency;
  const dec = CURRENCIES[plan.currency][1];

  // Day first, unless a date in the file can only be month first and none can only be day first.
  const dates = t.rows.map((r) => clean(r.cells[map.date])).filter(Boolean);
  const only = (monthFirst) => dates.some((v) => readDate(v, monthFirst) && !readDate(v, !monthFirst));
  plan.monthFirst = only(true) && !only(false);
  plan.numericDates = dates.some((v) => readDate(v) !== readDate(v, true));

  const rows = [];
  for (const r of t.rows) {
    const cell = (i) => (i >= 0 ? clean(r.cells[i]) : '');
    let note = cell(map.desc).replace(/\s+/g, ' ');
    if (/^'[=+\-@]/.test(note)) note = note.slice(1);
    const row = { line: r.line, note, label: cell(map.cat), date: readDate(cell(map.date), plan.monthFirst), raw: r.cells.map(clean).filter(Boolean).join(', ').slice(0, 80) };
    const no = (why) => groups.bad.push({ ...row, why });
    if (r.cells.slice(t.width).some((c) => clean(c))) { no('more cells than columns. An amount over 999 needs quotes, or no comma'); continue; }
    if (!row.date) { no(cell(map.date) ? `“${cell(map.date).slice(0, 20)}” isn't a date` : 'no date'); continue; }
    const out = map.out >= 0 ? readSigned(cell(map.out), dec, plan.currency) : null;
    const inn = map.in >= 0 ? readSigned(cell(map.in), dec, plan.currency) : null;
    const some = (a) => a && a.error !== 'zero';
    if (some(out) && some(inn)) { no('money both in and out'); continue; }
    const a = some(out) ? out : some(inn) ? inn : null;
    if (!a) { no('no amount'); continue; }
    if (!a.cents) { no(`“${cell(a === out ? map.out : map.in).slice(0, 20)}” isn't an amount`); continue; }
    Object.assign(row, { cents: a.cents, negative: a.negative });
    const word = cell(map.way).toLowerCase();
    // Said outright: its own column, a debit or credit mark. Otherwise the sign decides.
    if (a === inn) row.way = 'in';
    else if (word) row.way = word[0] === 'c' ? 'in' : 'out';
    else if (a.way) row.way = a.way;
    rows.push(row);
  }

  const signed = rows.filter((r) => !r.way);
  plan.signed = signed.length > 0 && !t.own;
  const guess = t.own ? { sign: 'plus', sure: true } : suggestSign(signed);
  plan.suggested = guess;
  // A column that only holds money out says it all; a minus in it is money given back, unless every row has one.
  const outOnly = map.in >= 0 || (t.head && map.out >= 0 && amountRank(t.head[map.out].toLowerCase()) === 3);
  if (outOnly && !t.own) {
    plan.signed = false;
    plan.sign = signed.length && signed.every((r) => r.negative) ? 'minus' : 'plus';
  } else plan.sign = t.own ? 'plus' : map.sign || (guess.sure ? guess.sign : null);
  if (signed.length && !plan.sign) return { ...plan, ask: 'sign', examples: { minus: signed.find((r) => r.negative) || null, plus: signed.find((r) => !r.negative) || null } };
  plan.examples = { minus: signed.find((r) => r.negative) || null, plus: signed.find((r) => !r.negative) || null };

  // Rows already here are matched one for one, so two identical coffees on the same day both come in.
  // One that was partly refunded answers to what it cost, as the bank has it, and to what is left of it.
  const have = new Map();
  for (const e of ctx.existing) for (const key of new Set([dupKey(e), dupKey({ ...e, cents: e.cents + (e.back || 0) })])) have.set(key, [...(have.get(key) || []), e]);
  const seen = new Set();
  rows.forEach((r, k) => {
    const way = r.way || (r.negative === (plan.sign === 'minus') ? 'out' : 'in');
    if (way === 'in') return groups.in.push(r);
    if (!t.own && MONEY_IN.test(r.note)) {
      groups.maybe.push(r);
      if (!ctx.include.has('maybe')) return undefined;
    }
    const named = categoryFromText(r.label);
    // Keep the file's own category when it names one; otherwise sort the row by its description.
    let cat = named && (named !== 'other' || t.own) ? named : null;
    if (!cat) cat = (categorize(r.note, ctx.engine) || {}).cat || null;
    if (!cat && r.label) cat = (categorize(r.label, ctx.engine, { loose: false }) || {}).cat || null;
    cat = cat || 'other';
    const e = { id: newId(), date: r.date, cents: r.cents, note: r.note.slice(0, 80) || CAT_LABEL[cat], cat, created: (ctx.stamp || 0) + k };
    if (t.own && cat === 'other') e.catSource = 'user';
    const here = (have.get(dupKey(e)) || []).find((x) => !seen.has(x));
    if (here) {
      seen.add(here);
      return groups.dup.push(e);
    }
    plan.entries.push(e);
    return groups.add.push(e);
  });
  return plan;
}
