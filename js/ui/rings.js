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
  // Over budget, the ring fills completely in the alert colour, so it reads as "past the limit"
  // rather than an empty, finished ring.
  bar.setAttribute('class', `gauge-bar lv-${opt.over ? 'alert' : opt.status.level}`);
  setRingText(btn, opt, (part) => {
    setArc(bar, part * (opt.over ? 1 : opt.frac));
    setHead(btn, opt.over ? 0 : part * opt.frac);
  });
}
function setArc(bar, share) {
  const frac = Math.max(0, Math.min(1, share || 0));
  bar.style.strokeDashoffset = String(100 - frac * 100);
  bar.style.opacity = frac > 0.001 ? '1' : '0'; // a round cap would leave a dot on an empty ring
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
// The share of the whole in the middle of a ring. Only a full ring says 100%, and only an empty one 0%.
const pctText = (share) => (share > 0.99 && share < 1 ? '99%' : shareText(share));
// How a ring is drawn part of the way through its entrance (1 = at rest), and what it last said.
const draws = new Map();
const said = new Map();
function setRingText(btn, opt, arcs) {
  // The share leads, with the amount under it. Nothing to be a share of: the amount leads.
  const value = btn.querySelector('.gauge-value');
  const unit = btn.querySelector('.gauge-unit');
  const lead = h('span', null);
  const amount = opt.pct == null ? lead : h('b', null);
  if (opt.pct == null) {
    value.replaceChildren(symSpan(), lead);
    unit.replaceChildren(opt.unit);
  } else {
    value.replaceChildren(lead, h('span', { class: 'gauge-pct' }, '%'));
    const sum = h('span', { class: 'gauge-sum' }, h('span', { class: 'gauge-cur' }, sym()), amount);
    unit.replaceChildren(...(opt.unit === 'of' ? ['of ', sum] : [sum, ` ${opt.unit}`]));
  }
  value.classList.toggle('is-long', opt.pct == null && compactWhole(opt.cents).length > 4);
  unit.classList.toggle('has-sum', opt.pct != null);
  const write = (cents, pct) => {
    amount.textContent = compactWhole(cents);
    if (opt.pct != null) lead.textContent = pctText(pct).slice(0, -1);
  };
  draws.set(btn, (part) => {
    arcs(part);
    write(opt.cents * part, opt.pct * part);
  });
  unit.classList.toggle('is-over', Boolean(opt.over));
  const st = btn.querySelector('.gauge-status');
  st.className = `gauge-status status lv-${opt.status.level}`;
  st.replaceChildren(h('i'), opt.status.word);
  btn.className = `gauge lv-${opt.over ? 'alert' : opt.status.level}`;
  btn.setAttribute('aria-label', opt.aria);
  btn.setAttribute('aria-expanded', String(state.ring === btn.dataset.ring));

  // A changed figure runs on from what it shows while its arc moves (in CSS), and a ripple leaves the ring. Another
  // kind of figure, such as left turned into over, has nothing to run on from.
  const last = said.get(btn);
  const now = { kind: `${opt.unit}|${opt.pct == null}|${sym()}`, to: opt.cents, word: opt.status.word };
  said.set(btn, now);
  arcs(1);
  const follows = Boolean(last) && ringsIn.idle && last.kind === now.kind;
  const from = follows ? { cents: last.cents, pct: last.pct } : { cents: opt.cents, pct: opt.pct };
  tween(value, (p) => {
    now.cents = p === 1 ? opt.cents : from.cents + (opt.cents - from.cents) * p;
    now.pct = p === 1 ? opt.pct : from.pct + (opt.pct - from.pct) * p;
    write(now.cents, now.pct);
  }, from.cents === opt.cents && from.pct === opt.pct ? 0 : 600);
  if (!last || !ringsIn.idle) return;
  if (last.to !== opt.cents || last.kind !== now.kind) ripple(btn);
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

// What is left (or over) against its whole. Four figures of per cent don't fit, and say nothing the amount doesn't.
const ratio = (left, all) => (all > 0 && left > -9.99 * all ? Math.abs(left) / all : null);
const share = (left, all) => (ratio(left, all) == null ? '' : `, ${pctText(ratio(left, all))}`);

// This month's bills: gone out by today, and still to come (due, or logged with a later date).
const billsSoFar = (ds) => ({ paid: ds.billsPaid - ds.billsLater, due: ds.billsDue + ds.billsLater });
export function renderRings() {
  const ds = state.dash;
  const t = todayStatus(ds) || { level: 'none', word: 'No budget' };
  if (ds.budget) {
    const over = ds.leftToday < 0;
    setRing(els.ringToday, {
      frac: ds.allowance > 0 ? Math.max(0, ds.leftToday) / ds.allowance : 0,
      over,
      cents: Math.abs(ds.leftToday),
      pct: ratio(ds.leftToday, ds.allowance),
      unit: over ? 'over' : 'left',
      status: t,
      aria: `Today: ${whole(Math.abs(ds.leftToday))} ${over ? 'over' : 'left'}${share(ds.leftToday, ds.allowance)} of a ${whole(ds.allowance)} allowance. ${t.word}.`,
    });
  } else {
    setRing(els.ringToday, { frac: 0, cents: ds.flexToday, unit: 'spent', status: t, aria: `Today: ${whole(ds.flexToday)} spent. No budget set.` });
  }

  const p = paceStatus(ds) || { level: 'none', word: 'No budget' };
  if (ds.budget) {
    const over = ds.leftMonth < 0;
    setRing(els.ringMonth, {
      frac: Math.max(0, ds.leftMonth) / ds.budget,
      over,
      cents: Math.abs(ds.leftMonth),
      pct: ratio(ds.leftMonth, ds.budget),
      unit: over ? 'over' : 'left',
      status: p,
      aria: `This month: ${whole(Math.abs(ds.leftMonth))} ${over ? 'over' : 'left'}${share(ds.leftMonth, ds.budget)} of a ${whole(ds.budget)} everyday budget. ${p.word}.`,
    });
  } else {
    setRing(els.ringMonth, { frac: 0, cents: ds.flexToDate, unit: 'spent', status: p, aria: `This month: ${whole(ds.flexToDate)} spent. No budget set.` });
  }
  // The dot marks an even pace: a ring that reaches past it means you are under.
  els.ringTick.setAttribute('transform', `rotate(${((1 - ds.d / ds.dim) * 360).toFixed(1)} 60 60)`);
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
    // Beside two rings that lead with an amount (no budget), so does this one.
    pct: ds.budget && paid ? paid / spent : null,
    unit: ds.budget && paid ? 'of' : 'spent',
    status: paid ? { level: 'bills', word: `${compactWhole(paid)} bills` } : { level: 'none', word: due ? 'None paid yet' : 'No bills' },
    aria: `With bills: ${whole(spent)} this month. ${whole(ds.flexToDate)} everyday, ${whole(paid)} in bills${paid ? ` (${pctText(paid / spent)})` : ''}.${due ? ` ${whole(due)} in bills still to come.` : ''}`,
  }, (part) => {
    // One sweep: everyday first, then on into the bills.
    const at = full ? (part * spent) / full : 0;
    const inBills = paid > 0 && (at > billsFrom || part === 1);
    const end = inBills ? Math.max(billsFrom, both ? Math.min(at, 1 - APART) : at) : Math.min(at, daily);
    setArc(dayArc, Math.min(at, daily));
    setPiece(billsArc, billsFrom, inBills ? end : billsFrom);
    billsArc.style.opacity = inBills ? '1' : '0';
    setHead(els.ringBills, end, at);
  });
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
      p('With an everyday budget, this ring shows what is left of it.'),
      action('Set a budget', () => openSettings('sBudget'))
    );
  } else if (which === 'today') {
    kids.push(
      p("Today's allowance is ", b(whole(ds.allowance)), `: your ${whole(ds.budget)} budget, less ${whole(ds.flexBefore + ds.flexLater)} already spent this month, spread over the ${plural(ds.daysLeft, 'day', 'days')} left. You've spent `, b(money(ds.flexToday)), ' today.'),
      p('Spend less and tomorrow gets more. Spend more and tomorrow gets less, so the month still adds up.')
    );
  } else if (which === 'month') {
    kids.push(
      p(b(whole(ds.flexToDate)), ` of your ${whole(ds.budget)} everyday budget is used (${Math.round((ds.flexToDate / ds.budget) * 100)}%), with ${Math.round((ds.d / ds.dim) * 100)}% of the month gone. The ring drains as you spend; the dot marks an even pace, so a ring reaching past it means you're under.`),
      p('At this rate you finish near ', b(`~${whole(ds.forecastFlex)}`), '. Bills are tracked separately.')
    );
  } else {
    const { paid, due } = billsSoFar(ds);
    kids.push(
      p(b(money(ds.flexToDate)), ' everyday and ', b(money(paid)), ` in bills, ${money(ds.flexToDate + paid)} so far this month.${ds.jointPaid ? ` The ${whole(ds.jointPaid)} to the joint account is on top.` : ''}`),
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
