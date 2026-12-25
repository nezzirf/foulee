// Petit serveur local (aucune dépendance). Le Bluetooth du navigateur exige http://localhost.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 4173;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };

function openApp() {
  const url = `http://localhost:${PORT}`;
  const env = process.env;
  const browser = [
    [env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'],
    [env['ProgramFiles(x86)'], 'Google/Chrome/Application/chrome.exe'],
    [env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'],
    [env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'],
    [env.ProgramFiles, 'Microsoft/Edge/Application/msedge.exe'],
  ].filter(([d]) => d).map(([d, f]) => path.join(d, f)).find(existsSync);
  if (!browser) return console.log(`Ouvre ${url} dans Chrome ou Edge.`);
  spawn(browser, [`--app=${url}`, '--start-maximized'], { detached: true, stdio: 'ignore' }).unref();
}

const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404).end('Introuvable'); }
});
const wantOpen = process.argv.includes('--open');
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && wantOpen) { openApp(); return; } // déjà lancé : on rouvre juste la fenêtre
  console.error(e.message); process.exitCode = 1;
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Foulée tourne sur http://localhost:${PORT}\nLaisse cette fenêtre ouverte pendant ta course.`);
  if (wantOpen) openApp();
});
