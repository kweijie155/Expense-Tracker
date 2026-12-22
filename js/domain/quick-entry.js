// Reading a typed entry such as "kopi 1.80", and the entries logged most often.
import { isFlex, matchCategory } from './categories.js';
import { categorize } from './categorize.js';
import { addDays, isoDate } from './dates.js';
import { parseAmount } from './money.js';
import { normalize } from './text.js';

// "kopi 1.80", "12.50 lunch yesterday", "grab home 14.2 #transport"
export function parseQuick(text, engine, dec = 2) {
  const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
  let when = null;
  let tag = null;
  const words = [];
  const nums = [];
  for (const t of tokens) {
    const low = t.toLowerCase();
    if (low === 'today' || low === 'tdy') { when = 'today'; continue; }
    if (low === 'yesterday' || low === 'ytd' || low === 'yday') { when = 'yesterday'; continue; }
    if (low.length > 1 && low[0] === '#') {
      const c = matchCategory(low.slice(1));
      if (c) { tag = c; continue; }
    }
    const cents = parseAmount(t, dec);
    if (cents != null) nums.push({ index: words.length, cents, strong: /[.$€£¥₱₫฿]|^(rm|rp)/i.test(t) });
    words.push(t);
  }
  const pick = nums.find((n) => n.strong) || nums[nums.length - 1] || null;
  let note = (pick ? words.filter((_, i) => i !== pick.index) : words).join(' ').trim().slice(0, 80);
  let cat = tag;
  let source = tag ? 'tag' : null;
  if (!cat && note) {
    const r = categorize(note, engine);
    if (r) { cat = r.cat; source = r.source; }
  }
  // Nothing matched: file it under Other rather than guess. One correction teaches it.
  if (!cat) { cat = 'other'; source = 'default'; }
  if (note) note = note.charAt(0).toUpperCase() + note.slice(1);
  return { cents: pick ? pick.cents : null, note, cat, when, source };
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
