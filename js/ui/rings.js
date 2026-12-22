// The three rings on Today and their details.
import { paceStatus, todayStatus } from '../domain/insights.js';
import { compactWhole } from '../domain/money.js';
import { joinAnd, plural } from '../domain/text.js';
import { money, state, sym, whole } from '../state.js';
import { els, h } from './dom.js';
import { openSettings } from './settings-form.js';

const symSpan = () => h('span', { class: 'gauge-sym' }, sym());
function setRing(btn, opt) {
  const bar = btn.querySelector('.gauge-bar');
  // Over budget, the ring fills completely in the alert colour, so it reads as "past the limit"
  // rather than an empty, finished ring.
  bar.setAttribute('class', `gauge-bar lv-${opt.over ? 'alert' : opt.status.level}`);
  setArc(bar, opt.over ? 1 : opt.frac);
  setRingText(btn, opt);
}
function setArc(bar, share) {
  const frac = Math.max(0, Math.min(1, share || 0));
  bar.style.strokeDashoffset = String(100 - frac * 100);
  bar.style.opacity = frac > 0.001 ? '1' : '0'; // a round cap would leave a dot on an empty ring
}
function setRingText(btn, opt) {
  const value = btn.querySelector('.gauge-value');
  value.replaceChildren(...opt.value);
  value.classList.toggle('is-long', String(opt.value[opt.value.length - 1]).length > 4);
  const unit = btn.querySelector('.gauge-unit');
  unit.textContent = opt.unit;
  unit.classList.toggle('is-over', Boolean(opt.over));
  const st = btn.querySelector('.gauge-status');
  st.className = `gauge-status status lv-${opt.status.level}`;
  st.replaceChildren(h('i'), opt.status.word);
  btn.setAttribute('aria-label', opt.aria);
  btn.setAttribute('aria-expanded', String(state.ring === btn.dataset.ring));
}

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
      value: [symSpan(), compactWhole(Math.abs(ds.leftToday))],
      unit: over ? 'over' : 'left',
      status: t,
      aria: `Today: ${whole(Math.abs(ds.leftToday))} ${over ? 'over' : 'left'} of a ${whole(ds.allowance)} allowance. ${t.word}.`,
    });
  } else {
    setRing(els.ringToday, { frac: 0, value: [symSpan(), compactWhole(ds.flexToday)], unit: 'spent', status: t, aria: `Today: ${whole(ds.flexToday)} spent. No budget set.` });
  }

  const p = paceStatus(ds) || { level: 'none', word: 'No budget' };
  if (ds.budget) {
    const over = ds.leftMonth < 0;
    setRing(els.ringMonth, {
      frac: Math.max(0, ds.leftMonth) / ds.budget,
      over,
      value: [symSpan(), compactWhole(Math.abs(ds.leftMonth))],
      unit: over ? 'over' : 'left',
      status: p,
      aria: `This month: ${whole(Math.abs(ds.leftMonth))} ${over ? 'over' : 'left'} of a ${whole(ds.budget)} everyday budget. ${p.word}.`,
    });
  } else {
    setRing(els.ringMonth, { frac: 0, value: [symSpan(), compactWhole(ds.flexToDate)], unit: 'spent', status: p, aria: `This month: ${whole(ds.flexToDate)} spent. No budget set.` });
  }
  // The dot marks an even pace: a ring that reaches past it means you are under.
  els.ringTick.setAttribute('transform', `rotate(${((1 - ds.d / ds.dim) * 360).toFixed(1)} 60 60)`);
  els.ringTick.style.display = ds.budget ? '' : 'none';

  // This month with bills. The whole ring is what the month comes to so far plus the bills still due, so the open
  // end is what is still to come.
  const { paid, due } = billsSoFar(ds);
  const spent = ds.flexToDate + paid;
  const full = spent + due;
  const [billsArc, gapArc, dayArc] = ['is-bills', 'is-gap', 'is-everyday'].map((c) => els.ringBills.querySelector(`.${c}`));
  const daily = full ? ds.flexToDate / full : 0;
  const both = ds.flexToDate > 0 && paid > 0;
  setArc(billsArc, full && paid ? spent / full : 0);
  setArc(gapArc, both ? daily + 0.014 : 0);
  setArc(dayArc, daily);
  setRingText(els.ringBills, {
    value: [symSpan(), compactWhole(spent)],
    unit: 'spent',
    status: paid ? { level: 'bills', word: `${compactWhole(paid)} bills` } : { level: 'none', word: due ? 'None paid yet' : 'No bills' },
    aria: `With bills: ${whole(spent)} this month. ${whole(ds.flexToDate)} everyday, ${whole(paid)} in bills.${due ? ` ${whole(due)} in bills still to come.` : ''}`,
  });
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
  els.ringDetail.replaceChildren(...kids.filter(Boolean));
}

for (const ring of [els.ringToday, els.ringMonth, els.ringBills]) {
  ring.addEventListener('click', () => {
    state.ring = state.ring === ring.dataset.ring ? null : ring.dataset.ring;
    renderRings();
  });
}
