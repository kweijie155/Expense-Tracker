// Everything worked out from the entries: the rings, a month in review, trends, the recap and one-offs.
import { billStatuses } from './bills.js';
import { byCents, isBill, isFlex, isJoint, LIMIT_CATS, OUTSIDE_CATS, total } from './categories.js';
import { dayOf, daysInMonth, isoDate, monthKey, pad, shiftMonth } from './dates.js';
import { normalize } from './text.js';

// The set joint account amount counts in every month from the one it was first set in (`since`, "YYYY-MM"),
// up to the current month. Transfers logged by hand only count when they add up to more.
const jointPlanFor = (plan, key, todayKey) => (plan && plan.set > 0 && plan.since && key >= plan.since && key <= todayKey ? plan.set : 0);

// Running total after each day, 1 to days, for one month's entries.
function runningTotals(list, days) {
  const out = Array.from({ length: days }, () => 0);
  for (const e of list) if (dayOf(e) <= days) out[dayOf(e) - 1] += e.cents;
  for (let i = 1; i < days; i++) out[i] += out[i - 1];
  return out;
}

// Everything the Today view needs, for the current month.
export function dashboard({ entries, bills, budget, income, joint = null, today }) {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const d = today.getDate();
  const dim = daysInMonth(y, m);
  const key = monthKey({ y, m });
  const tISO = isoDate(today);
  const month = entries.filter((e) => e.date.slice(0, 7) === key);
  const flex = month.filter(isFlex);
  const flexBefore = total(flex.filter((e) => e.date < tISO));
  const flexToday = total(flex.filter((e) => e.date === tISO));
  const flexLater = total(flex.filter((e) => e.date > tISO));
  const flexToDate = flexBefore + flexToday;
  const daysLeft = dim - d + 1;

  // Like for like: days 1..today of last month.
  const prev = shiftMonth({ y, m }, -1);
  const prevDays = daysInMonth(prev.y, prev.m);
  const cutoff = Math.min(d, prevDays);
  const prevKey = monthKey(prev);
  const prevFlex = entries.filter((e) => e.date.slice(0, 7) === prevKey && isFlex(e) && dayOf(e) <= cutoff);
  const prevToDate = total(prevFlex);
  const change = prevToDate > 0 ? (flexToDate - prevToDate) / prevToDate : null;

  const curCats = new Map();
  for (const e of flex) if (e.date <= tISO) curCats.set(e.cat, (curCats.get(e.cat) || 0) + e.cents);
  const prevCats = new Map();
  for (const e of prevFlex) prevCats.set(e.cat, (prevCats.get(e.cat) || 0) + e.cents);
  // The category that has moved most each way since the same days last month.
  let mover = null;
  let faller = null;
  for (const cat of new Set([...curCats.keys(), ...prevCats.keys()])) {
    const cents = curCats.get(cat) || 0;
    const before = prevCats.get(cat) || 0;
    const delta = cents - before;
    const row = { cat, cents, before, delta, pct: before > 0 ? delta / before : null };
    if (delta > 0 && (!mover || delta > mover.delta)) mover = row;
    if (delta < 0 && (!faller || delta < faller.delta)) faller = row;
  }
  const topCat = [...curCats].map(([cat, cents]) => ({ cat, cents })).sort(byCents)[0] || null;
  // Running everyday totals, day by day: this month up to today, last month up to the same day.
  const path = runningTotals(flex.filter((e) => e.date <= tISO), d);
  const prevPath = runningTotals(prevFlex, cutoff);

  const forecastFlex = Math.round(flexToDate + flexLater + (flexToDate / d) * (dim - d));
  const billRows = billStatuses(bills, entries, today);
  const billsPaid = total(month.filter(isBill));
  // Logged with a date still to come: in the month, but not spent yet.
  const billsLater = total(month.filter((e) => isBill(e) && e.date > tISO));
  const billsDue = billRows.filter((b) => b.dueThisMonth && !b.paid).reduce((s, b) => s + b.cents, 0);
  const jointPaid = total(month.filter(isJoint));
  const jointSet = joint > 0 ? joint : null;
  const jointDue = jointSet ? Math.max(0, jointSet - jointPaid) : 0;
  const forecastTotal = forecastFlex + billsPaid + billsDue + jointPaid + jointDue;

  const out = {
    y, m, d, dim, daysLeft, tISO,
    budget: budget > 0 ? budget : null,
    income: income > 0 ? income : null,
    flexBefore, flexToday, flexLater, flexToDate,
    prev, cutoff, partial: cutoff < prevDays, prevToDate, change, mover, faller, topCat, path, prevPath,
    forecastFlex, billRows, billsPaid, billsLater, billsDue, jointSet, jointPaid, jointDue, forecastTotal,
    savings: income > 0 ? (income - forecastTotal) / income : null,
    allowance: null, leftToday: null, leftMonth: null, tomorrow: null, expected: null, pace: null,
  };
  if (out.budget) {
    // The allowance spreads what is left over the days left, so unspent money rolls into tomorrow.
    out.allowance = Math.max(0, budget - flexBefore - flexLater) / daysLeft;
    out.leftToday = out.allowance - flexToday;
    out.leftMonth = budget - flexToDate - flexLater;
    out.tomorrow = d < dim ? Math.max(0, out.leftMonth) / (dim - d) : null;
    out.expected = (budget * d) / dim;
    out.pace = flexToDate / out.expected;
  }
  return out;
}

