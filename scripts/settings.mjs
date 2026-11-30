#!/usr/bin/env node
// project-kit settings: панель настроек проекта в браузере.
//   node context/scripts/settings.mjs   (или двойной клик по settings.cmd / settings.command в корне)
// Читает блок «## Настройки» из AGENTS.md, показывает форму, по «Сохранить» переписывает только этот блок.
// Ничего не коммитит: изменённый AGENTS.md коммитит агент в следующей сессии.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCHEMA = JSON.parse(fs.readFileSync(path.join(HERE, 'settings-schema.json'), 'utf8'));
const BLOCK = /(## Настройки\s*\n+```yaml\n)([\s\S]*?)(\n```)/;

// Yaml-блок настроек: ключи в порядке схемы, без комментариев — смысл значений в context/workflow.md,
// подписи для человека — в панели настроек.
export function renderSettingsBlock(values) {
  const lines = [];
  for (const key of Object.keys(SCHEMA)) {
    const s = SCHEMA[key];
    if (s.when && !Object.entries(s.when).every(([k, v]) => values[k] === v)) continue;
    const v = values[key] ?? s.default;
    if (s.type === 'skills') {
      lines.push(`${key}:${v.length ? '' : ' []'}`);
      for (const x of v) lines.push(`  - skill: ${x.skill}`, `    mode: ${x.mode}`);
    } else lines.push(`${key}: ${v}`);
  }
  return lines.join('\n');
}

// Разбирает yaml-блок настроек из текста AGENTS.md.
export function readSettings(agentsText) {
  const m = agentsText.replace(/\r\n/g, '\n').match(BLOCK);
  if (!m) return null;
  const out = {};
  let list = null;
  for (const line of m[2].split('\n')) {
    const kv = line.match(/^([a-z_]+):\s*([^#]*?)\s*(#.*)?$/);
    if (kv) {
      list = null;
      out[kv[1]] = kv[2] === '[]' ? [] : kv[2];
      if (kv[2] === '' && SCHEMA[kv[1]]?.type === 'skills') { out[kv[1]] = []; list = out[kv[1]]; }
      continue;
    }
    const sk = line.match(/^\s+-\s*skill:\s*(.+?)\s*$/);
    if (sk && list) { list.push({ skill: sk[1], mode: 'on-request' }); continue; }
    const md = line.match(/^\s+mode:\s*(\S+)/);
    if (md && list?.length) list[list.length - 1].mode = md[1];
  }
  return out;
}

export function writeSettings(agentsText, values) {
  return agentsText.replace(/\r\n/g, '\n').replace(BLOCK, (_, head, __, tail) => head + renderSettingsBlock(values) + tail);
}

function buildSpec(values, name) {
  const fields = [];
  for (const [key, s] of Object.entries(SCHEMA)) {
    const f = { id: key, label: s.label, help: s.help, value: values[key] ?? s.default, locked: s.locked, when: s.when, activeWhen: s.activeWhen, inactiveReason: s.inactiveReason };
    if (s.type === 'skills') Object.assign(f, { type: 'skills', modes: s.modes });
    else if (s.type === 'text') Object.assign(f, { type: 'text', placeholder: s.placeholder, help: s.note });
    else Object.assign(f, { type: 'choice', options: s.options, help: s.help || s.note });
    if (s.locked) f.lockReason = 'Меняется только через скилл project-kit — это смена устройства проекта.';
    fields.push(f);
  }
  return {
    title: `Настройки — ${name}`,
    intro: 'Значения пишутся в блок «Настройки» в AGENTS.md. Агент подхватит их в следующей сессии и сам закоммитит изменение.',
    submit: 'Сохранить',
    doneTitle: 'Сохранено',
    done: 'AGENTS.md обновлён. Вкладку можно закрыть.',
    sections: [{ title: 'Работа агента', fields }],
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const { runForm } = await import('./form.mjs');
  const root = path.resolve(HERE, '..', '..');
  const agentsPath = path.join(root, 'AGENTS.md');
  if (!fs.existsSync(agentsPath)) { console.error(`Нет AGENTS.md в ${root}`); process.exit(1); }
  const text = fs.readFileSync(agentsPath, 'utf8');
  const values = readSettings(text);
  if (!values) { console.error('В AGENTS.md нет блока «## Настройки» с ```yaml'); process.exit(1); }
  const name = (text.match(/^#\s+(.+)$/m) || [, path.basename(root)])[1];
  console.log('Панель настроек открывается в браузере. Окно терминала закроется после «Сохранить».');
  try {
    const answers = await runForm(buildSpec(values, name), { open: !process.argv.includes('--no-open'), log: console.log });
    for (const [k, s] of Object.entries(SCHEMA)) if (s.locked) answers[k] = values[k];
    fs.writeFileSync(agentsPath, writeSettings(fs.readFileSync(agentsPath, 'utf8'), { ...values, ...answers }));
    console.log('Сохранено в AGENTS.md.');
  } catch {
    console.log('Время вышло — ничего не изменено.');
    process.exit(2);
  }
}
