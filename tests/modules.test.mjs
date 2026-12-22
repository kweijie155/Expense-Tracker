// How the code is put together: no import loops, the rules know nothing about the page, and every file is listed
// where it has to be (offline copy, preloads).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appFiles, stamped } from '../scripts/stamp.mjs';
import { ROOT, filesUnder } from './helpers.mjs';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const modules = filesUnder('js');
const importsOf = (f) => [...read(f).matchAll(/^(?:import|export)\b[^;]*?from '([^']+)';|^import '([^']+)';/gm)].map((m) => path.posix.join(path.posix.dirname(f), m[1] || m[2]));

test('every import points at a file, and nothing imports in a circle', () => {
  const state = {};
  const trail = [];
  const walk = (f) => {
    assert.ok(modules.includes(f), `${f} exists`);
    if (state[f] === 'done') return;
    assert.notEqual(state[f], 'open', `import loop: ${[...trail, f].join(' -> ')}`);
    state[f] = 'open';
    trail.push(f);
    importsOf(f).forEach(walk);
    trail.pop();
    state[f] = 'done';
  };
  walk('js/app.js');
  assert.deepEqual(modules.filter((f) => !state[f]), [], 'every module is used');
});

test('the rules and the store never touch the page, storage or the network', () => {
  for (const f of [...modules.filter((x) => x.startsWith('js/domain/')), 'js/storage/store.js']) {
    assert.doesNotMatch(read(f).replace(/\/\/.*$/gm, ''), /\b(document|window|localStorage|fetch|navigator|location)\b/, f);
    for (const i of importsOf(f)) assert.match(i, /^js\/domain\//, `${f} imports ${i}`);
  }
});

test('sw.js and index.html are stamped with the files as they are now, and with one version', () => {
  const out = stamped(appFiles(ROOT), (f) => fs.readFileSync(path.join(ROOT, f)));
  for (const f of ['index.html', 'sw.js']) assert.ok(read(f) === out[f], `${f} is out of date: run "npm run stamp"`);
  const html = read('index.html');
  assert.equal(/const VERSION = '([^']+)'/.exec(read('sw.js'))[1], /pocket-ledger-version" content="([^"]+)"/.exec(html)[1]);
  for (const f of [...modules, ...filesUnder('styles')]) assert.ok(read('sw.js').includes(`  '${f}': 'sha256-`), f);
  for (const [, f] of html.matchAll(/(?:modulepreload|stylesheet|icon|manifest)" href="([^"]+)"/g)) assert.ok(out['sw.js'].includes(`'${f}'`), `${f} is kept for offline`);
});
