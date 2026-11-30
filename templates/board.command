#!/bin/sh
# Веб-доска Backlog.md этого проекта: откроется в браузере. Закрой окно, чтобы остановить.
cd "$(dirname "$0")" || exit 1
node context/scripts/board.mjs
