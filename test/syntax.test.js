import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const dir = new URL('../public/', import.meta.url);
test('syntaxe de tous les scripts', () => { for (const f of [...readdirSync(new URL('js/', dir)).map((x) => 'js/' + x), 'sw.js']) execFileSync(process.execPath, ['--check', new URL(f, dir).pathname.replace(/^\/(?=[A-Z]:)/i, '')], { stdio: 'pipe' }); });
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('mode hors ligne : tous les fichiers sont dans la liste', () => {
  const list = JSON.parse(readFileSync(new URL('sw.js', dir), 'utf8').match(/FILES = (\[.*?\]);/s)[1]);
  for (const d of ['js', 'vendor', 'data', 'img', 'img/coureur', 'img/decor']) for (const f of readdirSync(new URL(d + '/', dir))) if (f.includes('.') && !f.endsWith('.txt')) assert.ok(list.includes(d + '/' + f), d + '/' + f);
});
