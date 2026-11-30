# <<name>>

<<summary>>

<<#kanban>>
Продукт — `docs/product/`, стадии — [docs/roadmap.md](docs/roadmap.md).
<</kanban>>
<<#backlog>>
Продукт — `backlog/docs/product/`, стадии — `backlog milestone list`.
<</backlog>>

## Старт сессии

Выполни по порядку, до любой работы:

1. `workspace` ниже не `local` — `git pull --ff-only`.
2. `git status`. Незакоммиченные изменения сделал человек — не откатывай. Изменён только блок «Настройки» в этом файле — закоммить: `chore(context): настройки`.
3. Прочитай целиком:
   - [context/index.md](context/index.md) — что есть в проекте;
   - [context/conventions.md](context/conventions.md) — имена, ссылки, каталог папок;
   - [context/workflow.md](context/workflow.md) — процесс и смысл настроек;
   - [context/git.md](context/git.md) — коммиты;
<<#sops>>
   - [context/secrets.md](context/secrets.md) — секреты;
<</sops>>
<<#kanban>>
   - [board.md](board.md) — доска задач.
<</kanban>>
<<#backlog>>
4. `backlog instructions overview` и `backlog task list --plain`.
<</backlog>>

## Настройки

```yaml
<<settings_block>>
```

Значения и что из них следует — раздел «Настройки» в [context/workflow.md](context/workflow.md).

## Жёсткие правила

- Задачу сначала заведи, потом работай.
<<#kanban>>
- Канон (`docs/product/`, `docs/architecture/`, `docs/design/`, `docs/operations/`) меняй только с согласия человека.
<</kanban>>
<<#backlog>>
- Канон (`backlog/docs/product/`, `architecture/`, `design/`, `operations/`) и решения (`backlog/decisions/`) меняй только с согласия человека.
- Всё в `backlog/` — только через CLI `backlog`.
<</backlog>>
<<#split>>
- Код — только внутри `<<name>>/` (отдельный репозиторий), документация и задачи — в корне. Перед коммитом проверь `git rev-parse --show-toplevel`.
<</split>>
- Методологические скиллы — только из `methodology` и в указанном режиме. Пусто — никакие, даже если среда агента предлагает их сама.
- Файлы не удаляй без разрешения человека. Устаревшее — в архив.
- `archive/` не читай без прямой просьбы. `temp/refs/` не открывай без конкретной задачи.
- Значения секретов не выводи никуда: чат, логи, коммиты, документация.
<<#sops>>
- Секреты — по [context/secrets.md](context/secrets.md).
<</sops>>
- Перед закрытием задачи — `node context/scripts/doctor.mjs`. Его замечания — задания: исправь и запусти снова.

## Как мы работаем

- Человек и агент работают в проекте на равных. Всё, что ты сделал, должно быть видно в файлах, задачах и git, а не только в чате.
- Общайся по-русски. Код, команды, технические термины — на английском, как есть.
- Скилл из `methodology` позволяет настроить путь своих артефактов — клади их в структуру проекта.
- Пункты, которые человек допишет в этот файл, действуют наравне с исходными.

