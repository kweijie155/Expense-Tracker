// Reading a typed entry such as "kopi 1.80", and the entries logged most often.
import { isFlex, matchCategory } from './categories.js';
import { categorize } from './categorize.js';
import { addDays, isoDate } from './dates.js';
import { CURRENCIES, currencyAt, currencyName, readAmount } from './money.js';
import { readSums } from './sums.js';
import { normalize } from './text.js';

// Names with a number in them that are never the amount.
const NUMBER_NAMES = ['7 eleven', '7 11', 'forever 21', 'microsoft 365', 'office 365', 'level 33', 'studio 54', '99 ranch', '24 7'];

// Which typed words belong to a name such as "7 eleven": the fixed ones, and names from your own entries as long as
// that still leaves a number to be the amount.
function nameNumbers(words, nums, engine) {
  const clean = words.map((w) => normalize(w));
  const inName = (name) => {
    const parts = name.split(' ');
    for (let i = 0; i + parts.length <= clean.length; i++) if (parts.every((p, k) => clean[i + k] === p)) return parts.map((p, k) => (/^\d+$/.test(p) ? i + k : -1)).filter((x) => x >= 0);
    return [];
  };
  const out = new Set(NUMBER_NAMES.flatMap(inName));
  if (engine && engine.exact && nums.length > 1) {
    for (const name of engine.exact.keys()) {
      if (!/(^| )\d+( |$)/.test(name)) continue;
      const more = inName(name);
      if (more.length && nums.some((n) => !out.has(n.index) && !more.includes(n.index))) more.forEach((i) => out.add(i));
    }
  }
  return out;
}

// "jacket 120?" and "can I afford a jacket for 120" ask. A name may well have a question mark in it: "misc? 20".
const ASKING = /^(can|could|should) i (still )?(afford|buy|get)\b *((a|an|the|this|that|some) )?/i;
const isQuestion = (line) => ASKING.test(line) || /[?？]$/.test(line) || /\d[?？]+\s/.test(line);

