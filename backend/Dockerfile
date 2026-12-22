# syntax=docker/dockerfile:1

# ---------- Залежності ----------
FROM python:3.12-slim-trixie AS deps
RUN python -m venv /venv
COPY requirements.txt /tmp/requirements.txt
RUN /venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt

# ---------- Застосунок ----------
FROM python:3.12-slim-trixie
# GeoDjango потребує GDAL, GEOS і PROJ (приходять разом із gdal-bin)
RUN apt-get update \
    && apt-get install -y --no-install-recommends gdal-bin \
    && rm -rf /var/lib/apt/lists/*

ENV PATH="/venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=deps /venv /venv
COPY . .

# Статика адмінки збирається в образ; ключ тут потрібен лише для запуску команди
RUN SECRET_KEY=collectstatic-only-not-used-at-runtime-000000 python manage.py collectstatic --noinput \
    && chmod +x entrypoint.sh \
    && useradd --system --uid 10001 --home-dir /app --shell /usr/sbin/nologin scalaris \
    && mkdir -p /app/media && chown scalaris /app/media

USER scalaris
VOLUME /app/media
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 CMD ["python", "healthcheck.py"]
ENTRYPOINT ["./entrypoint.sh"]
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "config.asgi:application"]
