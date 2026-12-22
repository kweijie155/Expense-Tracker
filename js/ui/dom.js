// Elements of the page, icons, media queries, and helpers that build elements.

export const ICON = {
  plus: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2.5v7M2.5 6h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 7.5l2.5 2.5L11 4.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
};
export const svgNode = (markup) => {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstChild;
};

export const $ = (id) => document.getElementById(id);
// Every element with an id, by that id.
export const els = {};
for (const el of document.querySelectorAll('[id]')) els[el.id] = el;

export const mqWide = matchMedia('(min-width: 900px)');
export const mqFine = matchMedia('(pointer: fine)');
export const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
export const mqNarrow = matchMedia('(max-width: 379px)');
export const mqSheetCard = matchMedia('(min-width: 600px) and (min-height: 560px)');
export const smooth = () => (mqReduce.matches ? 'auto' : 'smooth');

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'data') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* The donut: drawn in a 208-unit box centred on (100, 100). */
const SVG_NS = 'http://www.w3.org/2000/svg';
export function sv(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

// The phone build stamps its version into the page; the claude.ai copy has none and shows nothing.
export const buildVersion = (document.querySelector('meta[name="pocket-ledger-version"]') || {}).content || '';
