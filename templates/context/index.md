---
type: context
description: Карта проекта — только то, что реально существует
---

# Карта проекта

Только реально существующие папки и точки входа. Назначение папок и правила их создания — в [conventions.md](conventions.md). Создал папку или точку входа — добавь строку. Удалил — убери строку.

## Точки входа

- [AGENTS.md](../AGENTS.md) — вход агента: настройки и жёсткие правила.
- `settings.cmd` / `settings.command` — панель настроек в браузере (двойной клик).
<<#kanban>>
- [board.md](../board.md) — доска задач.
- [docs/roadmap.md](../docs/roadmap.md) — стадии проекта.
- [docs/operations/setup.md](../docs/operations/setup.md) — как поднять проект на чистой машине.
<</kanban>>
<<#backlog>>
- `board.cmd` / `board.command` — веб-доска в браузере (двойной клик): задачи, стадии, документы, решения.
- `backlog task list --plain`, `backlog milestone list` — то же из терминала.
- [Setup](../backlog/docs/operations/<<setup_file>>) — как поднять проект на чистой машине.
<</backlog>>

## Папки

| Папка | Что там |
|---|---|
| `context/` | правила методологии: карта, конвенции, git, процесс |
<<#kanban>>
| `tasks/` | файлы задач доски |
| `docs/` | документация проекта |
<<#product>>
| `docs/product/` | что строим, для кого, сценарии |
<</product>>
<<#architecture>>
| `docs/architecture/` | как устроено |
<</architecture>>
<<#design>>
| `docs/design/` | визуальный язык, токены |
<</design>>
| `docs/operations/` | запуск, сервисы, переменные |
<<#services>>
| `docs/operations/services/` | файл на каждый поднятый сервис |
<</services>>
<<#guides>>
| `docs/guides/` | инструкции для человека |
<</guides>>
<<#research>>
| `docs/research/` | исследования под решения |
<</research>>
<<#solutions>>
| `docs/solutions/` | неочевидные грабли и решения |
<</solutions>>
<<#plans>>
| `docs/plans/` | планы крупных задач |
<</plans>>
<</kanban>>
<<#backlog>>
| `backlog/` | Backlog.md: задачи, стадии, черновики, решения |
| `backlog/docs/` | документация проекта |
<<#product>>
| `backlog/docs/product/` | что строим, для кого, сценарии |
<</product>>
<<#architecture>>
| `backlog/docs/architecture/` | как устроено |
<</architecture>>
<<#design>>
| `backlog/docs/design/` | визуальный язык, токены |
<</design>>
| `backlog/docs/operations/` | запуск, сервисы, переменные |
<<#services>>
| `backlog/docs/operations/services/` | документ на каждый поднятый сервис |
<</services>>
<<#guides>>
| `backlog/docs/guides/` | инструкции для человека |
<</guides>>
<<#research>>
| `backlog/docs/research/` | исследования под решения |
<</research>>
<<#solutions>>
| `backlog/docs/solutions/` | неочевидные грабли и решения |
<</solutions>>
<</backlog>>
| `temp/` | временное: обмен человек ↔ агент, черновики |
| `archive/` | вышедшее из оборота |
<<#sops>>
| `secrets/` | зашифрованные секреты по окружениям |
<</sops>>
<<#split>>
| `<<name>>/` | продуктовый репозиторий (код) |
<</split>>
