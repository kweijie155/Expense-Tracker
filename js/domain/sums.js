// Sums typed in the log field: "dinner 120/4", "kopi 1.80 x3", "lunch 14 + 3", "dinner 50++".
// A sum counts when it can only be read one way. "1/2 chicken", "24/7 gym", "2 x 4 timber 50" and dates stay words.
import { currencyAt, readAmount } from './money.js';

// "++" after a price in Singapore: a service charge, then GST on both, each to the cent.
const SERVICE = 10;
const GST = 9;
const PLUS_PLUS = `(${SERVICE}% service, ${GST}% GST)`;
function withPlusPlus(cents) {
  const served = cents + Math.round((cents * SERVICE) / 100);
  return served + Math.round((served * GST) / 100);
}

const SIGN = { '/': '÷', '÷': '÷', x: '×', '×': '×', '*': '×', '+': '+', '++': '++' };
const PIECE = /\+\+|[/÷x×*+]|[^\d\s/÷x×*+.,-]{0,3}[\d.,]*\d[\d.,]*[^\d\s/÷x×*+.,-]{0,3}/iy;
const PEOPLE = /^(pax|ppl|people|persons?|ways?)$/i;

// A typed word as numbers and the signs between them, or as itself when it is just a word.
function piecesOf(word, index, dec, code) {
  const plain = [{ word: index, text: word.toLowerCase(), first: true, last: true }];
  const out = [];
  const number = (raw) => {
    const r = readAmount(raw, dec, code);
    if (!r.cents && !['currency', 'decimals', 'large'].includes(r.error)) return false;
    out.push({ raw, ...r, whole: /^\d+$/.test(raw) });
    return true;
  };
  const s = word.replace(/(\d)(pax|ppl|ways?)$/i, '$1');
  const minus = /^[-–−](.*)$/.exec(s);
  if (minus) {
    out.push({ sign: '−' });
    if (minus[1] && !number(minus[1])) return plain;
  } else {
    for (PIECE.lastIndex = 0; PIECE.lastIndex < s.length;) {
      const m = PIECE.exec(s);
      if (!m) return plain;
      if (SIGN[m[0].toLowerCase()]) out.push({ sign: SIGN[m[0].toLowerCase()] });
      else if (!number(m[0])) return plain;
    }
  }
  if (out.length > 1 && !out.some((t) => t.raw)) return plain;
  return out.map((t, i) => ({ ...t, word: index, first: i === 0, last: i === out.length - 1 }));
}

const shares = (t) => Boolean(t && t.whole && t.cents >= 200 && t.cents <= 9900); // between 2 and 99 people
// One sign between two bare whole numbers can also be a date, a size or an offer: "12/5", "2 x 4", "1+1".
function couldBeWords(nums, signs) {
  if (signs.length !== 1 || nums.some((n) => !n.whole || n.marked)) return false;
  const [a, b] = nums.map((n) => n.cents / 100);
  if (signs[0] === '÷') return a <= 31 && b <= 31 && Math.min(a, b) <= 12;
  if (signs[0] === '−') return a <= 31 && b <= 31;
  return signs[0] === '×' || (signs[0] === '+' && b === 1);
}

