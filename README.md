<div align="center">

<img src="frontend/src/assets/scalaris-logo.svg" width="96" alt="Scalaris logo" />

# Scalaris

**A social map for spontaneous activities with people nearby.**

Open the map, see who around you is up for something right now, and pick a real place and start a meetup, a run, a hunt or a quest in a minute — everyone joins in real time.

🥉 **3rd place** at the final of the All-Ukrainian Team Programming Tournament 2026 (Star for Life Ukraine) — built in **5 days** at the tournament camp in the Carpathians.

[Case study](https://ttjelky.github.io/portfolio/en/work/scalaris/)

<img src="screenshots/map.jpg" width="100%" alt="Map with real places, people, activities and the Start button" />

</div>

## Features

- **People nearby** — PostGIS finds users within 5 km; the map shows who is ready to join right now
- **Real places on the map** — cafés, parks, pitches, museums and shops from OpenStreetMap: tap one to see what is happening there and start something right at it, or search the visible part of the map
- **Things to do**
  - *Meetup* — coffee, food, a walk, a ball game, a workout, board games, culture or just meeting
  - *Hunt* — pick a few places, visit them in any order, first to visit them all wins
  - *Cross* — a running route built from checkpoints
  - *Quest* — whoever covers the most kilometres in the time limit wins
- **Game zones** — a place where people play regularly, with a schedule, a chat and who is there now
- **Vector map in brand colours** — MapLibre + OpenFreeMap, a distinct pin for every activity type, people glide between positions
- **Start in seconds** — one *Start* button: place it on the main map, pick a time, pick people
- **Live screen for runs, hunts and quests** — big digits, an arrow to the next checkpoint or the nearest place, vibration when it counts
- **Finish** — animated result, the route you covered (stored for you only, never shown to others) and a picture for stories without the map or coordinates
- **Custom clustering** — when avatars pile up they merge into counted clusters
- **Real time** — invitations, positions and notifications over WebSockets (Django Channels + Redis)
- **Server-side game logic** — arrival at a meetup, checkpoints, hunt places and quest kilometres are all detected from location updates on the server (with GPS-jump protection), and timed activities end on their own
- **Activity chat and invites** — participants chat in real time; the host can invite more people after the start
- **Friends and privacy** — friend requests; strangers see an approximate position (~200 m) and only friends see your phone (configurable); hide from the map or disappear for a few hours; blocking cuts all ties; report users
- **Account control** — change email and password (or set one after Discord sign-up), download your data, delete your account
- **History and stats** — finished activities with your result; profile stats, the nearest goal and badges with progress
- **Push notifications and PWA** — invitations and friend requests arrive even when the app is closed; installable, with an offline page
- **Sign-in** — email + password with reset by email, or Discord OAuth2 (with `state` protection)
- **Ukrainian and English** — follows the device language, switchable in Settings
- **Mobile-first UI** — designed for people outdoors, not at a desk; light and dark theme, reduced-motion mode

## Screenshots

| People and activities nearby | Creating a run on the main map |
|:-:|:-:|
| <img src="screenshots/nearby.jpg" alt="Sheet with nearby activities, the Start button and a list of people" /> | <img src="screenshots/cross.jpg" alt="Placing the checkpoints of a run on the main map" /> |

<p align="center">
  <img src="screenshots/mobile-map.jpg" width="160" alt="Map with real places on a phone" />
  &nbsp;
  <img src="screenshots/mobile-place.jpg" width="160" alt="A café card: start coffee, a hunt or a run right here" />
  &nbsp;
  <img src="screenshots/mobile-hunt.jpg" width="160" alt="Live hunt screen with an arrow to the nearest place" />
  &nbsp;
  <img src="screenshots/mobile-quest.jpg" width="160" alt="Live quest screen with distance, rivals and time left" />
  &nbsp;
  <img src="screenshots/mobile-finish.jpg" width="160" alt="Finish screen with the result and the travelled route" />
</p>

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Backend | Django 6.0.5, Django REST Framework, SimpleJWT, Django Channels, Daphne |
| Frontend | React 19, Vite 8, Leaflet, React Router 7 |
| Database | PostgreSQL 16 + PostGIS 3.4 |
| Cache / WS | Redis 7 |
| Auth | JWT (httpOnly cookie refresh + Bearer access), Discord OAuth2 |
| Infra | Docker Compose, Caddy (automatic HTTPS), GitHub Actions |

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Git | any | |
| Docker Desktop | any | **must be running** before starting |
| Python | 3.12 | only if running backend outside Docker |
| Node.js | 20+ | for the frontend |
| GDAL + GEOS | any | only if running backend locally (not needed in Docker) |

---

## Production

One server, one command: Caddy (HTTPS, static files), Daphne, a scheduler, PostGIS and Redis — `docker-compose.prod.yml`. Step by step, with backups and updates: **[docs/DEPLOY.md](docs/DEPLOY.md)** (in Ukrainian).

---

## Quick Start

```bash
# 1. Clone
git clone https://github.com/ttjelky/Scalaris.git
cd Scalaris

# 2. Root environment (docker-compose reads this for Postgres/Redis)
cp .env.example .env
# Edit .env if you need to change ports — defaults work out of the box

# 3. Backend environment
cd backend
cp .env.example .env
# Edit backend/.env — set at minimum:
#   SECRET_KEY=<random string, 32+ characters>
#   EMAIL_HOST_USER / EMAIL_HOST_PASSWORD (Gmail app password for password reset)
#   DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET (optional, for Discord login)
cd ..

# 4. Start infrastructure + backend
docker compose up -d
docker ps   # verify scalaris-postgres, scalaris-redis, scalaris-backend are "Up"

# 5. Run migrations (happens automatically on first start, but if needed)
docker compose exec backend python manage.py migrate

# 6. Frontend (runs on your machine, not in Docker)
cd frontend
npm install
npm run dev
```

Open **https://localhost:5174** in your browser.

---

## Environment Variables

### Root `.env` (used by docker-compose)

| Variable | Default | Description |
|----------|---------|-------------|
| `DB_NAME` | `scalaris_db` | PostgreSQL database name |
| `DB_USER` | `scalaris_user` | PostgreSQL user |
| `DB_PASSWORD` | `scalaris_pass` | PostgreSQL password |
| `REDIS_PORT` | `6379` | Redis port on host |
| `POSTGRES_PORT` | `5432` | Postgres port on host |

### `backend/.env`

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SECRET_KEY` | **yes** | — | Django secret key, at least 32 characters (the server refuses a weak one when `DEBUG=False`) |
| `DEBUG` | no | `False` | Debug mode. Set `True` for development. With `False` the app enables HTTPS redirect, HSTS and secure cookies |
| `ALLOWED_HOSTS` | no | `localhost,127.0.0.1` | Comma-separated allowed hosts |
| `DB_NAME` | no | `scalaris_db` | PostgreSQL database name |
| `DB_USER` | no | `scalaris_user` | PostgreSQL user |
| `DB_PASSWORD` | no | `scalaris_pass` | PostgreSQL password |
| `DB_HOST` | no | `localhost` | PostgreSQL host (`postgres` inside Docker) |
| `DB_PORT` | no | `5432` | PostgreSQL port |
| `REDIS_HOST` | no | `127.0.0.1` | Redis host (`redis` inside Docker) |
| `REDIS_PORT` | no | `6379` | Redis port |
| `CHANNEL_LAYER` | no | `redis` | `memory` — run WebSockets without Redis (local development, single process only) |
| `EMAIL_HOST` / `EMAIL_PORT` | no | `smtp.gmail.com` / `587` | SMTP server (`465` switches to SSL) |
| `EMAIL_HOST_USER` | for email | — | Mailbox for password reset emails. Empty — emails are printed to the console |
| `EMAIL_HOST_PASSWORD` | for email | — | SMTP password (for Gmail — an app password) |
| `DEFAULT_FROM_EMAIL` | no | same as `EMAIL_HOST_USER` | Sender address |
| `FRONTEND_URL` | no | `https://localhost:5174` | Frontend address: reset-link emails, Discord redirect, CORS and CSRF |
| `CORS_ALLOWED_ORIGINS` | no | — | Extra frontend origins, comma-separated |
| `GDAL_LIBRARY_PATH` | only local | platform-dependent | Path to GDAL library (used only if the file exists; not needed in Docker) |
| `GEOS_LIBRARY_PATH` | only local | platform-dependent | Path to GEOS library (same) |
| `DISCORD_CLIENT_ID` | no | — | Discord OAuth client ID |
| `DISCORD_CLIENT_SECRET` | no | — | Discord OAuth client secret |
| `DISCORD_REDIRECT_URI` | no | `https://localhost:5174/oauth/discord/callback` | Discord OAuth redirect URI |
| `AUTH_COOKIE_SECURE` | no | `False` | Forced to `True` when `DEBUG=False` |
| `SERVE_MEDIA` | no | same as `DEBUG` | Let Django serve `/media/` (avatars) when there is no nginx/Caddy in front |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | for push | — | Web Push keys — generate with `python manage.py generate_vapid_keys` |
| `VAPID_SUBJECT` | no | `mailto:<DEFAULT_FROM_EMAIL>` | Contact for push services |
| `NUM_PROXIES` | behind a proxy | — | How many reverse proxies are in front — needed for correct rate limits |
| `SECURE_HSTS_SECONDS` | no | 30 days | HSTS lifetime (only with `DEBUG=False`) |
| `LOG_LEVEL` | no | `INFO` | Log level |

### `frontend/.env`

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_DISCORD_CLIENT_ID` | no | — | Discord Application client ID (public, safe for frontend) |
| `VITE_API_PROXY_TARGET` | no | `http://127.0.0.1:8000` | Backend address for the Vite dev proxy |
| `VITE_VECTOR_TILES` | no | OpenFreeMap | Vector map server in the OpenFreeMap layout; `off` — raster map only |
| `VITE_MAP_TILES` | no | OpenStreetMap | Custom raster tile URL (`…/{z}/{x}/{y}.png`); turns the vector map off |
| `VITE_MAP_TILES_FILTER` | no | — | `off` — disable the grey CSS filter (for tiles that are already monochrome) |
| `VITE_OSRM_URL` | no | OpenStreetMap foot server | Walking-route server |

### Scheduled task

Starting scheduled activities, reminders and ending timed runs and quests need a background process. The production compose file already runs it:

```bash
python manage.py run_scheduler       # stays running, checks every minute
python manage.py expire_activities   # or a single pass, for cron
```

---

## Project Structure

```
scalaris/
├── docker-compose.yml          # Development: PostGIS + Redis + Django backend
├── docker-compose.prod.yml     # Production: Caddy + Daphne + scheduler + PostGIS + Redis
├── .env.production.example     # Production env template
├── docs/DEPLOY.md              # Deployment guide
├── scripts/backup.sh           # Database and avatars backup
├── .env.example                # Root env template
├── backend/
│   ├── Dockerfile
│   ├── entrypoint.sh           # Waits for Postgres → migrate → Daphne
│   ├── manage.py
│   ├── requirements.in         # Direct dependencies
│   ├── requirements.txt        # Pinned versions of everything
│   ├── .env.example            # Backend env template
│   ├── config/
│   │   ├── settings.py         # All settings (DB, JWT, CORS, Channels, etc.)
│   │   ├── urls.py             # /admin/, /api/users/, /api/activities/
│   │   ├── asgi.py             # Channels + WebSocket routing
│   │   └── wsgi.py
│   ├── api/
│   │   ├── consumers.py        # WebSocket consumers (notifications, activity, zones)
│   │   ├── routing.py          # WebSocket URL patterns
│   │   └── tests.py
│   └── apps/
│       ├── users/              # User model, auth, friends, block/report, Discord OAuth
│       │   ├── models.py
│       │   ├── views/          # auth, profile, friends, discord, password_reset, ...
│       │   ├── urls.py
│       │   ├── serializers.py
│       │   ├── cookies.py      # JWT cookie helpers
│       │   └── tests/
│       └── activities/         # Activities, locations, invitations, zones
│           ├── models.py
│           ├── views/          # ActivityViewSet split by topic: joining, checkpoints, chat, social, nearby
│           ├── serializers/
│           ├── urls.py
│           ├── permissions.py
│           └── tests/
└── frontend/
    ├── Dockerfile              # Build + Caddy
    ├── Caddyfile               # HTTPS, proxy, caching, CSP
    ├── index.html
    ├── package.json
    ├── vite.config.js          # SSL + proxy /api → :8000
    ├── vitest.config.js
    ├── eslint.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx             # Routes: public (login, register) + protected (home, profile)
        ├── context/            # AuthContext (JWT state management)
        ├── api/                # Axios instance, friends API, notifications API
        ├── hooks/              # useNotifications, useActivitySocket, useZoneSocket
        ├── components/         # Map, BottomSheet, CreateFlow, LiveScreen, NearbyRail, icons, ...
        ├── pages/              # Home (map), Profile, Auth, Notifications, Welcome
        └── styles/
```

---

## Running Backend Locally (without Docker backend)

If you want to run Django on your machine instead of in Docker:

```bash
# Start only Postgres + Redis in Docker
docker compose up -d postgres redis

# Set up Python
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS / Linux
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit backend/.env — set DB_HOST=localhost, REDIS_HOST=127.0.0.1, SECRET_KEY, etc.

# Install GDAL/GEOS (see below), then:
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

### GDAL / GEOS Installation (required for local backend)

Docker installs these automatically. For local development:

**Windows** — install [OSGeo4W](https://trac.osgeo.org/osgeo4w/) (express install):
```
GDAL_LIBRARY_PATH=C:\OSGeo4W\bin\gdal313.dll
GEOS_LIBRARY_PATH=C:\OSGeo4W\bin\geos_c.dll
```

**macOS:**
```bash
brew install gdal geos
```
```
GDAL_LIBRARY_PATH=/opt/homebrew/opt/gdal/lib/libgdal.dylib
GEOS_LIBRARY_PATH=/opt/homebrew/opt/geos/lib/libgeos_c.dylib
```

**Linux:**
```bash
sudo apt install gdal-bin libgdal-dev libgeos-dev
```

---

## API Reference

Base URL: `http://127.0.0.1:8000/api/`

### Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `users/register/` | no | Create account (email, password, username) |
| POST | `users/login/` | no | Login (email or username + password), returns JWT |
| POST | `users/login/refresh/` | cookie | Rotate refresh token, return new access token |
| POST | `users/logout/` | Bearer | Blacklist refresh token |
| GET | `users/me/` | Bearer | Current user profile |
| PUT/PATCH | `users/me/` | Bearer | Update profile |

### Password Reset

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `users/password-reset/` | no | Request reset link (always returns 200) |
| POST | `users/password-reset-confirm/` | no | Confirm reset (token + new password) |

### Discord OAuth

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `users/auth/discord/` | no | Redirect to Discord authorization |
| POST | `users/oauth/discord/link/` | Bearer | Link Discord account to existing profile |
| DELETE | `users/oauth/discord/unlink/` | Bearer | Unlink Discord account |

### Friends

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `users/<id>/friend-request/` | Bearer | Send friend request |
| POST | `users/friend-requests/<id>/accept/` | Bearer | Accept request |
| DELETE | `users/friend-requests/<id>/reject/` | Bearer | Reject request |
| DELETE | `users/<id>/friend/` | Bearer | Remove friend |
| GET | `users/me/friends/` | Bearer | List friends |
| GET | `users/me/friend-requests/sent/` | Bearer | Sent requests |
| GET | `users/me/friend-requests/received/` | Bearer | Received requests |

### Block / Report

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `users/<id>/block/` | Bearer | Block user |
| DELETE | `users/<id>/block/` | Bearer | Unblock user |
| POST | `users/<id>/report/` | Bearer | Report user |
| GET | `users/blocked/` | Bearer | List blocked users |

### Activities

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `activities/` | Bearer | Activities you can see: yours, ones you're invited to, visible game zones (paginated) |
| POST | `activities/` | Bearer | Create activity |
| GET | `activities/<id>/` | Bearer | Activity detail |
| PUT/PATCH | `activities/<id>/` | Bearer | Update activity |
| DELETE | `activities/<id>/` | Bearer | Delete activity |
| GET | `activities/near-me/` | Bearer | Activities near current location |
| GET | `activities/zones/nearby/` | Bearer | Game zones near location |
| GET | `activities/my-active/` | Bearer | User's active activity |
| POST | `activities/<id>/leave/` | Bearer | Participant leaves; host cancels for everyone |
| POST | `activities/<id>/hide/` | Bearer | Hide a game zone from your map |
| POST | `activities/<id>/invite/` | Bearer | Host invites more people (`participant_ids`) |
| GET/POST | `activities/<id>/messages/` | Bearer | Participants' chat (`?before=<id>` for older) |
| POST | `activities/<id>/checkpoints/<cp>/pass/` | Bearer | Manual checkpoint pass (must be the next one and within its radius) |
| GET | `activities/<id>/checkpoints/progress/` | Bearer | Your checkpoint progress |
| GET | `activities/history/` | Bearer | Your finished and cancelled activities (paginated) |
| GET | `activities/online-count/` | — | Number of online users |

Arrival, checkpoints and quest distance are recorded automatically from `POST activities/locations/` — clients don't need to call anything else.

### Locations

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `activities/locations/` | Bearer | Create location |
| GET | `activities/locations/nearby/` | Bearer | People nearby: radius capped at 10 km, positions older than 30 min hidden, approximate (~200 m) for strangers who chose it |

### Account & settings

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET/PATCH | `users/me/` | Bearer | Profile and privacy settings (`phone_visibility`, `location_precision`, `hidden_until`, `is_visible_on_map`) |
| POST | `users/me/password/` | Bearer | Change password (or set the first one after Discord sign-up) |
| POST | `users/me/email/` | Bearer | Change email (password required if set) |
| GET | `users/me/export/` | Bearer | Download all your data as JSON |
| POST | `users/me/delete/` | Bearer | Delete the account permanently |
| GET | `users/<id>/stats/` | Bearer | Profile stats |
| GET | `users/me/push/config/` | Bearer | Public VAPID key (or `null` if push is off) |
| POST/DELETE | `users/me/push/` | Bearer | Subscribe / unsubscribe this browser |

### Invitations

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `activities/invitations/` | Bearer | List invitations |
| POST | `activities/invitations/` | Bearer | Send invitation |
| PATCH | `activities/invitations/<id>/respond/` | Bearer | Accept/decline invitation |

### WebSocket Endpoints

Connect to `ws://127.0.0.1:8000/api/ws/<path>/`, then authenticate with the **first message** — the token is never put in the URL (it would end up in proxy and server logs):

```json
{"type": "auth", "token": "<access token>"}
```

Until then any other message closes the socket with code `4001`; `4003` means you're not a participant. The Origin must match `ALLOWED_HOSTS`.

| Path | Description |
|------|-------------|
| `ws/notifications/` | Real-time notification count updates |
| `ws/activity/<id>/` | Participants (with avatar, checkpoints and quest km), end of the activity and chat messages |
| `ws/zones/` | Broadcast when a game zone is deleted |

---

## Running Tests

```bash
# Backend (requires running Postgres with PostGIS)
cd backend
python manage.py test apps api.tests

# Frontend
cd frontend
npm run test          # single run
npm run test:watch    # watch mode
```

---

## Linting & Formatting

```bash
# Frontend (JS/JSX)
cd frontend
npm run lint
```

CI (`.github/workflows/ci.yml`) runs frontend lint, tests and build, and backend tests against PostGIS on every push and pull request.

---

## Troubleshooting

### `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`
Docker Desktop isn't running. Launch it and wait for the whale icon to stop animating.

### `psycopg2.OperationalError: connection to server at "localhost" ... Connection refused`
Postgres container isn't up. Run `docker ps`. If missing, check `docker compose logs postgres`.

### `OSError: couldn't load GDAL library`
GDAL/GEOS not installed, or paths in `backend/.env` don't match. See GDAL/GEOS installation above.

### Frontend shows blank page / won't start
Check `node -v` — must be 20+. Delete `node_modules` and reinstall: `rm -rf node_modules && npm install`.

### WebSocket connection fails in browser
Ensure backend is running on port 8000. Vite proxies `/api/ws/` automatically.

### `EMAIL_HOST_USER not set` or password reset emails not working
Set `EMAIL_HOST_USER` and `EMAIL_HOST_PASSWORD` in `backend/.env`. For Gmail, use an [App Password](https://myaccount.google.com/apppasswords), not your regular password.

### CORS errors
The backend allows `FRONTEND_URL` plus anything in `CORS_ALLOWED_ORIGINS` (both in `backend/.env`). With `DEBUG=True` it also allows `https://localhost:*` and your LAN (`https://192.168.*`).

### Map shows "API KEY REQUIRED" or is blank
The map is a vector one from OpenFreeMap (no key), with OpenStreetMap raster tiles as a fallback when WebGL or the server is unavailable. If it stays blank, check `VITE_VECTOR_TILES` / `VITE_MAP_TILES` and the matching `CSP_*` values.

### Push notifications toggle is disabled
Either the server has no VAPID keys (`python manage.py generate_vapid_keys` → `backend/.env`), the browser blocked notifications for the site, or (on iPhone) the app isn't added to the Home Screen.

---

## Team

Built in 5 days at the All-Ukrainian Team Programming Tournament 2026 final:

- **[Oleksii Bezklynskyi](https://github.com/ttjelky)** — team lead, ~50% of the code, design, logo and technical decisions
- **Serhii Deineha** ([@dergo0-0](https://github.com/dergo0-0))
- **Artem Tsvelykh** ([@TrrippleV](https://github.com/TrrippleV))

Maintained by Oleksii Bezklynskyi.

## License

[MIT](LICENSE)
