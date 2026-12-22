// Errors and fields shared by the forms.
import { decimals, sym } from '../state.js';
import { els } from './dom.js';
import { shake } from './motion.js';

// What is wrong with a field, until it is put right: input -> { box, msgEl, check }.
const wrong = new Map();
export function clearErrors(form) {
  for (const el of wrong.keys()) if (form.contains(el) || !document.contains(el)) wrong.delete(el);
  for (const p of form.querySelectorAll('.field-error')) p.textContent = '';
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  for (const el of form.querySelectorAll('[data-invalid]')) el.removeAttribute('data-invalid');
}
// check: gives what is still wrong, or '' once it isn't. Without one, a different value may be right: only trying tells.
export function fieldError(input, box, msgEl, text, check) {
  const was = input.value;
  wrong.set(input, { box, msgEl, check: check || (() => (input.value === was ? text : '')) });
  msgEl.textContent = text;
  input.setAttribute('aria-invalid', 'true');
  if (box) box.setAttribute('data-invalid', '');
}
// Every check of a form: { input, box, msg, check }. Marks what is wrong, goes to the first of it, and gives false.
export function validate(form, fields) {
  clearErrors(form);
  for (const f of fields) {
    const text = f.check();
    if (text) fieldError(f.input, f.box, f.msg, text, f.check);
  }
  const bad = form.querySelector('[aria-invalid="true"]');
  if (bad) {
    bad.focus();
    shake((wrong.get(bad) || {}).box || bad);
  }
  return !bad;
}
// An error goes as soon as its field is right, and stays while it isn't. One field can settle another (the currency
// decides what counts as an amount), so any change looks at all of them.
function recheck(ev) {
  if (!wrong.size || !ev.target.form) return;
  const texts = new Map();
  for (const [input, w] of wrong) {
    if (input.form !== ev.target.form) continue;
    const text = w.check();
    if (!text) {
      wrong.delete(input);
      input.removeAttribute('aria-invalid');
      if (w.box) w.box.removeAttribute('data-invalid');
    }
    // Several fields can share one message.
    texts.set(w.msgEl, texts.get(w.msgEl) || text);
  }
  for (const [el, text] of texts) if (el.textContent !== text) el.textContent = text;
}
for (const type of ['input', 'change', 'focusout']) document.addEventListener(type, recheck);
export const radio = (name) => (document.querySelector(`input[name="${name}"]:checked`) || {}).value;
export function setRadio(name, value) {
  const el = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (el) el.checked = true;
}

export function syncSymbols() {
  for (const el of document.querySelectorAll('[data-sym]')) el.textContent = sym();
  const zero = decimals() === 0 ? '0' : '0.00';
  els.eAmount.placeholder = zero;
  els.bAmount.placeholder = zero;
}

for (const box of document.querySelectorAll('.amount')) {
  box.addEventListener('click', (ev) => {
    const input = box.querySelector('input');
    if (ev.target !== input) input.focus();
  });
}
