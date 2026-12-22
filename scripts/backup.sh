#!/bin/sh
# Резервна копія бази й аватарів у backups/. Запускати на сервері з кореня проєкту:
#   sh scripts/backup.sh
# Cron (щоночі о 3:20):  20 3 * * *  cd /opt/scalaris && sh scripts/backup.sh
set -eu

KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H-%M)"
COMPOSE="docker compose --env-file .env.production -f docker-compose.prod.yml"

umask 077
mkdir -p backups

# спершу в .part: обірвана копія не видаватиме себе за справжню
$COMPOSE exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "backups/db_$STAMP.dump.part"
mv "backups/db_$STAMP.dump.part" "backups/db_$STAMP.dump"

$COMPOSE exec -T backend tar -C /app -czf - media > "backups/media_$STAMP.tar.gz.part"
mv "backups/media_$STAMP.tar.gz.part" "backups/media_$STAMP.tar.gz"

find backups -type f \( -name 'db_*' -o -name 'media_*' \) -mtime "+$KEEP_DAYS" -delete
echo "Готово: backups/db_$STAMP.dump, backups/media_$STAMP.tar.gz"
