// CSV out and in.
import { CAT_LABEL, isFlex, isJoint } from './categories.js';

export function toCSV(list, code) {
  const cell = (v) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // A leading = + - @ makes spreadsheets run the text as a formula, so prefix an apostrophe.
  const safe = (s) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
  // Amounts always carry two decimals, so cents survive in currencies shown without them.
  const rows = [...list]
    .sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created)
    .map((e) => [e.date, safe(e.note), CAT_LABEL[e.cat] || 'Other', isFlex(e) ? 'Everyday' : isJoint(e) ? 'Joint account' : 'Bill', (e.cents / 100).toFixed(2), code]);
  const lines = [['Date', 'Description', 'Category', 'Type', 'Amount', 'Currency'], ...rows].map((r) => r.map(cell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n'; // BOM so Excel reads UTF-8
}

// `lines` says where in the file each row starts. `open` means it ended inside a quoted cell, as a cut-off file does.
export function parseCSV(text, sep = ',') {
  const s = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  const lines = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) {
      rows.push(row);
      lines.push(start);
    }
    row = [];
    cell = '';
  };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\n' || (ch === '\r' && s[i + 1] !== '\n')) line += 1;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') { i += 1; line += 1; }
      end();
      start = line;
    } else cell += ch;
  }
  end();
  return { rows, lines, open: quoted };
}
