// The top of the page: the date, the month as a scale under it, and the light over the page, which stands where today does.
import { els, h } from './dom.js';
import { entrance } from './opening.js';

// On opening, the mark writes itself, the date comes word by word, the days light up as far as today, and the light goes
// along with them (all of it CSS). The date is in words of its own only for as long as that takes.
const bar = els.dayScale.parentElement;
entrance(bar, {
  ms: 1200,
  reset: () => {
    const words = els.todayTitle.textContent.split(' ');
    els.todayTitle.replaceChildren(...words.flatMap((w, i) => [i ? ' ' : '', h('span', { style: `--i: ${i}` }, w)]));
  },
  paint: (t) => { if (t === Infinity) els.todayTitle.textContent = els.todayTitle.textContent; },
});
entrance(els.light, { ms: 1200, watch: bar });

let drawn = '';
export function renderDayScale(today) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();
  const key = `${y}-${m}-${d}`;
  if (key === drawn) return;
  drawn = key;
  const dim = new Date(y, m + 1, 0).getDate();
  const marks = Array.from({ length: dim }, (_, i) => {
    const day = i + 1;
    const cls = [day < d ? 'is-past' : day === d ? 'is-today' : '', new Date(y, m, day).getDay() === 1 ? 'is-monday' : ''].filter(Boolean).join(' ');
    return h('i', { class: cls || null, style: `--d: ${day <= d ? Math.round((420 * i) / Math.max(1, d - 1)) : 420}ms` });
  });
  els.dayScale.replaceChildren(...marks);
  els.light.style.setProperty('--sun', ((d - 0.5) / dim).toFixed(3));
}
