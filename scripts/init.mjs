#!/usr/bin/env node
// project-kit init: создаёт проект по манифесту.
//   node init.mjs --check <manifest.json>   проверить зависимости, ничего не создавать
//   node init.mjs <manifest.json>           создать проект
// Без зависимостей: только встроенные модули Node.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SCHEMA, renderSettingsBlock } from './settings.mjs';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TPL = path.join(KIT, 'templates');

// Настройки и их допустимые значения — из settings-schema.json (общая схема для init, doctor и панели).
const ALLOWED = Object.fromEntries(Object.entries(SCHEMA)
  .filter(([k, v]) => v.options && !['tracker', 'repo_layout'].includes(k))
  .map(([k, v]) => [k, v.options.map(o => o.value)]));
const DEFAULTS = Object.fromEntries(Object.entries(SCHEMA)
  .filter(([k]) => !['tracker', 'repo_layout', 'product_repo'].includes(k))
  .map(([k, v]) => [k, v.default]));
const MODULES = ['product', 'architecture', 'design', 'services', 'guides', 'research', 'solutions', 'plans'];
const MODULE_DIRS = {
  product: 'docs/product', architecture: 'docs/architecture', design: 'docs/design',
  services: 'docs/operations/services', guides: 'docs/guides', research: 'docs/research',
  solutions: 'docs/solutions', plans: 'docs/plans',
};

// Команды установки. Ставит агент и только после подтверждения человека.
const INSTALL = {
  git: { win32: 'winget install --id Git.Git -e', darwin: 'brew install git', linux: 'sudo apt install git' },
  node: { win32: 'winget install --id OpenJS.NodeJS.LTS -e', darwin: 'brew install node', linux: 'https://nodejs.org/en/download (пакет nodejs в apt часто устаревший)' },
  sops: { win32: 'winget install --id Mozilla.SOPS -e', darwin: 'brew install sops', linux: 'https://github.com/getsops/sops/releases' },
  age: { win32: 'winget install --id FiloSottile.age -e', darwin: 'brew install age', linux: 'sudo apt install age' },
  gh: { win32: 'winget install --id GitHub.cli -e', darwin: 'brew install gh', linux: 'https://github.com/cli/cli/blob/trunk/docs/install_linux.md' },
  backlog: { win32: 'npm i -g backlog.md', darwin: 'npm i -g backlog.md', linux: 'npm i -g backlog.md' },
};

// Backlog.md: колонки и Definition of Done проекта.
const BACKLOG_STATUSES = ['Backlog', 'In Progress', 'Review', 'Done'];
const BACKLOG_DOD = [
  '`node context/scripts/doctor.mjs` — замечаний нет',
  'Правки канона (строки «Канон:» в заметках) показаны человеку; согласованные применены',
  'Человек пользуется построенным руками — гайд в backlog/docs/guides/ написан или обновлён',
  'Коммит по context/git.md',
];

function fail(msg) {
  console.error(`ОШИБКА: ${msg}`);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  return { ok: !r.error && r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// npm на Windows ставит CLI как .cmd-обёртку, которую нельзя запустить без shell,
// а shell ломает многострочные аргументы. Поэтому на Windows запускаем cli.js через node.
function resolveCli(name, pkg, entry) {
  if (process.platform !== 'win32') return { cmd: name, pre: [] };
  const w = run('where', [name]);
  for (const p of w.out.split(/\r?\n/).filter(Boolean)) {
    const js = path.join(path.dirname(p), 'node_modules', pkg, entry);
    if (fs.existsSync(js)) return { cmd: process.execPath, pre: [js] };
    if (p.toLowerCase().endsWith('.exe')) return { cmd: p, pre: [] };
  }
  return { cmd: name, pre: [] };
}
const BACKLOG = resolveCli('backlog', 'backlog.md', 'cli.js');
const runBacklog = (args, opts) => run(BACKLOG.cmd, [...BACKLOG.pre, ...args], opts);

// ---------- манифест ----------

function loadManifest(file) {
  if (!file) fail('не указан путь к манифесту');
  let m;
  try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(`манифест не читается: ${e.message}`); }

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.name || '')) fail('name — kebab-case латиницей');
  if (!m.root || !fs.existsSync(m.root)) fail(`root не существует: ${m.root}`);
  if (!m.summary) fail('summary пустой');
  m.repo_layout ??= 'single';
  if (!['single', 'split'].includes(m.repo_layout)) fail('repo_layout: single | split');
  m.obsidian = m.obsidian !== false;
  m.tracker ??= 'kanban';
  if (!['kanban', 'backlog'].includes(m.tracker)) fail('tracker: kanban | backlog');
  m.modules ??= [];
  for (const mod of m.modules) if (!MODULES.includes(mod)) fail(`неизвестный модуль: ${mod}`);
  if (m.tracker === 'backlog' && m.modules.includes('plans')) fail('модуль plans не нужен при tracker: backlog — план живёт в задаче');

  m.settings = { ...DEFAULTS, ...(m.settings || {}) };
  for (const [k, vals] of Object.entries(ALLOWED)) {
    if (!vals.includes(m.settings[k])) fail(`settings.${k}: ${vals.join(' | ')}`);
  }
  if (!Array.isArray(m.settings.methodology)) fail('settings.methodology — список');
  for (const x of m.settings.methodology) {
    if (!x.skill || !['always', 'on-request'].includes(x.mode)) fail('methodology: {"skill": "...", "mode": "always" | "on-request"}');
  }

  m.target = path.join(m.root, m.repo_layout === 'split' ? `${m.name}-dev` : m.name);
  return m;
}

