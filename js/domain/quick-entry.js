// Reading a typed entry such as "kopi 1.80", and the entries logged most often.
import { isFlex, matchCategory } from './categories.js';
import { categorize } from './categorize.js';
import { addDays, isoDate } from './dates.js';
import { CURRENCIES, currencyName, currencyOf, readAmount } from './money.js';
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

// "kopi 1.80", "12.50 lunch yesterday", "grab home 14.2 #transport". `problem` says why there is no amount when
// something typed looks like one but can't be read for sure; nothing is guessed from it.
export function parseQuick(text, engine, dec = 2, code = 'SGD') {
  let when = null;
  let tag = null;
  const words = [];
  for (const t of String(text || '').trim().split(/\s+/).filter(Boolean)) {
    const low = t.toLowerCase();
    if (low === 'today' || low === 'tdy') { when = 'today'; continue; }
    if (low === 'yesterday' || low === 'ytd' || low === 'yday') { when = 'yesterday'; continue; }
    if (low.length > 1 && low[0] === '#') {
      const c = matchCategory(low.slice(1));
      if (c) { tag = c; continue; }
    }
    words.push(t);
  }
  let nums = [];
  let bad = null; // the first word that looks like an amount and isn't one
  words.forEach((t, index) => {
    if (!/\d/.test(t)) return;
    const r = readAmount(t, dec, code);
    if (r.cents) nums.push({ index, cents: r.cents, marked: r.marked, strong: r.marked || /[.,]\d{1,2}$/.test(t) });
    else if (!bad && r.error !== 'zero' && (r.error === 'currency' || /^[\d.,]+$/.test(t))) bad = { text: t, ...r };
  });
  const named = nameNumbers(words, nums, engine);
  nums = nums.filter((n) => !named.has(n.index));
  const strong = nums.filter((n) => n.strong);
  let pick = strong[0] || nums[nums.length - 1] || null;
  let problem = '';
  let skip = new Set();
  // An amount that can't be used is never passed over for another number: "hotel usd120 2 nights" isn't S$2.
  const passedOver = bad && pick && (bad.error === 'currency' ? !pick.marked : !pick.strong);
  if (strong.length > 1) {
    problem = `Two amounts here, ${words[strong[0].index]} and ${words[strong[1].index]}. Log one at a time.`;
    pick = null;
  } else if (passedOver) pick = null;
  else if (pick) {
    skip = new Set([pick.index]);
    // "1200 jpy" or "usd 12": a currency written next to the amount.
    for (const i of [pick.index - 1, pick.index + 1]) {
      const w = words[i];
      const cur = w && /^([a-z]{3}|rm|rp|[^\w\s]|\w{1,2}\$)$/i.test(w) ? currencyOf(w, code) : null;
      if (cur && cur !== code) {
        bad = { text: w, error: 'currency', currency: cur };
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
  let note = words.filter((_, i) => !(pick && skip.has(i))).join(' ').trim().slice(0, 80);
  let cat = tag;
  let source = tag ? 'tag' : null;
  if (!cat && note) {
    const r = categorize(note, engine);
    if (r) { cat = r.cat; source = r.source; }
  }
  // Nothing matched: file it under Other rather than guess. One correction teaches it.
  if (!cat) { cat = 'other'; source = 'default'; }
  if (note) note = note.charAt(0).toUpperCase() + note.slice(1);
  return { cents: pick ? pick.cents : null, note, cat, when, source, problem };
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
