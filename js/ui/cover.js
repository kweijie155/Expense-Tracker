// A sheet or the lock screen covers what is behind it. What is covered can't be tapped, tabbed to or read out until it
// shows again. Both can be up at once, so each only says whether it is there.
import { els } from './dom.js';

const up = { sheet: false, lock: false };
const page = [document.querySelector('.shell'), els.tabbar];

export function cover(what, on) {
  up[what] = on;
  for (const el of page) el.inert = up.sheet || up.lock;
  for (const el of [els.sheet, els.toast]) el.inert = up.lock;
}
