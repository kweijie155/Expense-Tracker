// The message at the foot of the screen, with an optional action. It comes up from the bottom edge and goes back there:
// by itself, or pushed down with a finger.
import { els, mqReduce } from './dom.js';

let toastTimer = 0;
let goneTimer = 0;
export function toast(message, action, ms) {
  clearTimeout(toastTimer);
  clearTimeout(goneTimer);
  els.toastMsg.textContent = message;
  els.toastAction.hidden = !action;
  els.toast.classList.toggle('has-action', Boolean(action));
  els.toastAction.onclick = null;
  if (action) {
    els.toastAction.textContent = action.label;
    els.toastAction.onclick = () => {
      hideToast();
      action.run();
    };
  }
  els.toast.hidden = false;
  els.toast.style.transform = '';
  void els.toast.offsetWidth; // so there is a place to come from
  els.toast.classList.add('is-up');
  toastTimer = setTimeout(hideToast, ms || (action ? 7000 : 3600));
}
export function hideToast() {
  clearTimeout(toastTimer);
  clearTimeout(goneTimer);
  if (els.toast.hidden) return;
  held = null;
  els.toast.style.transform = '';
  els.toast.classList.remove('is-up', 'is-held');
  els.toastAction.onclick = null; // on its way out it can't be tapped by accident
  goneTimer = setTimeout(() => { els.toast.hidden = true; }, mqReduce.matches ? 120 : 220);
}

// Pushed down: it follows the finger, and goes when it is let go far enough or with a flick. Upwards it only gives.
let held = null;
els.toast.addEventListener('pointerdown', (ev) => {
  if (held || ev.button > 0 || ev.target.closest('button') || !els.toast.classList.contains('is-up')) return;
  held = { id: ev.pointerId, y0: ev.clientY, t0: performance.now(), dy: 0 };
  try { els.toast.setPointerCapture(ev.pointerId); } catch (err) {}
  els.toast.classList.add('is-held');
});
els.toast.addEventListener('pointermove', (ev) => {
  if (!held || ev.pointerId !== held.id) return;
  const raw = ev.clientY - held.y0;
  held.dy = raw >= 0 ? raw : -Math.sqrt(-raw);
  els.toast.style.transform = `translate(-50%, ${held.dy.toFixed(1)}px)`;
});
const letGo = (ev) => {
  if (!held || ev.pointerId !== held.id) return;
  const { dy, t0 } = held;
  held = null;
  els.toast.classList.remove('is-held');
  if (dy > 34 || (dy > 8 && dy / (performance.now() - t0) > 0.11)) hideToast();
  else els.toast.style.transform = '';
};
els.toast.addEventListener('pointerup', letGo);
els.toast.addEventListener('pointercancel', letGo);