// The longest sum that starts at one number: { from, to, cents, sum, strong } with `problem` or `bad` when it can't be used.
function sumFrom(words, toks, start, dec, code) {
  const nums = [];
  const signs = [];
  let parts = []; // what is added up: { v, text }
  let at = start;
  let marked = false;
  let bad = null;
  let problem = '';
  let best = null;
  const take = () => {
    const n = toks[at];
    nums.push(n);
    at += 1;
    if (n.error && !bad) bad = { text: n.raw, error: n.error, currency: n.currency };
    marked = marked || Boolean(n.marked);
    const cur = toks[at] && toks[at].text ? currencyAt(words, toks[at].word, code) : null; // "120 sgd / 4"
    if (cur) {
      if (cur !== code && !bad) bad = { text: toks[at].text, error: 'currency', currency: cur };
      marked = true;
      at += 1;
    }
    return n;
  };
  const together = () => {
    if (parts.length > 1) parts = [{ v: parts.reduce((s, p) => s + p.v, 0), text: `(${parts.map((p) => p.text).join(' ')})` }];
    return parts[0];
  };
  const typed = () => toks.slice(start, at).map((t) => `${t.first && t !== toks[start] ? ' ' : ''}${t.raw || (t.sign === '÷' ? '/' : t.sign) || t.text}`).join('');
  const first = take();
  parts.push({ v: first.cents, text: first.raw });
  for (;;) {
    const t = toks[at];
    if (!t) break;
    if (t.sign === '++') {
      at += 1;
      if (code !== 'SGD') problem = problem || '"++" is only known for S$, as 10% service and 9% GST. Enter the full amount.';
      // One bill, one service charge: "20 + 15 ++" is on all of it.
      const all = together();
      Object.assign(all, { v: withPlusPlus(all.v), text: `${all.text}++` });
    } else if (t.text === 'split') {
      let k = at + 1;
      while (toks[k] && /^(by|between|among|into?)$/.test(toks[k].text || '')) k += 1;
      if (!shares(toks[k])) break;
      at = k;
      const all = together();
      const n = take();
      Object.assign(all, { v: all.v / (n.cents / 100), text: `${all.text} ÷ ${n.raw}` });
    } else if (t.sign && toks[at + 1] && toks[at + 1].raw) {
      const part = parts[parts.length - 1];
      if (t.sign === '×' && !t.first && t.last) break; // "kopi 3x 1.80": three of them for that
      if (t.sign === '÷' && (!shares(toks[at + 1]) || signs.includes('÷'))) break;
      at += 1;
      const n = take();
      if (t.sign === '÷') {
        if (parts.length > 1 && !problem) problem = `"${typed()}" can be read two ways. To share all of it, write "${typed().replace(/ ?\/ ?(\S+)$/, ' split $1')}".`;
        Object.assign(part, { v: part.v / (n.cents / 100), text: `${part.text} ÷ ${n.raw}` });
      } else if (t.sign === '×') Object.assign(part, { v: (part.v * n.cents) / 100, text: `${part.text} × ${n.raw}` });
      else parts.push({ v: t.sign === '−' ? -n.cents : n.cents, text: `${t.sign} ${n.raw}` });
    } else break;
    signs.push(t.sign || 'split');
    if (t.sign !== '++') while (toks[at] && PEOPLE.test(toks[at].text || '') && signs[signs.length - 1] !== '+') at += 1;
    if (toks[at - 1].last) {
      const total = parts.reduce((s, p) => s + p.v, 0);
      const cents = dec === 0 ? Math.round(total / 100) * 100 : Math.round(total);
      const text = parts.map((p) => p.text).join(' ');
      best = {
        from: toks[start].word, to: toks[at - 1].word, end: at, cents, marked, bad,
        strong: !couldBeWords(nums, signs),
        sum: signs.includes('++') ? `${text} ${PLUS_PLUS}` : text,
        problem: problem || (cents > 0 && cents < 1e14 ? '' : `"${typed()}" doesn't leave an amount.`),
      };
    }
  }
  // "1/2 chicken", "50/50": never a share.
  if (best && signs.length === 1 && signs[0] === '÷' && nums.every((n) => n.whole && !n.marked) && nums[0].cents <= nums[1].cents) return null;
  return best;
}

// All the sums in a typed line. names: the words that belong to a name with a number in it ("forever 21").
// stray: a / next to a number that is in none of them, so the line isn't understood. joined: the numbers followed by a +
// and a word ("lunch 14 + kopi 2").
export function readSums(words, names, dec, code) {
  const toks = words.flatMap((w, i) => (names.has(i) ? [{ word: i, text: w.toLowerCase(), first: true, last: true }] : piecesOf(w, i, dec, code)));
  const sums = [];
  const inside = new Set();
  for (let k = 0; k < toks.length; k += 1) {
    if (!toks[k].raw || !toks[k].first) continue;
    const s = sumFrom(words, toks, k, dec, code);
    if (!s) continue;
    sums.push(s);
    for (let j = k; j < s.end; j += 1) inside.add(j);
    k = s.end - 1;
  }
  const half = (a, b) => Boolean(a && b && a.whole && b.whole && a.cents <= b.cents);
  const stray = toks.some((t, k) => t.sign === '÷' && !inside.has(k) && (t.first || t.last) && Boolean((toks[k - 1] && toks[k - 1].raw) || (toks[k + 1] && toks[k + 1].raw)) && !half(toks[k - 1], toks[k + 1]));
  const joined = toks.filter((t, k) => t.raw && !inside.has(k) && toks[k + 1] && toks[k + 1].sign === '+' && toks[k + 2] && toks[k + 2].text).map((t) => t.word);
  return { sums, stray, joined };
}
