// A stand-in for the parts of Google Apps Script that google-sheets-script.txt uses, so the real script file runs in
// Node. It isn't Google: it checks the script's own logic, not Google's permissions, quotas, locking or timing.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './helpers.mjs';

const CELL_LIMIT = 50000; // Google refuses longer cells

class Sheet {
  constructor(name) {
    this.name = name;
    this.cells = [];
    this.hidden = false;
    this.charts = [];
    this.maxRows = 1000; // a new tab's size; reaching outside it is an error, as in the real thing
    this.maxCols = 26;
  }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(at, n) { this.maxRows += n; return this; }
  insertColumnsAfter(at, n) { this.maxCols += n; return this; }
  deleteRow(r) { this.cells.splice(r - 1, 1); this.maxRows -= 1; return this; }
  getName() { return this.name; }
  setName(name) { this.name = name; return this; }
  getLastRow() {
    for (let r = this.cells.length; r > 0; r--) if ((this.cells[r - 1] || []).some((v) => v !== '' && v != null)) return r;
    return 0;
  }
  getLastColumn() { return Math.max(0, ...this.cells.map((r) => (r || []).reduce((n, v, i) => (v !== '' && v != null ? i + 1 : n), 0))); }
  clearContents() { this.cells = []; return this; }
  setFrozenRows() { return this; }
  isSheetHidden() { return this.hidden; }
  hideSheet() { this.hidden = true; return this; }
  getCharts() { return [...this.charts]; }
  removeChart(c) { this.charts = this.charts.filter((x) => x !== c); }
  insertChart(c) { this.charts.push(c); }
  newChart() {
    const chart = { ranges: [], getRanges() { return this.ranges; } };
    const b = { setChartType: () => b, addRange: (r) => { chart.ranges.push(r); return b; }, setPosition: () => b, setOption: () => b, build: () => chart };
    return b;
  }
  getRange(row, col, rows = 1, cols = 1) {
    if (row < 1 || col < 1 || rows < 1 || cols < 1) throw new Error(`Bad range ${row},${col},${rows},${cols}`);
    if (row + rows - 1 > this.maxRows || col + cols - 1 > this.maxCols) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
    const sheet = this;
    const range = {
      getRow: () => row,
      getNumRows: () => rows,
      getValues: () => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (__, c) => (sheet.cells[row - 1 + r] || [])[col - 1 + c] ?? '')),
      getValue: () => range.getValues()[0][0],
      setValues(vals) {
        if (vals.length !== rows || vals.some((r) => r.length !== cols)) throw new Error('The number of rows or columns does not match the range.');
        if (sheet.fail && sheet.fail(vals)) throw new Error('Service Spreadsheets failed while accessing document');
        vals.forEach((line, r) => line.forEach((v, c) => {
          if (typeof v === 'string' && v.length > CELL_LIMIT) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.');
          const at = row - 1 + r;
          while (sheet.cells.length <= at) sheet.cells.push([]);
          // A leading apostrophe means "this is text", as in the real thing: it isn't part of the value.
          sheet.cells[at][col - 1 + c] = typeof v === 'string' && v[0] === "'" ? v.slice(1) : v;
          if (typeof v === 'string' && /^[=+\-@]/.test(v)) sheet.formulas = [...(sheet.formulas || []), v];
        }));
        return range;
      },
      setValue: (v) => range.setValues([[v]]),
      clearContent() {
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (sheet.cells[row - 1 + r]) sheet.cells[row - 1 + r][col - 1 + c] = '';
        return range;
      },
      setFontWeight: () => range,
      setFontSize: () => range,
      setNumberFormat: () => range,
    };
    return range;
  }
}

// script: the source to run (the current file unless told otherwise). Returns the web app plus handles for tests.
export function fakeGoogle({ script = fs.readFileSync(path.join(ROOT, 'google-sheets-script.txt'), 'utf8'), name = 'My money', now = () => Date.now() } = {}) {
  const sheets = [new Sheet('Sheet1')];
  const props = new Map();
  const alerts = [];
  const menu = [];
  const g = { sheets, props, alerts, menu, posts: [], lockFree: true };
  const ss = {
    getName: () => name,
    getUrl: () => 'https://docs.google.com/spreadsheets/d/fake/edit',
    getSheets: () => [...sheets],
    getSheetByName: (n) => sheets.find((s) => s.name === n) || null,
    insertSheet: (n) => { const s = new Sheet(n); sheets.push(s); return s; },
    getSpreadsheetTimeZone: () => 'Asia/Singapore',
  };
  const output = (text) => ({ text, setMimeType() { return this; }, getContent: () => text });
  const digest = (alg, text) => [...crypto.createHash(alg).update(String(text), 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b));
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(now()); }
    static now() { return now(); }
  }
  const sandbox = {
    Date: FakeDate,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush() {},
      getUi: () => ({
        ButtonSet: { YES_NO: 'YES_NO', OK: 'OK' },
        Button: { YES: 'YES', NO: 'NO' },
        createMenu: () => { const m = { addItem: (label, fn) => { menu.push([label, fn]); return m; }, addSeparator: () => m, addToUi() {} }; return m; },
        alert: (...a) => { alerts.push(a.filter((x) => typeof x === 'string').join('\n')); return g.answer || 'YES'; },
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => { if (String(v).length > 9000) throw new Error('Argument too large: value'); props.set(k, String(v)); }, deleteProperty: (k) => { props.delete(k); } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (!g.lockFree) throw new Error('Lock timeout'); }, releaseLock() {} }) },
    ContentService: { createTextOutput: output, MimeType: { JSON: 'json' } },
    Charts: { ChartType: { PIE: 'PIE' } },
    Utilities: {
      formatDate: (d, zone, pattern) => new Date(+d + 8 * 3600000).toISOString().slice(0, pattern.length),
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, text) => digest(alg, text),
      base64Encode: (bytes) => Buffer.from(Uint8Array.from(bytes, (b) => b & 255)).toString('base64'),
      DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5' },
      Charset: { UTF_8: 'utf8' },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  g.ss = ss;
  g.sheet = (n) => ss.getSheetByName(n);
  g.call = (fn, ...args) => sandbox[fn](...args);
  g.raw = (contents) => JSON.parse(sandbox.doPost(contents === undefined ? undefined : { postData: { contents } }).getContent());
  g.post = (body) => { g.posts.push(body); return g.raw(JSON.stringify(body)); };
  return g;
}
