// The three rings on Today and their details.
import { paceStatus, todayStatus } from '../domain/insights.js';
import { compactWhole } from '../domain/money.js';
import { joinAnd, plural } from '../domain/text.js';
import { money, state, sym, whole } from '../state.js';
import { els, h } from './dom.js';
import { shareText } from './format.js';
import { glide, play, rise, soften, tween } from './motion.js';
import { eased, entrance } from './opening.js';
import { openSettings } from './settings-form.js';

const symSpan = () => h('span', { class: 'gauge-sym' }, sym());
function setRing(btn, opt) {
  const bar = btn.querySelector('.gauge-bar');
  // The ring fills as money is spent. Over budget it is full, and in the alert colour.
  const frac = opt.over ? 1 : opt.frac;
  bar.setAttribute('class', `gauge-bar lv-${opt.over ? 'alert' : opt.status.level}`);
  setRingText(btn, opt, (part) => {
    setArc(bar, part * frac, opt.frac != null);
    setHead(btn, part * frac);
  });
}
// starts: with nothing spent yet, a dot stands where the arc is going to begin.
function setArc(bar, share, starts = false) {
  const frac = Math.max(starts ? 0.0005 : 0, Math.min(1, share || 0));
  bar.style.strokeDashoffset = String(100 - frac * 100);
  bar.style.opacity = starts || frac > 0.001 ? '1' : '0'; // a round cap would leave a dot on an empty ring
}
// The same for an arc that begins further on: one dash with a gap longer than the ring, moved to where it begins.
function setPiece(bar, from, to) {
  const long = Math.max(0, to - from) * 100;
  bar.style.strokeDasharray = `${long.toFixed(2)} 200`;
  bar.style.strokeDashoffset = (long + 200 - from * 100).toFixed(2);
}
// From the end of one arc to the beginning of the next, as a share of the ring: a round end each, and a gap.
const APART = 0.035;
// The bead at the head of the arc: it rides along on the end of it.
function setHead(btn, share, all = share) {
  const head = btn.querySelector('.gauge-head');
  head.style.setProperty('--p', String(Math.max(0, Math.min(1, share || 0))));
  head.style.opacity = share > 0.02 && all < 0.995 ? '1' : '0'; // a full ring has no end
}
// The share of the whole, for the details. Only a full ring says 100%, and only an empty one 0%. Past ten times over,
// or with nothing to be a share of, it says nothing the amount doesn't.
const pctText = (part, all) => {
  if (all <= 0 || part >= 10 * all) return '';
  return part < all && part > 0.99 * all ? '99%' : shareText(part / all);
};
// How a ring is drawn part of the way through its entrance (1 = at rest), and what it last said.
const draws = new Map();
const said = new Map();
function setRingText(btn, opt, arcs) {
  // What was spent leads. The small print is the open part of the ring: what is left, over or due.
  const value = btn.querySelector('.gauge-value');
  const unit = btn.querySelector('.gauge-unit');
  const lead = h('span', null);
  const rest = h('b', null);
  const open = opt.rest != null;
  value.replaceChildren(symSpan(), lead);
  unit.replaceChildren(...(open ? [h('span', { class: 'gauge-sum' }, h('span', { class: 'gauge-cur' }, sym()), rest), ` ${opt.unit}`] : [opt.unit]));
  const write = (cents, left) => {
    lead.textContent = compactWhole(cents);
    if (open) rest.textContent = compactWhole(left);
  };
  draws.set(btn, (part) => {
    arcs(part);
    // As the ring fills, the small print comes down from the whole of it to what is left, or due.
    write(opt.cents * part, opt.over ? opt.rest * part : opt.rest + (opt.whole - opt.rest) * (1 - part));
  });
  unit.classList.toggle('is-over', Boolean(opt.over));
  const st = btn.querySelector('.gauge-status');
  st.className = `gauge-status status lv-${opt.status.level}`;
  st.replaceChildren(h('i'), opt.status.word);
  btn.className = `gauge lv-${opt.over ? 'alert' : opt.status.level}`;
  btn.setAttribute('aria-label', opt.aria);
  btn.setAttribute('aria-expanded', String(state.ring === btn.dataset.ring));

  // A changed figure runs on from what it shows while its arc moves (in CSS), and a ripple leaves the ring. Small
  // print of another kind, such as left turned into over, has nothing to run on from.
  const last = said.get(btn);
  const now = { sym: sym(), unit: opt.unit, sums: `${opt.cents}|${opt.rest}`, word: opt.status.word };
  said.set(btn, now);
  arcs(1);
  const follows = Boolean(last) && ringsIn.idle && last.sym === now.sym;
  const from = { cents: follows ? last.cents : opt.cents, rest: follows && last.unit === now.unit ? last.rest : opt.rest };
  tween(value, (p) => {
    now.cents = p === 1 ? opt.cents : from.cents + (opt.cents - from.cents) * p;
    now.rest = p === 1 ? opt.rest : from.rest + (opt.rest - from.rest) * p;
    write(now.cents, now.rest);
  }, from.cents === opt.cents && from.rest === opt.rest ? 0 : 600);
  if (!last || !ringsIn.idle) return;
  if (last.sums !== now.sums || last.unit !== now.unit || last.sym !== now.sym) ripple(btn);
  if (last.word !== now.word) soften(st);
}
const ripple = (btn, delay = 0) => play(btn.querySelector('.gauge-ping'), [{ opacity: 0.55, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.16)' }], { ms: 700, delay, kind: 'ripple', fill: 'none' });

// Something fell into a ring: it gives a little, and the ripple starts there and then. From there it passes on to the
// others that count it, too, instead of all of them answering before anything has landed.
export function landOn(btn, delay) {
  const rings = [...draws.keys()];
  for (const ring of rings) {
    const away = Math.abs(rings.indexOf(ring) - rings.indexOf(btn));
    if (!away || ring.querySelector('.gauge-ping').getAnimations().length) ripple(ring, delay + away * 110);
  }
  play(btn.querySelector('.gauge-viz'), [{ transform: 'none' }, { transform: 'scale(0.95)', offset: 0.3 }, { transform: 'none' }], { ms: 320, delay, kind: 'land' });
}

// On opening, the rings sweep round one after the other while their figures count up, and each lets go of a ripple as
// it comes to rest.
const ringsIn = entrance(els.gauges, {
  ms: 1300,
  threshold: 0.2,
  paint: (t) => {
    [...draws].forEach(([btn, draw], i) => {
      draw(eased(t, i * 110, 1000));
      if (t === Infinity) ripple(btn, i * 90);
    });
  },
});

// A ring that fills up to a budget: what was spent, and what that leaves.
const against = (spent, left, budget) => {
  const over = left < 0;
  return { over, cents: spent, frac: budget > 0 ? spent / budget : 0, rest: Math.abs(left), whole: budget, unit: over ? 'over' : 'left' };
};
const outcome = (r) => `${whole(r.rest)} ${r.over ? 'over' : 'left of'} a ${whole(r.whole)}`;

// This month's bills: gone out by today, and still to come (due, or logged with a later date).
const billsSoFar = (ds) => ({ paid: ds.billsPaid - ds.billsLater, due: ds.billsDue + ds.billsLater });
export function renderRings() {
  const ds = state.dash;
  const t = todayStatus(ds) || { level: 'none', word: 'No budget' };
  if (ds.budget) {
    const r = against(ds.flexToday, ds.leftToday, ds.allowance);
    setRing(els.ringToday, { ...r, status: t, aria: `Today: ${whole(r.cents)} spent, ${outcome(r)} allowance. ${t.word}.` });
  } else {
    setRing(els.ringToday, { cents: ds.flexToday, unit: 'spent', status: t, aria: `Today: ${whole(ds.flexToday)} spent. No budget set.` });
  }

  const p = paceStatus(ds) || { level: 'none', word: 'No budget' };
  if (ds.budget) {
    const r = against(ds.flexToDate, ds.leftMonth, ds.budget);
    setRing(els.ringMonth, { ...r, status: p, aria: `Without bills: ${whole(r.cents)} spent this month, ${outcome(r)} everyday budget. ${p.word}.` });
  } else {
    setRing(els.ringMonth, { cents: ds.flexToDate, unit: 'spent', status: p, aria: `Without bills: ${whole(ds.flexToDate)} spent this month. No budget set.` });
  }
  // The dot marks an even pace: a ring that has passed it means money goes faster than the month.
  els.ringTick.setAttribute('transform', `rotate(${((ds.d / ds.dim) * 360).toFixed(1)} 60 60)`);
  els.ringTick.style.display = ds.budget ? '' : 'none';

  // This month with bills. The whole ring is what the month comes to so far plus the bills still due, so the open
  // end is what is still to come.
  const { paid, due } = billsSoFar(ds);
  const spent = ds.flexToDate + paid;
  const full = spent + due;
  const [billsArc, dayArc] = ['is-bills', 'is-everyday'].map((c) => els.ringBills.querySelector(`.${c}`));
  const both = ds.flexToDate > 0 && paid > 0;
  // Each part shows, however small the other makes it, and the two never touch.
  const isDaily = full ? ds.flexToDate / full : 0;
  const daily = both ? Math.max(0.002, Math.min(isDaily, 1 - 2 * APART)) : isDaily;
  const billsFrom = both ? daily + APART : 0;
  setRingText(els.ringBills, {
    cents: spent,
    ...(due ? { rest: due, whole: due + paid, unit: 'due' } : { unit: 'spent' }),
    status: paid ? { level: 'bills', word: `${compactWhole(paid)} bills` } : { level: 'none', word: due ? 'None paid yet' : 'No bills' },
    aria: `With bills: ${whole(spent)} this month. ${whole(ds.flexToDate)} everyday, ${whole(paid)} in bills${paid ? ` (${pctText(paid, spent)})` : ''}.${due ? ` ${whole(due)} in bills still to come.` : ''}`,
  }, (part) => {
    // One sweep: everyday first, then on into the bills.
    const at = full ? (part * spent) / full : 0;
    const inBills = paid > 0 && (at > billsFrom || part === 1);
    const end = inBills ? Math.max(billsFrom, both ? Math.min(at, 1 - APART) : at) : Math.min(at, daily);
    setArc(dayArc, Math.min(at, daily), daily > 0 || !paid);
    setPiece(billsArc, billsFrom, inBills ? end : billsFrom);
    billsArc.style.opacity = inBills ? '1' : '0';
    setHead(els.ringBills, end, at);
  });
  // One size for all three, so their lines stand level.
  els.gauges.classList.toggle('has-long', [ds.flexToday, ds.flexToDate, spent].some((c) => compactWhole(c).length > 4));
  ringsIn.redrawn();
  renderRingDetail();
}

function renderRingDetail() {
  const ds = state.dash;
  const which = state.ring;
  els.ringDetail.hidden = !which;
  if (!which) return;
  const b = (text) => h('strong', null, text);
  const p = (...kids) => h('p', null, ...kids);
  const action = (label, run) => {
    const btn = h('button', { type: 'button', class: 'link-btn' }, label);
    btn.addEventListener('click', run);
    return btn;
  };
  const kids = [];
  if ((which === 'today' || which === 'month') && !ds.budget) {
    kids.push(
      p(b(money(ds.flexToday)), ' spent today, ', b(money(ds.flexToDate)), ' so far this month on everyday costs.'),
      p('With an everyday budget, this ring fills as you spend and shows what is left.'),
      action('Set a budget', () => openSettings('sBudget'))
    );
  } else if (which === 'today') {
    const used = pctText(ds.flexToday, ds.allowance);
    kids.push(
      p("Today's allowance is ", b(whole(ds.allowance)), `: your ${whole(ds.budget)} budget, less ${whole(ds.flexBefore + ds.flexLater)} already spent this month, spread over the ${plural(ds.daysLeft, 'day', 'days')} left. You've spent `, b(money(ds.flexToday)), ` today${used && `, ${used} of it`}. Bills aren't counted.`),
      p('Spend less and tomorrow gets more. Spend more and tomorrow gets less, so the month still adds up.')
    );
  } else if (which === 'month') {
    const used = pctText(ds.flexToDate, ds.budget);
    kids.push(
      p(b(whole(ds.flexToDate)), ` of your ${whole(ds.budget)} everyday budget is used${used && ` (${used})`}, with ${pctText(ds.d, ds.dim)} of the month gone.${ds.flexLater ? ` Another ${whole(ds.flexLater)} is logged for later this month.` : ''} The dot marks an even pace: a ring that has passed it means you're spending faster than that.`),
      p('At this rate you finish near ', b(`~${whole(ds.forecastFlex)}`), ". Bills aren't counted; the next ring adds them.")
    );
  } else {
    const { paid, due } = billsSoFar(ds);
    kids.push(
      p(b(money(ds.flexToDate)), ' everyday and ', b(money(paid)), ` in bills${paid ? ` (${pctText(paid, ds.flexToDate + paid)})` : ''}, ${money(ds.flexToDate + paid)} so far this month.${ds.jointPaid ? ` The ${whole(ds.jointPaid)} to the joint account is on top.` : ''}`),
      due ? p('The open part of the ring is ', b(money(due)), ' in bills still to come.') : ds.billRows.length ? p('Every bill due this month is paid.') : null
    );
    if (!ds.income) kids.push(action('Add take-home pay to see your savings rate', () => openSettings('sIncome')));
    else {
      const left = ds.income - ds.forecastTotal;
      kids.push(
        p(`Take-home ${whole(ds.income)}, less a forecast ${whole(ds.forecastTotal)} of spending (${joinAnd([`${whole(ds.forecastFlex)} everyday`, `${whole(ds.billsPaid + ds.billsDue)} in bills`, ds.jointPaid + ds.jointDue ? `${whole(ds.jointPaid + ds.jointDue)} to the joint account` : ''].filter(Boolean))}), leaves about `, b(whole(left)), left < 0 ? ' short: ' : ': ', 'a savings rate of ', b(`${Math.round(ds.savings * 100)}%`), '. A common benchmark is 20%.')
      );
    }
  }
  els.ringDetail.dataset.at = which;
  els.ringDetail.style.setProperty('--step', `${els.ringMonth.offsetLeft - els.ringToday.offsetLeft}px`);
  els.ringDetail.replaceChildren(...kids.filter(Boolean));
}

for (const ring of [els.ringToday, els.ringMonth, els.ringBills]) {
  ring.addEventListener('click', () => {
    const open = Boolean(state.ring);
    state.ring = state.ring === ring.dataset.ring ? null : ring.dataset.ring;
    glide(renderRings);
    // From one ring to the next the box stays, and only its words change.
    if (!open) rise(els.ringDetail);
    else for (const line of els.ringDetail.children) soften(line);
  });
}
