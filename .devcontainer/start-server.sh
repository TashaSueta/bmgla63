#!/usr/bin/env bash
# Автозапуск сервера в GitHub Codespaces.
# Если сервер уже поднят (например, вы запустили его вручную) — ничего не делаем.
set -u
cd "$(dirname "$0")/.." || exit 1

if curl -sf -m 2 http://127.0.0.1:3000/api/bootstrap >/dev/null 2>&1; then
  echo "▸ Сервер уже работает: http://localhost:3000"
  exit 0
fi

echo "▸ Запускаю «Белую мглу» на порту 3000…"
nohup npm start >/tmp/belaya-mgla.log 2>&1 &
echo "▸ Лог сервера: /tmp/belaya-mgla.log"
echo "▸ Через несколько секунд сайт откроется на порту 3000 (вкладка Ports)."
