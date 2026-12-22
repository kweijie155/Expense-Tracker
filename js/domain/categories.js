// The categories: names, colours, which count as everyday spending, and the ones that can have a limit.
import { normalize } from './text.js';

export const CATEGORIES = [
  ['food', 'Food'],
  ['groceries', 'Groceries'],
  ['transport', 'Transport'],
  ['bills', 'Bills'],
  ['joint', 'Joint account'],
  ['shopping', 'Shopping'],
  ['health', 'Health & care'],
  ['leisure', 'Leisure'],
  ['travel', 'Travel'],
  ['family', 'Family'],
  ['gifts', 'Gifts'],
  ['other', 'Other'],
];
export const CAT_LABEL = Object.fromEntries(CATEGORIES);
// Words that name a category: for #tags and the Category column of an imported file.
const CAT_ALIASES = {
  fun: 'leisure', entertainment: 'leisure', hobbies: 'leisure', nightlife: 'leisure', alcohol: 'leisure', bars: 'leisure',
  dining: 'food', eat: 'food', drinks: 'food', restaurant: 'food', restaurants: 'food', coffee: 'food', cafe: 'food',
  sub: 'bills', subs: 'bills', subscription: 'bills', subscriptions: 'bills', utilities: 'bills', housing: 'bills', rent: 'bills', insurance: 'bills', education: 'bills', fees: 'bills', telco: 'bills', phone: 'bills', internet: 'bills', tax: 'bills', taxes: 'bills',
  med: 'health', medical: 'health', personal: 'health', care: 'health', beauty: 'health', fitness: 'health', wellness: 'health',
  clothes: 'shopping', home: 'shopping',
  holiday: 'travel', holidays: 'travel', trip: 'travel', trips: 'travel', vacation: 'travel', flights: 'travel', hotels: 'travel',
  gift: 'gifts', present: 'gifts', presents: 'gifts', donations: 'gifts', charity: 'gifts',
  parents: 'family', kids: 'family', children: 'family', childcare: 'family',
  taxi: 'transport', auto: 'transport', car: 'transport', fuel: 'transport', commute: 'transport', transportation: 'transport',
  supermarket: 'groceries', household: 'groceries',
  joint: 'joint', jointaccount: 'joint', 'joint-account': 'joint', ja: 'joint',
  misc: 'other', uncategorized: 'other', uncategorised: 'other', pets: 'other',
};

// Three groups: everyday spending, bills, and the set amount paid into the joint account each month.
export const OUTSIDE_CATS = ['bills', 'joint'];
export const isFlex = (e) => !OUTSIDE_CATS.includes(e.cat);
export const isBill = (e) => e.cat === 'bills';
export const isJoint = (e) => e.cat === 'joint';

export const total = (list) => list.reduce((s, e) => s + e.cents, 0);

export function matchCategory(word) {
  const w = String(word || '').trim().toLowerCase();
  if (!w) return null;
  if (CAT_ALIASES[w]) return CAT_ALIASES[w];
  const hit = CATEGORIES.find(([id, label]) => id.startsWith(w) || label.toLowerCase().startsWith(w));
  return hit ? hit[0] : null;
}

// "Food & Dining", "Auto & Transport", "Personal Care": the first word that names a category.
export function categoryFromText(text) {
  for (const t of normalize(text).split(' ')) {
    if (t.length < 3) continue;
    const c = matchCategory(t);
    if (c) return c;
  }
  return null;
}

// One month for the review column: daily totals and categories against last month.
export const byCents = (a, b) => b.cents - a.cents || a.cat.localeCompare(b.cat);

// Optional monthly caps for single everyday categories, in hundredths: { food: 40000 }.
export const LIMIT_CATS = CATEGORIES.map(([id]) => id).filter((id) => !OUTSIDE_CATS.includes(id));

// Category colours: the validated reference palette (dark steps), fixed per category so a colour always
// means the same thing. Grey is for Other.
export const CAT_COLOR = { food: '#d95926', groceries: '#008300', transport: '#3987e5', shopping: '#d55181', health: '#199e70', leisure: '#9085e9', travel: '#0094b8', family: '#9a6b3f', gifts: '#d1343b', other: '#898781', bills: '#c98500', joint: '#4a63b8' };
export const catName = (cat) => CAT_LABEL[cat] || 'Other';
