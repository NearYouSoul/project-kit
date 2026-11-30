# Структура проекта

## Корень

| Файл / папка | Что это |
|---|---|
| `AGENTS.md` | вход агента: старт сессии, настройки, жёсткие правила, общие рекомендации. Пункты, которые ты допишешь, действуют наравне с исходными |
| `CLAUDE.md` | одна строка `@AGENTS.md` |
| `settings.cmd`, `settings.command` | панель настроек (Windows / macOS) |
| `board.cmd`, `board.command` | веб-доска задач — только при Backlog.md |
| `context/` | правила проекта для агента |
| `temp/` | обмен файлами человек ↔ агент |
| `archive/` | вышедшее из оборота; агент не читает без просьбы |
| `app/` | код при одном репозитории (появляется с первой задачей с кодом) |
| `<имя>/` | продуктовый репозиторий с кодом — при раскладке «два репозитория» |
| `env/` | секреты вне git — при `secrets: env` |
| `secrets/`, `.sops.yaml` | шифрованные секреты — при `secrets: sops` |
| `groma/` | карта архитектуры — если ты её заказал |
| `.obsidian/` | настройки хранилища Obsidian — если работаешь в нём |
| `.gitignore`, `.gitattributes` | что не в git; переводы строк LF |

## context/

| Файл | Что в нём |
|---|---|
| `index.md` | карта: только то, что реально есть в проекте |
| `conventions.md` | имена файлов, ссылки, frontmatter, формат канона, scope коммитов, каталог всех папок методологии |
| `workflow.md` | процесс: задачи, приёмка, канон, temp, сервисы, архитектура по запросу, работа на сервере, смысл настроек |
| `git.md` | политика и формат коммитов |
| `secrets.md` | правила работы с SOPS — только при `secrets: sops` |
| `templates/` | шаблоны: файл задачи (Kanban), файл сервиса |
| `scripts/` | `doctor.mjs`, панель настроек (`settings.mjs`, `form.mjs`, `settings-schema.json`), `board.mjs` |

## Задачи и документация

### Трекер Obsidian Kanban

```
board.md                 доска: Backlog · In Progress (2) · Review · Done
tasks/<slug>.md          файл задачи
docs/
├── roadmap.md           стадии проекта
├── product/             что строим, для кого, сценарии
├── architecture/        как устроено
├── design/              визуальный язык
├── operations/          setup.md + services/<сервис>.md
├── guides/              инструкции для человека
├── research/            исследования под решения
├── solutions/           неочевидные грабли
└── plans/               планы крупных задач
```

### Трекер Backlog.md

```
backlog/
├── config.yml           статусы, Definition of Done, порт доски
├── tasks/               задачи (план — внутри задачи)
├── milestones/          стадии проекта
├── drafts/              идеи «на потом»
├── decisions/           журнал решений
└── docs/                документация: product/, architecture/, design/,
                         operations/ (Setup, services/), guides/, research/, solutions/
```

Файлы в `backlog/` агент меняет только через CLI `backlog` — имена (`task-N - …`, `doc-N - …`) ведёт Backlog.md.

## Что попадает в git

Всё, кроме: `temp/notes.md`, содержимого `temp/scratch/`, `env/` и `.env`, состояния окна Obsidian и его плагинов, тяжёлых бинарников в `archive/`, вложенного продуктового репозитория (у него свой git).
