// The sheet that shows what an import or a restore would do before anything changes.
import { money } from '../state.js';
import { els, h } from './dom.js';
import { shortDate } from './format.js';
import { clearErrors, validate } from './forms.js';
import { openSheet } from './sheet.js';

const SHOWN = 30; // rows listed per group; the count and total always cover all of them
let current = null;

// groups: [{ key, label, count, total, rows: [{ title, detail, amount }], open, include }]. A group's `include` is
// the text of a checkbox that brings it in after all. Only drawn again when the choices above it change the plan.
export function drawGroups(groups, onInclude) {
  const open = new Set([...els.iGroups.querySelectorAll('details[open]')].map((d) => d.dataset.key));
  els.iGroups.replaceChildren(
    ...groups.filter((g) => g.count > 0 || g.always).map((g) => {
      const head = [h('span', { class: 'import-label' }, g.label), h('span', { class: 'import-count' }, String(g.count)), h('span', { class: 'import-total' }, g.total != null ? money(g.total) : '')];
      const rows = (g.rows || []).slice(0, SHOWN);
      const more = g.count - rows.length;
      const list = h(
        'ul',
        { class: 'import-rows' },
        rows.map((r) => h('li', null, h('span', { class: 'import-row-main' }, h('span', null, r.title), r.detail ? h('small', null, r.detail) : null), r.amount != null ? h('span', { class: 'import-row-amt' }, money(r.amount)) : null)),
        more > 0 && rows.length ? h('li', { class: 'import-more' }, `and ${more} more`) : null
      );
      const box = g.include ? h('label', { class: 'check' }, h('input', { type: 'checkbox', data: { include: g.key }, checked: g.included }), h('span', null, g.include)) : null;
      return h('div', { class: `import-group is-${g.key}` }, rows.length ? h('details', { data: { key: g.key }, open: g.open || open.has(g.key) }, h('summary', null, head), list) : h('p', { class: 'import-head' }, head), g.note ? h('p', { class: 'field-hint' }, g.note) : null, box);
    })
  );
  els.iGroups.onchange = (ev) => {
    const key = ev.target.dataset && ev.target.dataset.include;
    if (key && onInclude) onInclude(key, ev.target.checked);
  };
}
export const entryRow = (e) => ({ title: e.note, detail: shortDate(e.date) + (e.date.slice(0, 4) === String(new Date().getFullYear()) ? '' : ` ${e.date.slice(0, 4)}`), amount: e.cents });

// The parts of the sheet that follow from the plan. confirm: a sentence that has to be ticked first. go: the button's
// text, or null when there is nothing to do but read. ready: what is still missing, said when the button is tapped.
export function drawReview({ lead, groups = [], confirm = null, go = null, run = null, onInclude = null, missing = null }) {
  current = { run, missing };
  els.iLead.textContent = lead;
  drawGroups(groups, onInclude);
  els.iConfirmWrap.hidden = !confirm;
  if (els.iConfirmText.textContent !== (confirm || '')) els.iConfirm.checked = false;
  els.iConfirmText.textContent = confirm || '';
  els.iGo.hidden = !go;
  els.iGo.textContent = go || '';
  els.iCancel.textContent = go ? 'Cancel' : 'Close';
}
export function openReview(opts) {
  clearErrors(els.importForm);
  els.iGroups.replaceChildren();
  els.iConfirm.checked = false;
  els.iMap.hidden = !opts.map;
  drawReview(opts);
  openSheet(els.importForm, opts.title, null, 'csv');
}

els.importForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (!current || !current.run) return;
  // Picking a column or a sign redraws all of this, and clears what was said about it (import-csv.js).
  const { missing } = current;
  if (missing) {
    validate(els.importForm, [{ input: missing.input, msg: els.iError, check: () => missing.text }]);
    return;
  }
  if (!validate(els.importForm, [{ input: els.iConfirm, msg: els.iError, check: () => (els.iConfirmWrap.hidden || els.iConfirm.checked ? '' : 'Tick the box above first.') }])) return;
  const problem = current.run();
  if (problem) els.iError.textContent = problem;
});