// ---------- зависимости ----------

function checkDeps(m) {
  const need = ['git', 'node'];
  if (m.tracker === 'backlog') need.push('backlog');
  if (m.settings.secrets === 'sops') need.push('sops', 'age');
  const rows = [];
  for (const tool of [...need, 'gh']) {
    let found = null;
    if (tool === 'node') {
      const major = Number(process.versions.node.split('.')[0]);
      found = major >= 18 ? `v${process.versions.node}` : null;
    } else {
      const r = tool === 'backlog' ? runBacklog(['--version']) : run(tool, ['--version']);
      if (r.ok) found = (r.out || r.err).split('\n')[0];
    }
    rows.push({ tool, required: need.includes(tool), found, install: INSTALL[tool][process.platform] || INSTALL[tool].linux });
  }
  return rows;
}

function printDeps(rows) {
  console.log('Зависимости:');
  for (const r of rows) {
    const tag = r.required ? 'нужно' : 'опционально';
    console.log(r.found ? `  ✓ ${r.tool} — ${r.found}` : `  ✗ ${r.tool} (${tag}) — нет. Установка: ${r.install}`);
  }
}

// ---------- шаблоны ----------

function vars(m, extra) {
  return {
    name: m.name,
    summary: m.summary,
    date: new Date().toLocaleDateString('sv-SE'),
    repo_layout: m.repo_layout,
    tracker: m.tracker,
    settings_block: renderSettingsBlock({ ...m.settings, tracker: m.tracker, repo_layout: m.repo_layout, product_repo: '' }),
    ...extra,
  };
}

function flags(m) {
  const f = {
    split: m.repo_layout === 'split',
    single: m.repo_layout === 'single',
    kanban: m.tracker === 'kanban',
    backlog: m.tracker === 'backlog',
    sops: m.settings.secrets === 'sops',
    obsidian: m.obsidian,
  };
  for (const mod of MODULES) f[mod] = m.modules.includes(mod);
  return f;
}

function render(rel, v, f) {
  // условия внутри строки: <<#x>>текст<</x>>
  const src = fs.readFileSync(path.join(TPL, rel), 'utf8').replace(/\r\n/g, '\n').replace(/<<#([a-z_]+)>>([^\n]*?)<<\/\1>>/g, (_, k, body) => {
    if (!(k in f)) throw new Error(`${rel}: неизвестное условие ${k}`);
    return f[k] ? body : '';
  });
  const out = [];
  const stack = [];
  for (const line of src.split('\n')) {
    const open = line.match(/^<<#([a-z_]+)>>\s*$/);
    const close = line.match(/^<<\/([a-z_]+)>>\s*$/);
    if (open) {
      if (!(open[1] in f)) throw new Error(`${rel}: неизвестное условие ${open[1]}`);
      stack.push(f[open[1]]);
      continue;
    }
    if (close) { stack.pop(); continue; }
    if (stack.every(Boolean)) out.push(line);
  }
  const text = out.join('\n').replace(/<<([a-z_]+)>>/g, (_, k) => {
    if (!(k in v)) throw new Error(`${rel}: неизвестная переменная ${k}`);
    return String(v[k]);
  });
  if (/<<[#/]?[a-z_]+>>/.test(text)) throw new Error(`${rel}: остались необработанные метки`);
  return text;
}

// ---------- age-ключ ----------

function ageKeyFile() {
  if (process.env.SOPS_AGE_KEY_FILE) return process.env.SOPS_AGE_KEY_FILE;
  if (process.platform === 'win32') return path.join(process.env.APPDATA || os.homedir(), 'sops', 'age', 'keys.txt');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'sops', 'age', 'keys.txt');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'sops', 'age', 'keys.txt');
}

