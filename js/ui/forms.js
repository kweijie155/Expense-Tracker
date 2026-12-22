// Errors and fields shared by the forms.
import { decimals, sym } from '../state.js';
import { els } from './dom.js';

export function clearErrors(form) {
  for (const p of form.querySelectorAll('.field-error')) p.textContent = '';
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  for (const el of form.querySelectorAll('[data-invalid]')) el.removeAttribute('data-invalid');
}
export function fieldError(input, box, msgEl, text) {
  msgEl.textContent = text;
  input.setAttribute('aria-invalid', 'true');
  if (box) box.setAttribute('data-invalid', '');
}
export const firstInvalid = (form) => form.querySelector('[aria-invalid="true"]');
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
