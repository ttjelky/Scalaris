#!/bin/sh
# Чекає на базу, за потреби застосовує міграції й запускає передану команду.
set -e

python manage.py wait_for_db

# Міграції виконує лише сервер API; планувальнику ставимо RUN_MIGRATIONS=false
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  python manage.py migrate --noinput
fi

exec "$@"
