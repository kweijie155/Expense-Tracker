// Picking a category for a description: your own history first, then the vocabulary.
import { normalize } from './text.js';
import { FUZZY, PHRASES, RIDE, STOP, VOCAB_MAP, WEAK } from './vocabulary.js';

function vocabCat(t) {
  if (!t) return null;
  const direct = VOCAB_MAP.get(t);
  if (direct) return direct;
  if (t.length > 4 && t.endsWith('ies')) {
    const c = VOCAB_MAP.get(t.slice(0, -3) + 'y');
    if (c) return c;
  }
  if (t.length > 3 && t.endsWith('es')) {
    const c = VOCAB_MAP.get(t.slice(0, -2));
    if (c) return c;
  }
  if (t.length > 3 && t.endsWith('s')) return VOCAB_MAP.get(t.slice(0, -1)) || null;
  return null;
}

// Edit distance with swapped neighbours counted as one edit. Stops early past max.
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

// Typos and short forms: "starbuks", "groc", "netfix". Only used when no word matched as typed.
// Answers are kept, so a long import that repeats the same words stays quick.
const fuzzySeen = new Map();
function fuzzyCat(t) {
  if (fuzzySeen.has(t)) return fuzzySeen.get(t);
  const c = fuzzyFind(t);
  if (fuzzySeen.size >= 5000) fuzzySeen.clear();
  fuzzySeen.set(t, c);
  return c;
}
function fuzzyFind(t) {
  if (t.length < 4 || !/^[a-z]+$/.test(t)) return null;
  const single = (cats) => (cats.size === 1 ? [...cats][0] : null);
  const prefixed = new Set();
  for (const w of FUZZY) if (w.length > t.length && w.startsWith(t)) prefixed.add(VOCAB_MAP.get(w));
  if (prefixed.size) return single(prefixed);
  if (t.length < 5) return null;
  const max = t.length >= 9 ? 2 : 1;
  let best = max + 1;
  let cats = new Set();
  for (const w of FUZZY) {
    const d = editDistance(t, w, max);
    if (d < best) {
      best = d;
      cats = new Set([VOCAB_MAP.get(w)]);
    } else if (d === best && d <= max) cats.add(VOCAB_MAP.get(w));
  }
  return best <= max ? single(cats) : null;
}

const useful = (w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w);

// What your own entries say about how you file things.
export function learnCategories(entries) {
  const exact = new Map();
  const firstCounts = new Map();
  const wordCounts = new Map();
  const bump = (map, w, cat) => {
    const c = map.get(w) || new Map();
    c.set(cat, (c.get(cat) || 0) + 1);
    map.set(w, c);
  };
  // Categories you picked yourself go last, so they win over automatic ones for the same description.
  const rank = (e) => (e.catSource === 'user' ? 1 : 0);
  const sorted = [...entries].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date) || a.created - b.created);
  for (const e of sorted) {
    // Filed under Other only because nothing matched: nothing to learn from it.
    if (e.cat === 'other' && e.catSource !== 'user') continue;
    const n = normalize(e.note);
    if (!n) continue;
    exact.set(n, e.cat);
    const toks = n.split(' ');
    if (useful(toks[0])) bump(firstCounts, toks[0], e.cat);
    for (const w of new Set(toks)) if (useful(w)) bump(wordCounts, w, e.cat);
  }
  // A word settles on a category once three in four of its uses agree.
  const settle = (map) => {
    const out = new Map();
    for (const [w, c] of map) {
      let top = null;
      let sum = 0;
      for (const [cat, count] of c) {
        sum += count;
        if (!top || count > top.count) top = { cat, count };
      }
      if (top.count / sum >= 0.75) out.set(w, top);
    }
    return out;
  };
  return { exact, first: settle(firstCounts), words: settle(wordCounts) };
}

// Your history first, then known names and words, then typos. Null when nothing fits.
export function categorize(note, engine, opts = {}) {
  const n = normalize(note);
  if (!n) return null;
  const known = engine && engine.exact.get(n);
  if (known) return { cat: known, source: 'history' };
  if (RIDE.test(n)) return { cat: 'transport', source: 'keyword' };
  const padded = ` ${n} `;
  for (const [phrase, cat] of PHRASES) if (padded.includes(` ${phrase} `)) return { cat, source: 'keyword' };
  const toks = n.split(' ');
  // The first specific word decides. A hint word like "grab" or "shopee" counts only when nothing more specific is there.
  let strong = null;
  let weak = null;
  for (const t of toks) {
    const c = vocabCat(t);
    if (!c) continue;
    if (!WEAK.has(t)) {
      strong = c;
      break;
    }
    weak = weak || c;
  }
  // How you filed descriptions that start with the same word. A word with a built-in meaning needs two.
  const first = engine && engine.first.get(toks[0]);
  if (first && (first.count >= 2 || !vocabCat(toks[0])) && !(strong && WEAK.has(toks[0]))) return { cat: first.cat, source: 'history' };
  if (strong || weak) return { cat: strong || weak, source: 'keyword' };
  if (opts.loose === false) return null;
  for (const t of toks) {
    const w = engine && engine.words.get(t);
    if (w && w.count >= 2) return { cat: w.cat, source: 'history' };
  }
  for (const t of toks) {
    const c = fuzzyCat(t);
    if (c) return { cat: c, source: 'fuzzy' };
  }
  return null;
}

// Entries in Other only because nothing matched, checked again against what has been learned since.
export function planSortOther(entries, engine) {
  const out = [];
  for (const e of entries) {
    if (e.cat !== 'other' || e.catSource === 'user') continue;
    const r = categorize(e.note, engine, { loose: false });
    if (r && r.cat !== 'other') out.push({ id: e.id, cat: r.cat });
  }
  return out;
}

// Other entries with the same description and category, that you haven't filed by hand.
export function similarEntries(entries, target, fromCat) {
  const n = normalize(target.note);
  return entries.filter((x) => x !== target && x.cat === fromCat && x.catSource !== 'user' && !x.billId && normalize(x.note) === n);
}