// "kopi 1.80", "12.50 lunch yesterday", "grab home 14.2 #transport", "dinner 120/4". `sum` is how an amount was worked
// out. `problem` says why there is no amount when something typed looks like one but can't be read for sure; nothing is
// guessed from it. `refund`: money back, to come off a purchase (see refunds.js). `ask`: a question, not to be logged
// (see afford.js).
export function parseQuick(text, engine, dec = 2, code = 'SGD') {
  let when = null;
  let tag = null;
  let refund = false;
  const words = [];
  let line = String(text || '').trim();
  const ask = isQuestion(line);
  if (ask) line = line.replace(ASKING, '').replace(/(\d)[?？]+(?=\s|$)/g, '$1').replace(/[\s?？]+$/, '');
  for (const t of line.split(/\s+/).filter(Boolean)) {
    const low = t.toLowerCase();
    if (low === 'today' || low === 'tdy') { when = 'today'; continue; }
    if (low === 'yesterday' || low === 'ytd' || low === 'yday') { when = 'yesterday'; continue; }
    if (/^refund(ed|s)?:?$/.test(low)) { refund = true; continue; }
    if (low.length > 1 && low[0] === '#') {
      const c = matchCategory(low.slice(1));
      if (c) { tag = c; continue; }
    }
    words.push(t);
  }
  const fixed = new Set([...nameNumbers(words, [], null), ...words.flatMap((w, i) => (NUMBER_NAMES.includes(normalize(w)) ? [i] : []))]);
  const { sums, stray, joined } = readSums(words, fixed, dec, code);
  let nums = [...sums];
  let bad = null; // the first word that looks like an amount and isn't one
  words.forEach((t, index) => {
    if (!/\d/.test(t) || sums.some((x) => index >= x.from && index <= x.to)) return;
    const r = readAmount(t, dec, code);
    if (r.cents) nums.push({ index, from: index, to: index, cents: r.cents, marked: r.marked, strong: r.marked || /[.,]\d{1,2}$/.test(t) });
    else if (!bad && r.error !== 'zero' && (r.error === 'currency' || /^[\d.,]+$/.test(t))) bad = { text: t, ...r };
  });
  nums.sort((a, b) => a.from - b.from);
  const named = nameNumbers(words, nums, engine);
  nums = nums.filter((n) => !named.has(n.index));
  // "dinner 120 for 4": how many it was for isn't the amount, as long as there is another number.
  const rest = nums.filter((n) => n.strong || !/^for$/i.test(words[n.from - 1] || ''));
  if (rest.length) nums = rest;
  const strong = nums.filter((n) => n.strong);
  const last = nums[nums.length - 1];
  let pick = strong[0] || last || null;
  let problem = '';
  let skip = new Set();
  // Two amounts, or a number that can't be told from one: "lunch 14 + kopi 2", "lunch 20 12/5".
  const plus = nums.findIndex((n, i) => joined.includes(n.index) && i < nums.length - 1);
  const both = strong.length > 1 ? strong : plus >= 0 ? nums.slice(plus) : !strong.length && last && last.sum && nums.length > 1 ? nums.slice(-2) : null;
  const typed = (n) => words.slice(n.from, n.to + 1).join(' ');
  // An amount that can't be used is never passed over for another number: "hotel usd120 2 nights" isn't S$2.
  const passedOver = bad && pick && (bad.error === 'currency' ? !pick.marked : !pick.strong);
  if (both) {
    problem = `Two amounts here, ${typed(both[0])} and ${typed(both[1])}. Log one at a time.`;
    pick = null;
  } else if (passedOver) pick = null;
  else if (pick && pick.bad) {
    bad = pick.bad;
    pick = null;
  } else if (stray || (pick && pick.problem)) {
    problem = (!stray && pick.problem) || 'Can\'t work that out. Write a share like "dinner 120/4".';
    pick = null;
  } else if (pick) {
    skip = new Set(words.map((_, i) => i).filter((i) => i >= pick.from && i <= pick.to));
    // "1200 jpy" or "usd 12": a currency written next to the amount.
    for (const i of [pick.from - 1, pick.to + 1]) {
      const cur = currencyAt(words, i, code);
      if (cur && cur !== code) {
        bad = { text: words[i], error: 'currency', currency: cur };
        pick = null;
      } else if (cur) skip.add(i);
    }
  }
  if (!pick && !problem && !bad) {
    // "kopi1.80" or "kopi$5": clearly a word and an amount with no space. "kopi2" could be a name, so it isn't split.
    const i = words.findIndex((w) => /^\p{L}[\p{L}'&.-]*?(s?\$\d[\d.,]*|\d[\d,]*\.\d{1,2})$/iu.test(w));
    if (i >= 0) {
      const [, word, tail] = /^(\p{L}[\p{L}'&.-]*?)(s?\$\d[\d.,]*|\d[\d,]*\.\d{1,2})$/iu.exec(words[i]);
      const r = readAmount(tail, dec, code);
      if (r.cents) {
        words[i] = word;
        pick = { index: -1, cents: r.cents };
      }
    } else if (words.some((w) => /^\p{L}+\d+$/u.test(w))) problem = `Put a space before the amount, like "kopi 1.80".`;
  }
  if (!pick && !problem && bad) {
    problem = bad.error === 'currency' ? `This ledger is in ${currencyName(code)}. Enter the amount in ${CURRENCIES[code][0]}.`
      : bad.error === 'decimals' ? `Use at most two decimals: "${bad.text}" could be read two ways.`
        : bad.error === 'large' ? 'That amount is too large.'
          : `"${bad.text}" isn't an amount. Write it like 1,234.50.`;
  }
  if (!pick && !problem && !refund && words.some((w) => /^[-–−]\D{0,3}\d/.test(w))) problem = 'Money back? Write it like "refund uniqlo 39.90".';
  let note = words.filter((_, i) => !(pick && skip.has(i))).join(' ').trim().slice(0, 80);
  if (ask) note = note.replace(/^(for|on) ((a|an|the|this|that|some) )?/i, '').replace(/ (for|at)$/i, ''); // "a jacket for 120"
  let cat = tag;
  let source = tag ? 'tag' : null;
  if (!cat && note) {
    const r = categorize(note, engine);
    if (r) { cat = r.cat; source = r.source; }
  }
  // Nothing matched: file it under Other rather than guess. One correction teaches it.
  if (!cat) { cat = 'other'; source = 'default'; }
  if (note) note = note.charAt(0).toUpperCase() + note.slice(1);
  return { cents: pick ? pick.cents : null, sum: (pick && pick.sum) || '', note, cat, when, source, problem, refund, ask: ask && !refund };
}

// A category or date picked in quick add belongs to the description it was picked for. Typing more of
// that description (or trimming it) keeps the pick; typing a different description starts afresh.
export function quickPickApplies(pickedNote, note) {
  const a = normalize(pickedNote);
  const b = normalize(note);
  if (!a || !b) return true;
  return a.startsWith(b) || b.startsWith(a);
}

// Everyday items logged at least twice in 60 days, most frequent first.
export function frequentItems(entries, today, limit = 6) {
  const since = isoDate(addDays(today, -60));
  const map = new Map();
  for (const e of entries) {
    if (e.date < since || !isFlex(e)) continue;
    const key = `${normalize(e.note)}|${e.cents}|${e.cat}`;
    const cur = map.get(key) || { note: e.note, cents: e.cents, cat: e.cat, count: 0, last: '' };
    cur.count += 1;
    if (e.date >= cur.last) { cur.last = e.date; cur.note = e.note; }
    map.set(key, cur);
  }
  return [...map.values()]
    .filter((x) => x.count >= 2)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit);
}

// What the empty field shows, a different one each time, so that what can be typed gets taught over time. narrow: only
// what fits on a small phone.
const HINTS = ['kopi 1.80', 'dinner 120/4', 'jacket 120?', 'grab 14.20 yesterday', 'dinner 50++', 'refund uniqlo 39.90', 'kopi 1.80 x3', 'taxi 18 #transport', '12.50 lunch'];
export function hintFor(n, narrow = false) {
  const list = narrow ? HINTS.filter((t) => t.length < 15) : HINTS;
  return `e.g. ${list[n % list.length]}`;
}
