#!/usr/bin/env node
// project-kit board: веб-доска Backlog.md этого проекта.
//   node context/scripts/board.mjs   (или двойной клик по board.cmd / board.command в корне)
// Доска уже запущена — открывает её в браузере. Нет — запускает `backlog browser` в этом окне
// и открывает браузер. Закрыть окно — остановить доску.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG = path.join(ROOT, 'backlog', 'config.yml');

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

if (!fs.existsSync(CONFIG)) fail('Нет backlog/config.yml — в этом проекте не Backlog.md.');
const port = Number(fs.readFileSync(CONFIG, 'utf8').match(/^default_port:\s*(\d+)/m)?.[1] || 6420);
const url = `http://127.0.0.1:${port}`;

function busy() {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}

function openBrowser() {
  if (process.argv.includes('--no-open')) return;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref(); } catch { /* адрес напечатан */ }
}

// npm на Windows ставит backlog как .cmd-обёртку; запускаем его cli.js через node.
function backlogCommand() {
  if (process.platform !== 'win32') return ['backlog', []];
  const w = spawnSync('where', ['backlog'], { encoding: 'utf8' });
  for (const p of (w.stdout || '').split(/\r?\n/).filter(Boolean)) {
    const js = path.join(path.dirname(p), 'node_modules', 'backlog.md', 'cli.js');
    if (fs.existsSync(js)) return [process.execPath, [js]];
    if (p.toLowerCase().endsWith('.exe')) return [p, []];
  }
  return ['backlog', []];
}

if (await busy()) {
  console.log(`Доска уже работает: ${url} — открываю.`);
  openBrowser();
  process.exit(0);
}

const [cmd, pre] = backlogCommand();
const child = spawn(cmd, [...pre, 'browser', '--port', String(port), '--no-open'], { cwd: ROOT, stdio: 'inherit' });
child.on('error', () => fail('Не найден backlog. Установка: npm i -g backlog.md'));
child.on('exit', (code) => process.exit(code ?? 0));

for (let i = 0; i < 50; i++) {
  await new Promise((r) => setTimeout(r, 200));
  if (await busy()) {
    console.log(`\nДоска: ${url}. Закрой это окно, чтобы остановить доску.`);
    openBrowser();
    break;
  }
}
