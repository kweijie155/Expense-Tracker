// Run after any change to the app's files:   npm run stamp
// Run when publishing, with a new version:    npm run stamp -- pocket-ledger-what-changed-2026-12-22
//
// It isn't a build: the files are served as they are. It only writes down what they are, in the two places that have to
// know: sw.js (the version, and every file with its fingerprint, so an offline copy is never half old and half new) and
// index.html (the version, and the modules to load ahead). tests/modules.test.mjs fails when this wasn't run.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ALWAYS = ['manifest.webmanifest', 'google-sheets-script.txt'];
const FOLDERS = ['fonts', 'icons', 'js', 'styles'];
const sha = (bytes) => crypto.createHash('sha256').update(bytes);

export function appFiles(root) {
  const under = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  return [...ALWAYS, ...FOLDERS.flatMap(under)].filter((f) => !/(^|\/)\./.test(f)).sort();
}

const swap = (text, start, end, inside) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`"${start}" is missing`);
  return text.slice(0, from + start.length) + inside + text.slice(to);
};
const META = /(<meta name="pocket-ledger-version" content=")([^"]*)(">)/;

// What index.html and sw.js have to be. read(file) gives a file's bytes.
export function stamped(files, read, version) {
  let html = read('index.html').toString();
  const now = version || (META.exec(html) || [])[2];
  if (!/^pocket-ledger-[a-z0-9-]+$/.test(now || '')) throw new Error(`"${now}" isn't a version: use pocket-ledger-, then small letters, digits and dashes`);
  html = html.replace(META, `$1${now}$3`);
  const ahead = files.filter((f) => f.startsWith('js/') && f !== 'js/app.js');
  html = swap(html, '<!-- modules:start -->', '<!-- modules:end -->', `\n${ahead.map((f) => `<link rel="modulepreload" href="${f}">\n`).join('')}`);
  const list = [['./', Buffer.from(html)], ...files.map((f) => [f, read(f)])].map(([f, bytes]) => `  '${f}': 'sha256-${sha(bytes).digest('base64')}',\n`).join('');
  const build = sha(list).digest('hex').slice(0, 8);
  const sw = swap(read('sw.js').toString(), '// stamp:start\n', '// stamp:end', `const VERSION = '${now}';\nconst BUILD = '${build}';\nconst FILES = {\n${list}};\n`);
  return { 'index.html': html, 'sw.js': sw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const read = (f) => fs.readFileSync(path.join(root, f));
  const out = stamped(appFiles(root), read, process.argv[2]);
  const changed = Object.keys(out).filter((f) => read(f).toString() !== out[f]);
  for (const f of changed) fs.writeFileSync(path.join(root, f), out[f]);
  console.log(changed.length ? `Stamped ${changed.join(' and ')}.` : 'Nothing to stamp.');
}
