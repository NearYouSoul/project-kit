#!/bin/sh
# Панель настроек проекта: откроется в браузере.
cd "$(dirname "$0")" || exit 1
node context/scripts/settings.mjs
