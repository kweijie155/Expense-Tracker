// The message at the foot of the screen, with an optional action.
import { els } from './dom.js';

let toastTimer = 0;
export function toast(message, action, ms) {
  clearTimeout(toastTimer);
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
  els.toast.style.animation = 'none';
  void els.toast.offsetWidth;
  els.toast.style.animation = '';
  toastTimer = setTimeout(hideToast, ms || (action ? 7000 : 3600));
}
export function hideToast() {
  clearTimeout(toastTimer);
  els.toast.hidden = true;
}