function agePublicKey(report) {
  const file = ageKeyFile();
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const r = run('age-keygen', ['-o', file]);
    if (!r.ok) fail(`age-keygen не сработал: ${r.err}`);
    report.human.push(`Создан приватный age-ключ машины: ${file}. Сохрани его копию в менеджер паролей — без него секреты не расшифровать.`);
  }
  const r = run('age-keygen', ['-y', file]);
  if (!r.ok || !r.out.startsWith('age1')) fail(`не удалось получить публичный ключ из ${file}`);
  return r.out.split('\n')[0];
}

// ---------- Backlog.md ----------

// Инициализирует Backlog.md без записи в AGENTS.md/CLAUDE.md, настраивает статусы, DoD
// и создаёт документ Setup. Возвращает имя файла Setup для ссылки (пробелы — %20).
function setupBacklog(m, v, f, report) {
  const bl = (args) => {
    const r = runBacklog(args, { cwd: m.target });
    if (!r.ok) fail(`backlog ${args[0]} ${args[1] || ''}: ${r.err || r.out}`);
    return r.out;
  };
  bl(['init', m.name, '--defaults', '--agent-instructions', 'none', '--auto-open-browser', 'false']);

  const cfgPath = path.join(m.target, 'backlog', 'config.yml');
  let cfg = fs.readFileSync(cfgPath, 'utf8');
  cfg = cfg
    .replace(/^default_status:.*$/m, `default_status: "${BACKLOG_STATUSES[0]}"`)
    .replace(/^statuses:.*$/m, `statuses: [${BACKLOG_STATUSES.map(s => `"${s}"`).join(', ')}]`);
  cfg = cfg.trimEnd() + '\ndefinition_of_done:\n' + BACKLOG_DOD.map(d => `  - "${d.replace(/"/g, '\\"')}"`).join('\n') + '\n';
  fs.writeFileSync(cfgPath, cfg);
  bl(['config', 'set', 'remoteOperations', 'false']);
  bl(['config', 'set', 'defaultAssignee', '@agent']);
  // свой порт доски на проект: два проекта не делят 6420
  const hash = [...m.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  bl(['config', 'set', 'defaultPort', String(6421 + (hash % 500))]);

  const created = bl(['doc', 'create', 'Setup', '-p', 'operations', '-t', 'guide', '--plain']);
  const id = created.match(/doc-\d+/)?.[0];
  const docPath = created.match(/Path:\s*(.+\.md)/)?.[1]?.trim();
  if (!id || !docPath) fail(`не разобран ответ backlog doc create: ${created}`);
  const body = render('docs/operations/setup.md', v, f).replace(/^---[\s\S]*?\n---\n+/, '');
  bl(['doc', 'update', id, '--content', body]);

  for (const p of ['backlog/config.yml', docPath]) report.created.push(p);
  return encodeURI(path.basename(docPath)).replace(/%25/g, '%');
}

// ---------- создание ----------

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args[0] === '--check';
  const m = loadManifest(checkOnly ? args[1] : args[0]);

  const deps = checkDeps(m);
  printDeps(deps);
  const missing = deps.filter(d => d.required && !d.found);
  if (checkOnly) {
    console.log(`\nПроект будет создан в: ${m.target}`);
    process.exit(0);
  }
  if (missing.length) fail(`не хватает: ${missing.map(d => d.tool).join(', ')}`);

  if (fs.existsSync(m.target) && fs.readdirSync(m.target).length) fail(`папка не пустая: ${m.target}`);

  const report = { created: [], human: [] };
  const f = flags(m);
  const extra = {};
  if (f.sops) extra.age_key = agePublicKey(report);
  const v = vars(m, extra);

  // Obsidian при сохранении убирает финальный перевод строки — пишем эти файлы так же, без шума в git.
  const obsidianOwned = (rel) => rel === 'board.md' || rel.startsWith('.obsidian/');
  const write = (rel, content) => {
    const abs = path.join(m.target, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const body = obsidianOwned(rel) ? content.replace(/\n+$/, '') : (content.endsWith('\n') || !content ? content : content + '\n');
    fs.writeFileSync(abs, body);
    report.created.push(rel);
  };
  const keep = (dir) => write(`${dir}/.gitkeep`, '');
  const tpl = (from, to = from) => write(to, render(from, v, f));

  // git — первым: Backlog.md работает внутри репозитория
  const gitInit = (dir) => {
    fs.mkdirSync(dir, { recursive: true });
    let r = run('git', ['init', '-b', 'main'], { cwd: dir });
    if (!r.ok) r = run('git', ['init'], { cwd: dir });
    if (!r.ok) fail(`git init в ${dir}: ${r.err}`);
  };
  gitInit(m.target);

  // трекер
  if (f.backlog) v.setup_file = setupBacklog(m, v, f, report);
  else {
    tpl('board.md');
    keep('tasks');
    tpl('docs/roadmap.md');
    tpl('docs/operations/setup.md');
    tpl('context/templates/task.md');
  }

  // вход
  const guidelines = fs.readFileSync(path.join(TPL, 'agent-guidelines.md'), 'utf8');
  write('AGENTS.md', render('AGENTS.md', v, f).trimEnd() + '\n\n' + guidelines);
  tpl('CLAUDE.md');
  tpl('gitignore', '.gitignore');
  tpl('gitattributes', '.gitattributes');

  // context
  for (const file of ['index.md', 'conventions.md', 'git.md', 'templates/service.md']) tpl(`context/${file}`);
  tpl(f.backlog ? 'context/workflow-backlog.md' : 'context/workflow.md', 'context/workflow.md');
  if (f.sops) tpl('context/secrets.md');
  // скрипты проекта: проверка и панель настроек
  for (const file of ['doctor.mjs', 'settings.mjs', 'form.mjs', 'settings-schema.json']) {
    write(`context/scripts/${file}`, fs.readFileSync(path.join(KIT, 'scripts', file), 'utf8'));
  }
  // лаунчеры в корне: двойной клик → браузер
  const launchers = ['settings'];
  if (f.backlog) {
    launchers.push('board');
    write('context/scripts/board.mjs', fs.readFileSync(path.join(KIT, 'scripts', 'board.mjs'), 'utf8'));
  }
  for (const l of launchers) {
    write(`${l}.cmd`, fs.readFileSync(path.join(TPL, `${l}.cmd`), 'utf8').replace(/\r?\n/g, '\r\n'));
    write(`${l}.command`, fs.readFileSync(path.join(TPL, `${l}.command`), 'utf8'));
    if (process.platform !== 'win32') fs.chmodSync(path.join(m.target, `${l}.command`), 0o755);
    // бит исполнения для macOS хранится в git; на Windows его можно задать только через индекс
    run('git', ['add', '--chmod=+x', `${l}.command`], { cwd: m.target });
  }
  report.human.push('Панель настроек: двойной клик по settings.cmd (Windows) или settings.command (macOS).');
  if (f.backlog) report.human.push('Веб-доска: двойной клик по board.cmd (Windows) или board.command (macOS). Закрыть окно — остановить доску.');

  // модули docs, temp, archive
  const docsRoot = f.backlog ? 'backlog/docs' : 'docs';
  for (const mod of m.modules) keep(path.posix.join(docsRoot, MODULE_DIRS[mod].replace(/^docs\//, '')));
  for (const dir of ['temp/inbox', 'temp/outbox', 'temp/scratch', 'temp/refs', 'archive']) keep(dir);
  write('temp/notes.md', '# Заметки\n');

  // Obsidian
  if (f.obsidian) {
    tpl('obsidian/app.json', '.obsidian/app.json');
    tpl('obsidian/graph.json', '.obsidian/graph.json');
    report.human.push('Открыть папку проекта в Obsidian как хранилище.');
    if (f.kanban) {
      report.human.push('Obsidian: поставить community-плагин Kanban (Settings → Community plugins → Browse → Kanban).');
      report.human.push('Obsidian: в board.md у колонки Done нажать «⋮» → Mark as complete. Это настройка колонки, а не перенос карточек.');
    }
  }

  // продуктовый репозиторий
  if (f.split) {
    tpl('product/AGENTS.md', `${m.name}/AGENTS.md`);
    tpl('CLAUDE.md', `${m.name}/CLAUDE.md`);
    tpl('gitattributes', `${m.name}/.gitattributes`);
    gitInit(path.join(m.target, m.name));
    report.human.push(`Создать два remote: для dev-репозитория и для ${m.name}/. URL продукта вписать в product_repo в AGENTS.md.`);
  } else {
    report.human.push('Создать remote на GitHub (агент может сделать через gh — после подтверждения).');
  }

  // секреты
  if (f.sops) {
    tpl('sops.yaml', '.sops.yaml');
    for (const env of ['dev', 'prod']) {
      const rel = `secrets/${env}.yaml`;
      write(rel, 'example: change-me\n');
      const r = run('sops', ['encrypt', '--in-place', rel], { cwd: m.target });
      if (!r.ok) fail(`sops не зашифровал ${rel}: ${r.err}`);
    }
    report.human.push('prod-значения секретов вводить самому: sops edit secrets/prod.yaml.');
  }

  console.log(`\nПроект создан: ${m.target}`);
  console.log(`Файлов: ${report.created.length}`);
  for (const rel of report.created) console.log(`  ${rel}`);
  console.log('\nОсталось человеку:');
  for (const h of report.human) console.log(`  - ${h}`);
}

main();
