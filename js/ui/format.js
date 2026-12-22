// Dates and figures in words.
import { isoDate, parseISO } from '../domain/dates.js';
import { formatPct } from '../domain/money.js';
import { plural } from '../domain/text.js';
import { saving } from '../storage/ledger.js';
import { h } from './dom.js';

const monthDate = ({ y, m }) => new Date(y, m - 1, 1);
export const monthLong = (v) => monthDate(v).toLocaleDateString('en-GB', { month: 'long' });
export const monthShort = (v) => monthDate(v).toLocaleDateString('en-GB', { month: 'short' });
export const monthYear = (v) => monthDate(v).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const shortDate = (iso) => parseISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const weekdayDate = (iso) => parseISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const range = (cutoff, v) => `${cutoff === 1 ? '1' : `1-${cutoff}`} ${monthShort(v)}`;
export const arrowPct = (ratio) => [h('span', { 'aria-hidden': 'true' }, ratio > 0 ? '▲ ' : '▼ '), h('span', { class: 'sr-only' }, ratio > 0 ? 'up ' : 'down '), formatPct(ratio)];

export const shareText = (s) => (s > 0 && s < 0.005 ? '<1%' : `${Math.round(s * 100)}%`);

export const scopeName = (scope) => (scope === 'everything' ? 'Everything' : scope === 'all' ? 'Everyday and bills' : 'Everyday spending');

export const ago = (t) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const hrs = Math.round(m / 60);
  if (hrs < 24) return `${plural(hrs, 'hour', 'hours')} ago`;
  return `on ${shortDate(isoDate(new Date(t)))}`;
};

// Added to a confirmation when the change is on screen but not on the phone.
export const notSaved = () => (saving.why === 'blocked' ? 'Not saved: this browser is blocking storage.' : saving.why === 'full' ? "Not saved yet: this phone's storage for the app is full." : 'Not saved. Close the app and open it again.');
