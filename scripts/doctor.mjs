#!/usr/bin/env node
// project-kit doctor: проверка проекта. Только отчёт — файлы не меняет.
// Каждое замечание — задание агенту: что сломано и что сделать.
//   node context/scripts/doctor.mjs           отчёт
//   node context/scripts/doctor.mjs --graph   граф ссылок в JSON (stdout)
// Без зависимостей: только встроенные модули Node.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Допустимые значения настроек — из общей схемы рядом (settings-schema.json).
let SCHEMA = {};
try { SCHEMA = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'settings-schema.json'), 'utf8')); } catch { /* сообщим ниже */ }
const ALLOWED = Object.fromEntries(Object.entries(SCHEMA).filter(([, v]) => v.options).map(([k, v]) => [k, v.options.map(o => o.value)]));
const FREE_KEYS = Object.keys(SCHEMA).filter(k => !SCHEMA[k].options);
const REQUIRED_FM = {
  context: ['description'],
  task: ['assignee', 'created'],
  doc: ['description', 'updated'],
  plan: ['task', 'created'],
  service: ['runs_on', 'updated'],
  roadmap: ['updated'],
};
const SECRET_PATTERNS = [
  [/AKIA[0-9A-Z]{16}/, 'AWS access key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'приватный ключ'],
  [/AGE-SECRET-KEY-1[0-9A-Z]{20,}/, 'приватный age-ключ'],
  [/gh[pousr]_[A-Za-z0-9]{36}/, 'GitHub token'],
  [/sk-[A-Za-z0-9_-]{32,}/, 'API key (sk-…)'],
  [/xox[abprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
];

// Что делать по каждой проверке. Печатается под заголовком группы.
const HINTS = {
  'Ссылки': 'Исправь ссылку на путь из «→». Нет «→» — файла нет нигде: восстанови файл или убери ссылку, если он удалён намеренно.',
  'Регистр имён': 'Поправь регистр в ссылке под реальное имя файла. Иначе на Linux ссылка не откроется.',
  'Имена': 'Переименуй файл в kebab-case латиницей (git mv) и исправь ссылки на него. Человеческое название — в заголовке «#».',
  'Карта': 'Приведи context/index.md к реальности: добавь существующую папку или убери несуществующую.',
  'Конвенции': 'Папка в каталоге conventions.md — добавь строку в index.md. Папки нет в каталоге — спроси человека; согласовано — строка в каталог, иначе перенеси содержимое в подходящую папку.',
  'Дрейф': 'CLAUDE.md должен содержать одну строку @AGENTS.md. Нужные правила перенеси в AGENTS.md, CLAUDE.md верни к одной строке.',
  'Настройки': 'Исправь блок «## Настройки» в AGENTS.md: допустимые значения — таблица «Настройки» в context/workflow.md. Человеку проще — панель settings.cmd / settings.command.',
  'Frontmatter': 'Добавь недостающие поля по таблице из context/conventions.md.',
  'Доска ↔ задачи': 'Карточка без файла — создай файл задачи или убери карточку. Файл без карточки — добавь карточку в нужную колонку board.md.',
  'Backlog.md': 'Вывод `backlog doctor`. Исправь через CLI `backlog` по его подсказкам; файлы в backlog/ руками не править.',
  'Якоря temp': 'Файл нужен — упомяни его в открытой задаче. Не нужен — предложи человеку удалить или перенести; сам не удаляй.',
  'Секреты': 'Убери секрет из файла и из индекса (git rm --cached), значение — в env/ или secrets/. Уже попал в коммит — скажи человеку: ключ нужно перевыпустить.',
  'Абсолютные пути': 'Замени абсолютный путь на относительный от корня проекта.',
  'Split': 'Добавь вложенный репозиторий в .gitignore родителя строкой /<имя>/.',
};

const issues = {};
const add = (check, msg) => (issues[check] ??= []).push(msg);
const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');
const read = (abs) => fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT, ...opts });
  return { ok: !r.error && r.status === 0, ran: !r.error, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// ---------- настройки (нужны раньше остальных проверок) ----------

const settings = {};
if (!Object.keys(SCHEMA).length) add('Настройки', 'нет context/scripts/settings-schema.json — допустимые значения не проверены');
if (!exists('AGENTS.md')) add('Настройки', 'нет AGENTS.md');
else {
  const m = read(path.join(ROOT, 'AGENTS.md')).match(/## Настройки\s*\n+```yaml\n([\s\S]*?)\n```/);
  if (!m) add('Настройки', 'в AGENTS.md нет блока «## Настройки» с ```yaml');
  else {
    for (const line of m[1].split('\n')) {
      const kv = line.match(/^([a-z_]+):\s*([^#]*?)\s*(#.*)?$/);
      if (kv) settings[kv[1]] = kv[2];
      else if (/^\S/.test(line)) add('Настройки', `не разобрана строка: ${line}`);
    }
    for (const [k, vals] of Object.entries(ALLOWED)) {
      if (!(k in settings)) add('Настройки', `нет настройки ${k}`);
      else if (!vals.includes(settings[k])) add('Настройки', `${k}: «${settings[k]}» — допустимо ${vals.join(' | ')}`);
    }
    for (const k of Object.keys(settings)) if (!(k in ALLOWED) && !FREE_KEYS.includes(k)) add('Настройки', `неизвестная настройка ${k}`);
    for (const x of m[1].matchAll(/^\s+mode:\s*(\S+)/gm)) {
      if (!['always', 'on-request'].includes(x[1])) add('Настройки', `methodology mode: «${x[1]}» — допустимо always | on-request`);
    }
  }
}
const BACKLOG = settings.tracker === 'backlog';

// ---------- обход файлов ----------

const nestedRepos = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(ROOT, d.name, '.git')))
  .map(d => d.name);
const SKIP = ['.git', '.obsidian', 'node_modules', 'archive', 'temp/scratch', 'backlog/archive'];

function walk(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, d.name);
    const r = rel(abs);
    if (d.isDirectory()) {
      if (SKIP.includes(r) || nestedRepos.includes(r)) continue;
      walk(abs, out);
    } else out.push(abs);
  }
  return out;
}
const files = walk(ROOT);
const mdFiles = files.filter(f => f.endsWith('.md'));

// ---------- ссылки ----------

function stripCode(text) {
  return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
}

function links(text) {
  const out = [];
  for (const m of stripCode(text).matchAll(/\]\((<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\)/g)) out.push({ kind: 'md', target: m[1].replace(/^<|>$/g, '') });
  for (const m of stripCode(text).matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) out.push({ kind: 'wiki', target: m[1] });
  return out;
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// Совпадает ли регистр каждого сегмента пути с реальным именем на диске.
function caseMismatch(abs) {
  const r = path.relative(ROOT, abs);
  if (r.startsWith('..')) return null;
  let cur = ROOT;
  for (const seg of r.split(path.sep)) {
    if (!seg) continue;
    const names = fs.readdirSync(cur);
    if (!names.includes(seg)) return names.find(n => n.toLowerCase() === seg.toLowerCase()) || seg;
    cur = path.join(cur, seg);
  }
  return null;
}

// Куда, вероятно, переехал файл: тот же ID Backlog.md (doc-3, task-12, decision-2) или то же имя.
const byBase = new Map();
for (const f of files) byBase.set(path.basename(f).toLowerCase(), f);
function findMoved(missingAbs) {
  const base = path.basename(missingAbs);
  const id = base.match(/^((?:doc|task|decision|draft)-\d+) - /i)?.[1]?.toLowerCase();
  if (id) return files.find(f => path.basename(f).toLowerCase().startsWith(`${id} - `));
  return byBase.get(base.toLowerCase());
}
function linkTo(fromFile, toAbs) {
  return path.relative(path.dirname(fromFile), toAbs).split(path.sep).join('/').replace(/ /g, '%20');
}

const edges = [];
for (const file of mdFiles) {
  for (const l of links(read(file))) {
    if (/^[a-z]+:/i.test(l.target) || l.target.startsWith('#')) continue;
    let abs;
    if (l.kind === 'wiki') {
      abs = byBase.get(`${l.target.trim().toLowerCase()}.md`);
      if (!abs) { add('Ссылки', `${rel(file)}: [[${l.target}]] — файл не найден`); continue; }
    } else {
      const clean = safeDecode(l.target.split('#')[0].split('?')[0]);
      if (!clean) continue;
      abs = path.resolve(path.dirname(file), clean);
      if (!fs.existsSync(abs)) {
        const moved = findMoved(abs);
        add('Ссылки', moved
          ? `${rel(file)}: \`${l.target}\` — файла нет → \`${linkTo(file, moved)}\``
          : `${rel(file)}: \`${l.target}\` — файла нет`);
        continue;
      }
      const wrong = caseMismatch(abs);
      if (wrong) add('Регистр имён', `${rel(file)}: \`${l.target}\` — на диске «${wrong}»`);
    }
    edges.push({ from: rel(file), to: rel(abs) });
  }
}

if (process.argv.includes('--graph')) {
  const nodes = [...new Set(edges.flatMap(e => [e.from, e.to]))].sort();
  console.log(JSON.stringify({ nodes, edges }, null, 2));
  process.exit(0);
}

// ---------- папки: карта и конвенции ----------

function dirsToCheck() {
  const out = [];
  const list = (p) => exists(p) ? fs.readdirSync(path.join(ROOT, p), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => (p ? `${p}/` : '') + d.name) : [];
  for (const d of list('')) if (!d.startsWith('.')) out.push(d);
  const bases = BACKLOG ? ['backlog/docs', 'backlog/docs/operations', 'temp', 'archive'] : ['docs', 'docs/operations', 'temp', 'archive'];
  for (const base of bases) out.push(...list(base));
  return out;
}
const mentioned = (text) => new Set([...text.matchAll(/`([^`\s]+?)\/?`/g)].map(m => m[1].replace(/\/$/, '')));

const indexText = exists('context/index.md') ? read(path.join(ROOT, 'context/index.md')) : null;
const convText = exists('context/conventions.md') ? read(path.join(ROOT, 'context/conventions.md')) : null;
if (!indexText) add('Карта', 'нет context/index.md');
if (!convText) add('Конвенции', 'нет context/conventions.md');

const dirs = dirsToCheck();
if (indexText) {
  const inIndex = mentioned(indexText);
  for (const d of dirs) if (!inIndex.has(d) && !d.startsWith('temp/') && !d.startsWith('archive/')) add('Карта', `папка ${d}/ есть, в index.md её нет`);
  for (const m of inIndex) if (/^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/i.test(m) && !m.includes('.') && !exists(m)) add('Карта', `index.md упоминает ${m}/, а папки нет`);
}
if (convText) {
  const inConv = mentioned(convText);
  for (const d of dirs) if (!inConv.has(d)) add('Конвенции', `папка ${d}/ есть, её назначения нет в каталоге conventions.md`);
}

// ---------- вход агента ----------

if (!exists('CLAUDE.md')) add('Дрейф', 'нет CLAUDE.md');
else if (read(path.join(ROOT, 'CLAUDE.md')).trim() !== '@AGENTS.md') add('Дрейф', 'CLAUDE.md содержит что-то кроме @AGENTS.md');

// ---------- frontmatter и имена ----------

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return fm;
}

const ownDirs = BACKLOG ? /^context\// : /^(docs|tasks|context)\//;
for (const file of mdFiles) {
  const r = rel(file);
  if (!ownDirs.test(r) || r.startsWith('context/templates/')) continue;
  const fm = frontmatter(read(file));
  if (!fm) { add('Frontmatter', `${r}: нет frontmatter`); continue; }
  if (!fm.type) { add('Frontmatter', `${r}: нет поля type`); continue; }
  const req = REQUIRED_FM[fm.type];
  if (!req) { add('Frontmatter', `${r}: неизвестный type «${fm.type}»`); continue; }
  for (const k of req) if (!(k in fm)) add('Frontmatter', `${r}: нет поля ${k} (type: ${fm.type})`);
}
if (!BACKLOG) {
  for (const file of mdFiles) {
    const r = rel(file);
    if (/^(docs|tasks)\//.test(r) && !/^[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(path.basename(r))) add('Имена', `${r} — не kebab-case латиницей`);
  }
}

// ---------- задачи ----------

const openTasks = new Set();
if (BACKLOG) {
  if (!exists('backlog/config.yml')) add('Backlog.md', 'нет backlog/config.yml — Backlog.md не инициализирован');
  const tdir = path.join(ROOT, 'backlog', 'tasks');
  if (fs.existsSync(tdir)) {
    for (const f of fs.readdirSync(tdir).filter(x => x.endsWith('.md'))) {
      const abs = path.join(tdir, f);
      if (frontmatter(read(abs))?.status !== 'Done') openTasks.add(abs);
    }
  }
  const bd = backlogDoctor();
  if (bd === null) add('Backlog.md', 'CLI backlog не найден — `backlog doctor` не запущен. Установка: npm i -g backlog.md');
  else for (const line of bd) add('Backlog.md', line);
} else if (!exists('board.md')) add('Доска ↔ задачи', 'нет board.md');
else {
  const board = read(path.join(ROOT, 'board.md')).replace(/%% kanban:settings[\s\S]*?%%/, '');
  const onBoard = new Set();
  let column = '';
  for (const line of board.split('\n')) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) { column = h[1].trim(); continue; }
    const card = line.match(/^\s*- \[([ xX])\]\s+(.*)$/);
    if (!card) continue;
    const done = card[1] !== ' ' || /^(done|archive)/i.test(column);
    for (const l of links(card[2])) {
      const abs = l.kind === 'wiki'
        ? path.join(ROOT, 'tasks', `${l.target.trim()}.md`)
        : path.resolve(ROOT, safeDecode(l.target.split('#')[0]));
      const r = rel(abs);
      if (!r.startsWith('tasks/')) continue;
      onBoard.add(r);
      if (!fs.existsSync(abs)) add('Доска ↔ задачи', `карточка ссылается на ${r}, файла нет`);
      else if (!done) openTasks.add(abs);
    }
  }
  if (exists('tasks')) {
    for (const f of fs.readdirSync(path.join(ROOT, 'tasks'))) {
      if (f.endsWith('.md') && !onBoard.has(`tasks/${f}`)) add('Доска ↔ задачи', `tasks/${f} — нет карточки на доске`);
    }
  }
}

// `backlog doctor`: null — CLI недоступен, иначе список проблем (пустой — всё чисто).
function backlogDoctor() {
  let cmd = 'backlog', pre = [];
  if (process.platform === 'win32') {
    const w = run('where', ['backlog']);
    const js = w.out.split(/\r?\n/).map(p => path.join(path.dirname(p), 'node_modules', 'backlog.md', 'cli.js')).find(p => fs.existsSync(p));
    if (js) { cmd = process.execPath; pre = [js]; }
  }
  const r = run(cmd, [...pre, 'doctor']);
  if (!r.ran) return null;
  const text = `${r.out}\n${r.err}`.trim();
  const clean = text.split('\n').filter(s => s.trim() && !/^No duplicate IDs/i.test(s.trim()));
  if (r.ok && !clean.some(s => /malformed|duplicate|cycl|self-referen|unknown|missing|error/i.test(s))) return [];
  return text.split('\n').map(s => s.trim()).filter(s => s && !/^loading|^applying|^checking/i.test(s));
}

// ---------- якоря temp ----------

const openText = [...openTasks].map(read).join('\n');
for (const box of ['temp/inbox', 'temp/outbox']) {
  if (!exists(box)) continue;
  for (const f of fs.readdirSync(path.join(ROOT, box))) {
    if (f === '.gitkeep') continue;
    if (!openText.includes(f)) add('Якоря temp', `${box}/${f} — не упомянут ни в одной открытой задаче`);
  }
}

// ---------- git: секреты, абсолютные пути, split ----------

const git = run('git', ['ls-files']);
const tracked = git.ok ? git.out.split('\n').filter(Boolean) : [];
if (!git.ok) add('Секреты', 'не git-репозиторий — проверка отслеживаемых файлов пропущена');

for (const t of tracked) {
  const base = path.basename(t);
  if ((/^\.env(\..+)?$/.test(base) && base !== '.env.example') || t.startsWith('env/')) add('Секреты', `${t} — открытые секреты в индексе git`);
  if (t.startsWith('secrets/') || t === 'context/scripts/doctor.mjs') continue;
  const abs = path.join(ROOT, t);
  let text;
  try { if (fs.statSync(abs).size > 1_000_000) continue; text = read(abs); } catch { continue; }
  if (text.includes('\u0000')) continue;
  for (const [re, name] of SECRET_PATTERNS) if (re.test(text)) add('Секреты', `${t}: похоже на ${name}`);
  if (!t.startsWith('archive/') && /\.(md|json|ya?ml|toml|txt)$/.test(t)) {
    const plain = t.endsWith('.md') ? stripCode(text) : text;
    const m = plain.match(/(?:^|[\s"'(])([A-Za-z]:\\[^\s"')]*|\/(?:home|Users)\/[^\s"')/]+\/[^\s"')]*)/m);
    if (m) add('Абсолютные пути', `${t}: ${m[1]}`);
  }
}

const gitignore = exists('.gitignore') ? read(path.join(ROOT, '.gitignore')).split('\n').map(s => s.trim()) : [];
for (const repo of nestedRepos) {
  if (!gitignore.some(l => [repo, `${repo}/`, `/${repo}`, `/${repo}/`].includes(l))) add('Split', `${repo}/ — вложенный репозиторий не указан в .gitignore`);
}
if (settings.repo_layout === 'split' && !nestedRepos.length) add('Split', 'repo_layout: split, а вложенного репозитория нет');

// ---------- отчёт ----------

const total = Object.values(issues).reduce((n, list) => n + list.length, 0);
if (!total) {
  console.log('doctor: замечаний нет.');
  process.exit(0);
}
console.log(`doctor: замечаний — ${total}. Каждое — задание: исправь и запусти doctor снова.\n`);
for (const [check, list] of Object.entries(issues)) {
  console.log(`## ${check} (${list.length})`);
  if (HINTS[check]) console.log(`Что сделать: ${HINTS[check]}`);
  for (const msg of list) console.log(`  - ${msg}`);
  console.log('');
}
console.log('Не можешь исправить сам или исправление меняет канон — покажи замечание человеку.');
process.exit(1);
