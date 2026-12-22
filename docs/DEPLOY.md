# Розгортання Scalaris

Увесь застосунок працює на одному сервері в Docker: Caddy (HTTPS і статика), Django/Daphne, планувальник, PostgreSQL + PostGIS і Redis. Назовні відкриті лише порти 80 і 443.

## Що потрібно

- Сервер з Ubuntu або Debian, x86-64 (образ PostGIS не має офіційної збірки для ARM), від 2 ГБ пам'яті.
- [Docker Engine з плагіном Compose](https://docs.docker.com/engine/install/).
- Домен, A-запис якого вказує на сервер. HTTPS обов'язковий: без нього браузер не дає геопозицію, push і PWA.
- Поштова скринька з доступом по SMTP — для відновлення пароля.

## 1. Код і налаштування

```bash
git clone https://github.com/ttjelky/Scalaris.git /opt/scalaris
cd /opt/scalaris
cp .env.production.example .env.production
chmod 600 .env.production
```

Заповни `.env.production`. Обов'язкові три значення:

| Змінна | Що це |
|---|---|
| `DOMAIN` | домен без `https://` |
| `SECRET_KEY` | `python3 -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `DB_PASSWORD` | `python3 -c "import secrets; print(secrets.token_urlsafe(32))"` |

`DB_PASSWORD` діє лише під час першого запуску бази. Змінювати його згодом треба і в PostgreSQL, і в цьому файлі.

## 2. Запуск

Щоб не повторювати довгу команду:

```bash
alias dc='docker compose --env-file .env.production -f docker-compose.prod.yml'
```

```bash
dc up -d --build
dc ps
curl -fsS https://ТВІЙ_ДОМЕН/api/health/
```

Міграції застосовуються самі, сертифікат Caddy отримує сам. Якщо сертифіката немає — перевір DNS і чи відкриті порти 80 та 443: `dc logs web`.

Адміністратор для `/admin/`:

```bash
dc exec backend python manage.py createsuperuser
```

## 3. Необов'язкові можливості

Після зміни `.env.production` виконай `dc up -d --build`.

**Push-сповіщення.** Згенеруй ключі й запиши їх у `VAPID_PUBLIC_KEY` та `VAPID_PRIVATE_KEY`. Не міняй їх потім: старі підписки перестануть працювати.

```bash
dc run --rm --no-deps --entrypoint python backend manage.py generate_vapid_keys
```

**Discord.** У [Developer Portal](https://discord.com/developers/applications) додай redirect `https://ТВІЙ_ДОМЕН/oauth/discord/callback` і заповни `DISCORD_CLIENT_ID` та `DISCORD_CLIENT_SECRET`.

**Карта й маршрути.** Карта — векторна, з [OpenFreeMap](https://openfreemap.org): безкоштовно й без ключа, але без гарантій роботи. Якщо він недоступний або в браузері немає WebGL, застосунок показує тайли OpenStreetMap. Пішохідні маршрути рахує публічний сервер OpenStreetMap — він годиться лише для невеликого навантаження, тож перед справжнім запуском задай свій `VITE_OSRM_URL`. Власний сервер векторної карти — `VITE_VECTOR_TILES` і `CSP_VECTOR_TILES`, власні растрові тайли — `VITE_MAP_TILES` і `CSP_TILES` (у `CSP_*` — адреса сервера без шляху; без неї браузер заблокує карту).

## 4. Резервні копії

```bash
sh scripts/backup.sh
```

Копії бази й аватарів з'являться в `backups/`, старші за 14 днів видаляються. Щоночі через `crontab -e`:

```
20 3 * * * cd /opt/scalaris && sh scripts/backup.sh >> backups/backup.log 2>&1
```

Копія на тому самому сервері не врятує від втрати сервера — переноси `backups/` деінде.

**Відновлення** замінює поточні дані даними з копії:

```bash
dc stop web backend scheduler
dc exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --maintenance-db=postgres --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" --maintenance-db=postgres -T template0 "$POSTGRES_DB"'
dc exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error' < backups/db_ДАТА.dump
dc start backend
dc exec -T backend tar -C /app -xzf - < backups/media_ДАТА.tar.gz
dc up -d
```

## 5. Оновлення

```bash
sh scripts/backup.sh
git pull
dc up -d --build
```

Під час перезапуску сервера сайт недоступний кілька секунд, сокети перепідключаються самі. Відкат — `git checkout ПОПЕРЕДНІЙ_КОМІТ` і знову `dc up -d --build`; якщо оновлення змінило базу, віднови й копію.

## 6. Діагностика

| Що бачиш | Куди дивитись |
|---|---|
| Сайт не відкривається | `dc ps`, `dc logs web` |
| 502 | `dc logs backend` — чи запустився Django |
| `SECRET_KEY` не приймається | потрібно щонайменше 32 випадкові символи |
| Карта сіра, у консолі браузера помилка CSP | `CSP_VECTOR_TILES` чи `CSP_TILES` не збігається з `VITE_VECTOR_TILES` чи `VITE_MAP_TILES` |
| Лист не приходить | `dc logs backend`; для Gmail потрібен пароль застосунку |
| Заплановані активності не стартують | `dc logs scheduler` |

Один процес Daphne обслуговує все. Якщо його стане замало, запусти кілька контейнерів `backend` — стан сокетів уже спільний у Redis — і став `RUN_MIGRATIONS=false` усім, крім одного.
