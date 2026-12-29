// A chart on its way from how it was drawn last to how it is now: its lines bend over and its marks slide along.
import { tween } from '../ui/motion.js';

// As many points as asked for, evenly along the line.
function spread(pts, n) {
  return Array.from({ length: n }, (_, i) => {
    const at = ((pts.length - 1) * i) / (n - 1);
    const [a, b] = [pts[Math.floor(at)], pts[Math.ceil(at)]];
    return a.map((v, k) => v + (b[k] - v) * (at % 1));
  });
}
function mix(a, b, p) {
  if (a == null || b == null) return b;
  if (typeof b === 'number') return a + (b - a) * p;
  const n = Math.max(a.length, b.length, 2);
  const from = spread(a, n);
  return spread(b, n).map((pt, i) => pt.map((v, k) => from[i][k] + (v - from[i][k]) * p));
}

// shape: what the drawing is made of, by name: a number (a height), a line of points, or null for what isn't there.
// paint(shape) draws one. Without a shape from before, or with no time, it is simply drawn.
const shown = new WeakMap();
export function morph(host, shape, paint, ms) {
  const from = shown.get(host);
  tween(host, (p) => {
    const now = p === 1 || !from ? shape : Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, mix(from[k], v, p)]));
    shown.set(host, now);
    paint(now);
  }, from ? ms : 0);
  return Boolean(from);
}
export const forget = (host) => shown.delete(host);
