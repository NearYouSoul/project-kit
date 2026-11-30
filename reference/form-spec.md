# Форма в браузере: формат spec.json

`scripts/form.mjs` показывает человеку форму и возвращает ответы агенту.

```bash
node scripts/form.mjs <spec.json> --out <answers.json> [--timeout 30]
```

- Открывает браузер сам; адрес печатает в stderr (`Форма открыта: http://127.0.0.1:…`). Браузер не открылся — дать адрес человеку.
- Ждёт, пока человек нажмёт кнопку отправки. Ответы — JSON `{ id: значение }` в stdout и в `--out`.
- Код выхода: `0` — отправлено, `2` — время вышло (`--timeout` в минутах, по умолчанию 30).
- Запускать в фоне и дождаться завершения; если агент не умеет ждать фоновые команды — с максимальным таймаутом. После завершения прочитать `--out`.

## Структура

```json
{
  "title": "Заголовок страницы",
  "intro": "Текст под заголовком. Переносы строк сохраняются.",
  "submit": "Готово",
  "doneTitle": "Готово",
  "done": "Текст после отправки",
  "sections": [
    { "title": "Секция", "note": "Подпись секции", "fields": [] }
  ]
}
```

## Поля

Общие свойства: `id` (ключ ответа), `label`, `help` (подсказка под заголовком), `value` (начальное значение — дефолт или рекомендация).

| `type` | Что это | Значение в ответе | Свои свойства |
|---|---|---|---|
| `choice` | выбор одного | строка | `options: [{ value, label?, hint?, recommended? }]` |
| `multi` | выбор нескольких | массив строк | `options` как у `choice` |
| `text` | строка | строка | `placeholder` |
| `textarea` | многострочный текст | строка | `placeholder` |
| `skills` | список скиллов с режимом | `[{ skill, mode }]` | `modes: [{ value, hint }]`, `placeholder` |
| `info` | только текст, без ответа | — | `text` |

Условия:

- `when: { "<id>": "<значение>" }` — поле показывается, только если условие выполнено (значение может быть массивом допустимых).
- `activeWhen: { … }` + `inactiveReason` — поле видно, но неактивно, с объяснением.
- `locked: true` + `lockReason` — значение показано, менять нельзя.
- `recommended: true` у варианта — метка «рекомендую».

## Пример: развёртывание (шаги 1–3)

Вопросы — только те, ответа на которые нет в брифинге; рекомендации — в `value` и `recommended`, объяснения — в `hint` и `help`.

```json
{
  "title": "Разворачиваем remind-bot",
  "intro": "Из брифинга: Telegram-бот напоминаний, Python, локально на ПК, позже Docker на сервере.\nВыбери, что нужно, — дефолты уже подставлены по брифингу.",
  "submit": "Готово",
  "done": "Ответы у агента. Вернись в чат.",
  "sections": [
    { "title": "Фундамент", "fields": [
      { "id": "name", "type": "text", "label": "Имя проекта", "help": "kebab-case латиницей — так будет называться папка", "value": "remind-bot" },
      { "id": "root", "type": "text", "label": "Где создать", "value": "E:/Obsidian/pk-tests" },
      { "id": "repo_layout", "type": "choice", "label": "Репозитории", "value": "single", "options": [
        { "value": "single", "hint": "один репозиторий — для небольших проектов", "recommended": true },
        { "value": "split", "hint": "dev + вложенный продуктовый — продукт деплоится или отдаётся отдельно" } ] },
      { "id": "tracker", "type": "choice", "label": "Задачи", "value": "backlog", "options": [
        { "value": "kanban", "hint": "доска в Obsidian, ничего не ставить" },
        { "value": "backlog", "hint": "Backlog.md: веб-доска, стадии, решения, критерии приёмки", "recommended": true } ] },
      { "id": "obsidian", "type": "choice", "label": "Работаешь в Obsidian?", "value": "yes", "options": [
        { "value": "yes" }, { "value": "no" } ] }
    ] },
    { "title": "Модули документации", "note": "Берём то, что нужно в первой стадии. Остальное агент создаст позже по каталогу.", "fields": [
      { "id": "modules", "type": "multi", "label": "Папки", "value": ["product", "architecture", "services"], "options": [
        { "value": "product", "hint": "что строим и для кого — есть пользователи и сценарии" },
        { "value": "architecture", "hint": "как устроено — в S1 пишется код" },
        { "value": "services", "hint": "сервисы — бот и планировщик" },
        { "value": "research", "hint": "нерешённая развилка: как разбирать фразы" },
        { "value": "design", "hint": "UI нет — не нужно" } ] },
      { "id": "methodology", "type": "skills", "label": "Методологические скиллы", "value": [],
        "help": "Название скилла, как его видит твой агент, — не путь к файлу. Посмотреть, какие есть: /skills в чате с агентом. Пример: compound-engineering, superpowers. Пусто — без методологии.",
        "modes": [ { "value": "always", "hint": "всегда" }, { "value": "on-request", "hint": "по запросу" } ] }
    ] },
    { "title": "Настройки", "fields": [
      { "id": "review", "type": "choice", "label": "Кто принимает задачу", "value": "user", "options": [
        { "value": "user", "hint": "ты, через Review" }, { "value": "agent", "hint": "агент сам" } ] },
      { "id": "push", "type": "choice", "label": "Push после коммита", "value": "manual", "help": "remote на GitHub ещё нет", "options": [
        { "value": "auto", "hint": "агент сам" }, { "value": "manual", "hint": "пушишь ты" } ] }
    ] },
    { "title": "Что-то ещё", "fields": [
      { "id": "comment", "type": "textarea", "label": "Комментарий агенту", "placeholder": "Необязательно" }
    ] }
  ]
}
```

Варианты настроек и их подписи — в [scripts/settings-schema.json](../scripts/settings-schema.json): брать формулировки оттуда.
