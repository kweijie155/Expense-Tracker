// The month as a scale under the date, and the light over the page, which stands where today does.
import { els, h } from './dom.js';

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
