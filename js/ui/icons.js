// The drawings: one line each on a 24-unit grid, in a round tile. A category's tile holds a little of its colour and the
// line is the same colour, lighter (6.6:1 or more on its tile). They say nothing the words next to them don't.
import { CAT_COLOR } from '../domain/categories.js';
import { h, sv } from './dom.js';

const LINES = {
  food: 'M3.8 12.2h16.4a8.2 8.2 0 0 1-5.3 7.3v.3H9.1v-.3a8.2 8.2 0 0 1-5.3-7.3zM12.6 8.9l6.6-4.7M9.2 8.9l5.4-5.6',
  groceries: 'M3.9 10.2h16.2l-1.5 7.9a2.2 2.2 0 0 1-2.2 1.8H7.6a2.2 2.2 0 0 1-2.2-1.8zM7.8 10l3-5.6M16.2 10l-3-5.6M9.9 13.6v2.9M14.1 13.6v2.9',
  transport: 'M8.2 3.8h7.6a2.6 2.6 0 0 1 2.6 2.6v8.2a3 3 0 0 1-3 3H8.6a3 3 0 0 1-3-3V6.4a2.6 2.6 0 0 1 2.6-2.6zM5.6 11.2h12.8M8.9 14.4h.01M15.1 14.4h.01M9.2 17.8l-1.9 2.7M14.8 17.8l1.9 2.7',
  bills: 'M6.2 3.8h11.6v16.4l-1.95-1.4-1.95 1.4L12 18.8l-1.9 1.4-1.95-1.4-1.95 1.4zM9.4 8.4h5.2M9.4 12.1h5.2',
  joint: 'M14.2 12a4.9 4.9 0 1 1-9.8 0 4.9 4.9 0 0 1 9.8 0zM19.6 12a4.9 4.9 0 1 1-9.8 0 4.9 4.9 0 0 1 9.8 0z',
  shopping: 'M6.3 8.2h11.4l.9 10a1.9 1.9 0 0 1-1.9 2.1H7.3a1.9 1.9 0 0 1-1.9-2.1zM9 10.6V7.1a3 3 0 0 1 6 0v3.5',
  health: 'M12 19.8S4.2 15.3 4.2 9.7A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7.8 2.2c0 5.6-7.8 10.1-7.8 10.1z',
  leisure: 'M4 8.3a1.8 1.8 0 0 1 1.8-1.8h12.4A1.8 1.8 0 0 1 20 8.3v1.6a2.1 2.1 0 0 0 0 4.2v1.6a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 15.7v-1.6a2.1 2.1 0 0 0 0-4.2zM14.4 9.4v.8M14.4 13.8v.8',
  travel: 'M10.3 13.7 4.3 11.6l1.5-1.5 6 .4 4.6-4.6c.9-.9 2.2-1.3 2.9-.6s.3 2-.6 2.9l-4.6 4.6.4 6-1.5 1.5-2.7-6.6zM10.3 13.7l-3.2 3.2M7.4 16.6l-2.6-.3M7.4 16.6l.3 2.6',
  family: 'M11.7 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM18.7 9.4a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM3.2 18.9c0-3.2 2.4-5.4 5.5-5.4s5.5 2.2 5.5 5.4M16.6 14.3c2.5.1 4.2 1.9 4.2 4.6',
  gifts: 'M5.2 11.6h13.6v7a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6zM3.9 8h16.2v3.6H3.9zM12 8v12.2M12 8S10.9 3.9 8.5 3.9a2 2 0 0 0-1.9 2.1C6.6 7.3 7.5 8 8.6 8H12zM12 8s1.1-4.1 3.5-4.1A2 2 0 0 1 17.4 6c0 1.3-.9 2-2 2H12z',
  other: 'M6.4 12h.01M12 12h.01M17.6 12h.01',
  // The recap's rows that aren't a category.
  everyday: 'M12 7.6a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8zM12 3.4v1.2M12 19.4v1.2M3.4 12h1.2M19.4 12h1.2M5.9 5.9l.85.85M17.25 17.25l.85.85M5.9 18.1l.85-.85M17.25 6.75l.85-.85',
  versus: 'M8 19.5v-15M8 4.5 4.6 8M8 4.5 11.4 8M16 4.5v15M16 19.5 12.6 16M16 19.5l3.4-3.5',
  rise: 'M4 16.8l5.2-5.2 3.4 3.4L20 7.6M14.8 7.4H20v5.2',
  saved: 'M12 20.2v-8.4M12 14.6c0-3.6 2.6-6.2 7.4-6.2 0 4.4-2.8 6.6-7.4 6.2zM12 11.8C12 8 9.6 5.2 4.6 5c0 4.6 2.8 7 7.4 6.8z',
  quiet: 'M19.6 14.2A8 8 0 0 1 9.8 4.4a8 8 0 1 0 9.8 9.8z',
  busiest: 'M12 3.6c.6 3.2 4.9 4.9 4.9 9.6a4.9 4.9 0 0 1-9.8 0c0-2 .9-3.3 1.9-4.3.2 1.5.9 2.3 1.7 2.6-.4-3 .2-5.8 1.3-7.9z',
  // Settings and what is in it.
  settings: 'M4 8h8.2M16.8 8H20M4 16h3.2M11.8 16H20M16.8 8a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM11.8 16a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z',
  data: 'M19.2 7c0 1.7-3 3-7.2 3S4.8 8.7 4.8 7 7.8 4 12 4s7.2 1.3 7.2 3zM4.8 7v5c0 1.7 3 3 7.2 3s7.2-1.3 7.2-3V7M4.8 12v5c0 1.7 3 3 7.2 3s7.2-1.3 7.2-3v-5',
  backup: 'M12 4v9.8M8.2 10l3.8 3.8 3.8-3.8M4.4 14.8v3A2.2 2.2 0 0 0 6.6 20h10.8a2.2 2.2 0 0 0 2.2-2.2v-3',
  restore: 'M12 14V4.2M8.2 8 12 4.2 15.8 8M4.4 14.8v3A2.2 2.2 0 0 0 6.6 20h10.8a2.2 2.2 0 0 0 2.2-2.2v-3',
  csv: 'M7 3.8h6.6l4.8 4.8v10a1.6 1.6 0 0 1-1.6 1.6H7a1.6 1.6 0 0 1-1.6-1.6V5.4A1.6 1.6 0 0 1 7 3.8zM13.4 4v4.8h4.8M8.8 12.8h6.4M8.8 16.2h6.4',
  paste: 'M8.6 5.2H7A1.8 1.8 0 0 0 5.2 7v11.2A1.8 1.8 0 0 0 7 20h10a1.8 1.8 0 0 0 1.8-1.8V7A1.8 1.8 0 0 0 17 5.2h-1.6M9.8 3.6h4.4a1 1 0 0 1 1 1v1.6a1 1 0 0 1-1 1H9.8a1 1 0 0 1-1-1V4.6a1 1 0 0 1 1-1zM9 12h6M9 15.6h4',
  sheet: 'M5.6 4.2h12.8A1.6 1.6 0 0 1 20 5.8v12.4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.2V5.8a1.6 1.6 0 0 1 1.6-1.6zM4 9.4h16M4 14.6h16M9.6 9.4v10.4',
  lock: 'M7 10.6h10a1.8 1.8 0 0 1 1.8 1.8v6a1.8 1.8 0 0 1-1.8 1.8H7a1.8 1.8 0 0 1-1.8-1.8v-6A1.8 1.8 0 0 1 7 10.6zM8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6M12 14.4v1.8',
};
// CAT_COLOR, lighter.
const LIT = { food: '#ffad90', groceries: '#9cd697', transport: '#9cc7ff', shopping: '#fda7c0', health: '#80dab1', leisure: '#bfbbfe', travel: '#70d3f6', family: '#ecb88b', gifts: '#feaba5', other: '#c6c4be', bills: '#eeba75', joint: '#acc2ff' };

export function lineIcon(name) {
  const svg = sv('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svg.append(sv('path', { d: LINES[name] || LINES.other }));
  return svg;
}
// A category's colour and its lighter shade, for whatever is drawn in both.
export const shades = (cat) => (CAT_COLOR[cat] ? `--sw: ${CAT_COLOR[cat]}; --lit: ${LIT[cat]}` : null);
// The tile. Not a category: a plain one.
export const coin = (name) => h('span', { class: 'coin', style: shades(name), data: { of: name }, 'aria-hidden': 'true' }, lineIcon(name));
