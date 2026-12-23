import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const dir = new URL('../public/', import.meta.url);
test('syntaxe de tous les scripts', () => { for (const f of [...readdirSync(new URL('js/', dir)).map((x) => 'js/' + x), 'sw.js']) execFileSync(process.execPath, ['--check', new URL(f, dir).pathname.replace(/^\/(?=[A-Z]:)/i, '')], { stdio: 'pipe' }); });