// One ladder everywhere, as Oura does: On track, Fair, Pay attention.
export const LADDER = {
  good: { level: 'good', word: 'On track' },
  watch: { level: 'watch', word: 'Fair' },
  alert: { level: 'alert', word: 'Pay attention' },
};
export function paceStatus(ds) {
  if (!ds.budget) return null;
  if (ds.leftMonth < 0) return LADDER.alert;
  if (ds.pace <= 1.05) return LADDER.good;
  if (ds.pace <= 1.2 || ds.d <= 3) return LADDER.watch;
  return LADDER.alert;
}
export function todayStatus(ds) {
  if (!ds.budget) return null;
  if (ds.allowance <= 0) return LADDER.alert;
  if (ds.leftToday >= 0) return LADDER.good;
  if (-ds.leftToday <= ds.allowance * 0.25) return LADDER.watch;
  return LADDER.alert;
}
export function savingsStatus(rate) {
  if (rate == null) return null;
  if (rate >= 0.2) return LADDER.good;
  if (rate >= 0.1) return LADDER.watch;
  return LADDER.alert;
}

export function monthReview(entries, view, today, jointPlan = null) {
  const key = monthKey(view);
  const todayKey = monthKey({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const isCurrent = key === todayKey;
  const isFuture = key > todayKey;
  const dim = daysInMonth(view.y, view.m);
  const d = isCurrent ? today.getDate() : dim;
  const inMonth = entries.filter((e) => e.date.slice(0, 7) === key);
  const flex = inMonth.filter(isFlex);
  const daily = Array.from({ length: dim }, () => 0);
  for (const e of flex) daily[dayOf(e) - 1] += e.cents;
  const prev = shiftMonth(view, -1);
  const prevDays = daysInMonth(prev.y, prev.m);
  const cutoff = isCurrent ? Math.min(d, prevDays) : prevDays;
  const prevKey = monthKey(prev);
  // Last month up to the same day, by category (bills under "bills").
  const prevByCat = new Map();
  for (const e of entries) if (e.date.slice(0, 7) === prevKey && dayOf(e) <= cutoff) prevByCat.set(e.cat, (prevByCat.get(e.cat) || 0) + e.cents);
  const byCat = new Map();
  const cmpByCat = new Map();
  const countByCat = new Map();
  for (const e of inMonth) {
    byCat.set(e.cat, (byCat.get(e.cat) || 0) + e.cents);
    countByCat.set(e.cat, (countByCat.get(e.cat) || 0) + 1);
    if (!isCurrent || dayOf(e) <= d) cmpByCat.set(e.cat, (cmpByCat.get(e.cat) || 0) + e.cents);
  }
  const flexTotal = total(flex);
  const row = (cat, base) => {
    const cents = byCat.get(cat) || 0;
    const before = prevByCat.get(cat) || 0;
    const now = cmpByCat.get(cat) || 0;
    return { cat, cents, count: countByCat.get(cat) || 0, share: base ? cents / base : 0, before, now, change: before > 0 ? (now - before) / before : null };
  };
  const cats = [...byCat.keys()].filter((c) => !OUTSIDE_CATS.includes(c)).map((c) => row(c, flexTotal)).sort(byCents);
  const bills = row('bills', 0);
  const joint = row('joint', 0);
  const planned = jointPlanFor(jointPlan, key, todayKey);
  if (planned > joint.cents) {
    joint.cents = planned;
    joint.auto = true;
    const prevPlanned = jointPlanFor(jointPlan, prevKey, todayKey);
    if (prevPlanned > joint.before) joint.before = prevPlanned;
    joint.now = planned;
    joint.change = joint.before > 0 ? (joint.now - joint.before) / joint.before : null;
  }
  return {
    key, isCurrent, isFuture, dim, d, inMonth, flexTotal, daily, cats, prev, cutoff,
    partial: isCurrent && cutoff < prevDays,
    billsTotal: bills.cents,
    bills,
    jointTotal: joint.cents,
    joint,
  };
}

// The month by category: everyday spending, everyday with bills, or everything (bills and the joint account too).
export const SCOPES = ['everyday', 'all', 'everything'];
export const scopeHasBills = (scope) => scope === 'all' || scope === 'everything';
export const scopeHasJoint = (scope) => scope === 'everything';
export function categorySummary(rv, scope) {
  const rows = rv.cats.map((c) => ({ ...c }));
  if (scopeHasBills(scope) && rv.bills.cents) rows.push({ ...rv.bills });
  if (scopeHasJoint(scope) && rv.joint.cents) rows.push({ ...rv.joint });
  const sum = rows.reduce((s, r) => s + r.cents, 0);
  for (const r of rows) r.share = sum ? r.cents / sum : 0;
  rows.sort(byCents);
  return { rows, total: sum, count: rows.reduce((s, r) => s + r.count, 0) };
}

// Spending on each day of the month, for the same switch as the categories, or for one category if one is picked.
export function dayTotals(rv, scope, cat = null) {
  const wanted = (e) => (cat ? e.cat === cat : isFlex(e) || (isBill(e) && scopeHasBills(scope)) || (isJoint(e) && scopeHasJoint(scope)));
  const out = Array.from({ length: rv.dim }, () => 0);
  for (const e of rv.inMonth) if (wanted(e)) out[dayOf(e) - 1] += e.cents;
  return out;
}

// Each capped category in one month: spent so far, the cap, and how that compares with the days gone.
export function limitRows(entries, limits, view, today) {
  const key = monthKey(view);
  const todayKey = monthKey({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const dim = daysInMonth(view.y, view.m);
  const d = key === todayKey ? today.getDate() : key < todayKey ? dim : 0;
  const spent = new Map();
  for (const e of entries) if (e.date.slice(0, 7) === key && isFlex(e)) spent.set(e.cat, (spent.get(e.cat) || 0) + e.cents);
  return LIMIT_CATS.filter((c) => limits && limits[c] > 0).map((cat) => {
    const limit = limits[cat];
    const cents = spent.get(cat) || 0;
    const used = cents / limit;
    const expected = d / dim;
    let level = 'good';
    if (cents > limit) level = 'alert';
    else if (used >= 0.9 || (d < dim && used > expected + 0.15)) level = 'watch';
    return { cat, limit, cents, used, left: limit - cents, level, daysLeft: dim - d };
  });
}

// Everyday, bills and the joint account per month for the n months ending at `end`, oldest first.
export function monthTrend(entries, end, n = 6, jointPlan = null) {
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const v = shiftMonth(end, -i);
    months.push({ y: v.y, m: v.m, key: monthKey(v), flex: 0, bills: 0, joint: 0, count: 0 });
  }
  const at = new Map(months.map((x) => [x.key, x]));
  for (const e of entries) {
    const row = at.get(e.date.slice(0, 7));
    if (!row) continue;
    if (isFlex(e)) row.flex += e.cents;
    else if (isJoint(e)) row.joint += e.cents;
    else row.bills += e.cents;
    row.count += 1;
  }
  for (const x of months) {
    const planned = jointPlanFor(jointPlan, x.key, monthKey(end));
    if (planned > x.joint) x.joint = planned;
  }
  // The average leaves out the month in progress and months with nothing logged.
  const done = months.slice(0, -1).filter((x) => x.count > 0);
  const avgFlex = done.length ? Math.round(done.reduce((s, x) => s + x.flex, 0) / done.length) : null;
  return { months, avgFlex, avgOver: done.length };
}

// The first day of a month (1 to 31) that was tracked: the 1st, unless the ledger only began during that month.
// Past the end of the month when it began later still.
export function firstTracked(entries, key) {
  let first = '';
  for (const e of entries) if (!first || e.date < first) first = e.date;
  if (!first || first.slice(0, 7) < key) return 1;
  return first.slice(0, 7) === key ? Number(first.slice(8, 10)) : 32;
}

// A finished month at a glance: everyday spending against the budget and the month before (whole months),
// where it went, bills and the joint account, and the shape of the days. Null when nothing was logged.
export function monthRecap(entries, view, { budget = null, income = null, jointPlan = null, today } = {}) {
  const key = monthKey(view);
  const todayKey = monthKey({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const inMonth = entries.filter((e) => e.date.slice(0, 7) === key);
  if (!inMonth.length) return null;
  const prev = shiftMonth(view, -1);
  const prevKey = monthKey(prev);
  const flexList = inMonth.filter(isFlex);
  const flex = total(flexList);
  const prevFlexList = entries.filter((e) => e.date.slice(0, 7) === prevKey && isFlex(e));
  const prevFlex = total(prevFlexList);
  const sumBy = (list) => {
    const m = new Map();
    for (const e of list) m.set(e.cat, (m.get(e.cat) || 0) + e.cents);
    return m;
  };
  const cur = sumBy(flexList);
  const before = sumBy(prevFlexList);
  const top = [...cur.entries()]
    .map(([cat, cents]) => {
      const b = before.get(cat) || 0;
      return { cat, cents, share: flex ? cents / flex : 0, before: b, change: b > 0 ? (cents - b) / b : null };
    })
    .sort(byCents)
    .slice(0, 3);
  let rise = null;
  for (const [cat, cents] of cur) {
    const delta = cents - (before.get(cat) || 0);
    if (delta > 0 && (!rise || delta > rise.delta)) rise = { cat, cents, before: before.get(cat) || 0, delta };
  }
  const billList = inMonth.filter(isBill);
  const bills = total(billList);
  const joint = Math.max(total(inMonth.filter(isJoint)), jointPlanFor(jointPlan, key, todayKey));
  const dim = daysInMonth(view.y, view.m);
  const daily = Array.from({ length: dim }, () => 0);
  for (const e of flexList) daily[dayOf(e) - 1] += e.cents;
  let busiest = null;
  daily.forEach((cents, i) => {
    if (cents > 0 && (!busiest || cents > busiest.cents)) busiest = { date: `${key}-${pad(i + 1)}`, cents };
  });
  const out = flex + bills + joint;
  // Days before the very first entry weren't tracked, so they don't count as days without spending.
  const from = firstTracked(entries, key);
  return {
    key, view, prev, dim, count: inMonth.length,
    flex, budget: budget > 0 ? budget : null, budgetLeft: budget > 0 ? budget - flex : null,
    prevFlex, change: prevFlex > 0 ? (flex - prevFlex) / prevFlex : null,
    top, rise, bills, billCount: billList.length, joint, out,
    savings: income > 0 ? (income - out) / income : null,
    daily, busiest, trackedDays: dim - from + 1, noSpendDays: daily.filter((c, i) => c === 0 && i + 1 >= from).length, perDay: flex / dim,
  };
}

// Big one-offs in a month: everyday entries under a name logged in no other month, at most twice, and large
// for this ledger (at least 50, three times a typical entry and 5% of an ordinary month). Biggest first.
export function bigOneOffs(entries, view, limit = 5) {
  const key = monthKey(view);
  const prevKey = monthKey(shiftMonth(view, -1));
  const monthOf = (e) => e.date.slice(0, 7);
  const flex = entries.filter(isFlex);
  const cur = flex.filter((e) => monthOf(e) === key);
  const elsewhere = new Set(entries.filter((e) => monthOf(e) !== key).map((e) => normalize(e.note)));
  const times = new Map();
  for (const e of cur) times.set(normalize(e.note), (times.get(normalize(e.note)) || 0) + 1);
  const sum = total(cur);
  const prev = flex.filter((e) => monthOf(e) === prevKey);
  const usual = total(cur.filter((e) => elsewhere.has(normalize(e.note))));
  const month = prev.length ? Math.max(total(prev), usual) : sum;
  const sizes = [...cur, ...prev].map((e) => e.cents).sort((a, b) => a - b);
  const typical = sizes.length ? sizes[Math.floor((sizes.length - 1) / 2)] : 0;
  const min = Math.max(5000, typical * 3, month * 0.05);
  const all = cur
    .filter((e) => e.cents >= min && !elsewhere.has(normalize(e.note)) && times.get(normalize(e.note)) <= 2)
    .sort((a, b) => b.cents - a.cents || a.date.localeCompare(b.date));
  const items = all.slice(0, limit);
  return { items, more: all.length - items.length, total: total(items), share: sum ? total(items) / sum : 0 };
}
