# syntax=docker/dockerfile:1

# ---------- Збірка ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Ці значення потрапляють у бандл, тож мають бути відомі під час збірки
ARG VITE_DISCORD_CLIENT_ID=""
ARG VITE_VECTOR_TILES=""
ARG VITE_MAP_TILES=""
ARG VITE_MAP_TILES_FILTER=""
ARG VITE_OSRM_URL=""
RUN npm run build

# ---------- Caddy: HTTPS, статика, проксі до API ----------
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/www
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:2019/config/ || exit 1
