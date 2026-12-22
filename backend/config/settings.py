"""
Django settings for config project.
"""

import os
import platform
import sys
from datetime import timedelta
from pathlib import Path

from decouple import config
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def _bool(name, default=False):
    return config(name, default=str(default)).strip().lower() in ('true', '1', 'yes', 'on')


# За замовчуванням — продакшн-режим. Для розробки явно DEBUG=True у .env.
DEBUG = _bool('DEBUG')
TESTING = len(sys.argv) > 1 and sys.argv[1] == 'test'

SECRET_KEY = config('SECRET_KEY')
# Цим ключем підписано всі JWT: з ключем із прикладу будь-хто зайде під будь-ким
if not DEBUG and not TESTING and (len(SECRET_KEY) < 32 or SECRET_KEY.startswith('change-me')):
    raise ImproperlyConfigured(
        'SECRET_KEY закороткий або взятий із прикладу. Згенеруй новий: '
        'python -c "import secrets; print(secrets.token_urlsafe(64))"'
    )


def _csv(name, default=''):
    return [item.strip() for item in config(name, default=default).split(',') if item.strip()]


ALLOWED_HOSTS = _csv('ALLOWED_HOSTS', 'localhost,127.0.0.1')

INSTALLED_APPS = [
    'daphne',
    'channels',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'apps.users',
    'apps.activities',
    'django.contrib.gis',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    # мова відповідей (помилки валідації) — за Accept-Language, за замовчуванням українська
    'django.middleware.locale.LocaleMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

if not DEBUG and not TESTING:
    # статика адмінки без окремого вебсервера; у розробці її роздає runserver
    MIDDLEWARE.insert(1, 'whitenoise.middleware.WhiteNoiseMiddleware')

AUTH_USER_MODEL = 'users.User'

ASGI_APPLICATION = 'config.asgi.application'
WSGI_APPLICATION = 'config.wsgi.application'

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {
        'BACKEND': (
            'django.contrib.staticfiles.storage.StaticFilesStorage' if DEBUG or TESTING
            else 'whitenoise.storage.CompressedManifestStaticFilesStorage'
        ),
    },
}

FRONTEND_URL = config('FRONTEND_URL', default='https://localhost:5174').rstrip('/')

# Звідки фронт може звертатися до API. FRONTEND_URL додається завжди;
# додаткові адреси — через кому в CORS_ALLOWED_ORIGINS.
CORS_ALLOWED_ORIGINS = sorted({FRONTEND_URL, *_csv('CORS_ALLOWED_ORIGINS')})
# локальна мережа (тест із телефона) — лише в режимі розробки
CORS_ALLOWED_ORIGIN_REGEXES = [
    r'^https://localhost:\d+$',
    r'^https://127\.0\.0\.1:\d+$',
    r'^https://192\.168\.\d{1,3}\.\d{1,3}:\d+$',
] if DEBUG else []
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
MEDIA_URL = '/media/'
MEDIA_ROOT = Path(config('MEDIA_ROOT', default=str(BASE_DIR / 'media')))

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    # Загальний захист від зловживань; окремі, суворіші ліміти — у views.
    # Телефон із відкритою картою робить близько 30 запитів за хвилину.
    'DEFAULT_THROTTLE_CLASSES': (
        'apps.users.throttles.AnonThrottle',
        'apps.users.throttles.UserThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'anon': '120/min',
        'user': '600/min',
        'login': '10/min',
        'register': '10/hour',
        'password_reset': '5/hour',
        'password_reset_confirm': '20/hour',
        'sensitive': '10/min',
        'report': '20/day',
        'friend_request': '60/hour',
        'chat': '60/min',
        'activity_create': '30/hour',
        'invite': '60/hour',
    },
    # Скільки довірених проксі стоїть перед сервером (Caddy — 1). Від цього
    # залежить, яку адресу з X-Forwarded-For вважати справжньою.
    'NUM_PROXIES': config('NUM_PROXIES', default=0 if DEBUG else 1, cast=int),
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_COOKIE': 'refresh_token',
    'AUTH_COOKIE_PATH': '/',
    'AUTH_COOKIE_SECURE': _bool('AUTH_COOKIE_SECURE'),
    'AUTH_COOKIE_SAMESITE': 'Lax',
}

# Redis: шар каналів для WebSocket і кеш (лічильники обмежень запитів).
# CHANNEL_LAYER=memory — локальна розробка без Redis (лише один процес сервера).
REDIS_HOST = config('REDIS_HOST', default='127.0.0.1')
REDIS_PORT = config('REDIS_PORT', default=6379, cast=int)
REDIS_PASSWORD = config('REDIS_PASSWORD', default='')
CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}

if config('CHANNEL_LAYER', default='redis').lower() == 'memory':
    CHANNEL_LAYERS = {'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}
else:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {
                'hosts': [{'host': REDIS_HOST, 'port': REDIS_PORT, 'password': REDIS_PASSWORD or None}],
            },
        },
    }
    if not TESTING:
        CACHES['default'] = {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': f'redis://{REDIS_HOST}:{REDIS_PORT}/1',
            'OPTIONS': {
                'password': REDIS_PASSWORD or None,
                'socket_connect_timeout': 2, 'socket_timeout': 2,
            },
        }

# Push і листи — у фоновому потоці, щоб не затримувати відповідь (див. users/background.py)
BACKGROUND_TASKS_SYNC = TESTING


DATABASES = {
    'default': {
        'ENGINE': 'django.contrib.gis.db.backends.postgis',
        'NAME': config('DB_NAME', default='scalaris_db'),
        'USER': config('DB_USER', default='scalaris_user'),
        'PASSWORD': config('DB_PASSWORD', default='scalaris_pass'),
        'HOST': config('DB_HOST', default='localhost'),
        'PORT': config('DB_PORT', default='5432'),
        'OPTIONS': {'connect_timeout': 5},
    }
}


# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'uk'
LANGUAGES = [('uk', 'Українська'), ('en', 'English')]
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# Пошта: без SMTP-налаштувань листи (скидання пароля) друкуються в консоль —
# сервер стартує й без них.
EMAIL_HOST_USER = config('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = config('EMAIL_HOST_PASSWORD', default='')
EMAIL_BACKEND = (
    'django.core.mail.backends.smtp.EmailBackend' if EMAIL_HOST_USER
    else 'django.core.mail.backends.console.EmailBackend'
)
EMAIL_HOST = config('EMAIL_HOST', default='smtp.gmail.com')
EMAIL_PORT = int(config('EMAIL_PORT', default='587'))
# 587 — STARTTLS (EMAIL_USE_TLS), 465 — SSL одразу (EMAIL_USE_SSL); разом не вмикаються
EMAIL_USE_SSL = _bool('EMAIL_USE_SSL', EMAIL_PORT == 465)
EMAIL_USE_TLS = not EMAIL_USE_SSL and _bool('EMAIL_USE_TLS', True)
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default=EMAIL_HOST_USER or 'no-reply@scalaris.app')

# Web Push (див. apps/users/push.py). Порожні — push вимкнено.
VAPID_PUBLIC_KEY = config('VAPID_PUBLIC_KEY', default='')
VAPID_PRIVATE_KEY = config('VAPID_PRIVATE_KEY', default='')
VAPID_SUBJECT = config('VAPID_SUBJECT', default=f'mailto:{DEFAULT_FROM_EMAIL}')

# Роздавати /media/ (аватари) самим Django. У продакшені краще віддавати їх
# nginx/Caddy, але без проксі вмикайте SERVE_MEDIA=True — інакше аватари 404.
SERVE_MEDIA = _bool('SERVE_MEDIA', DEBUG)

DISCORD_CLIENT_ID = config('DISCORD_CLIENT_ID', default='')
DISCORD_CLIENT_SECRET = config('DISCORD_CLIENT_SECRET', default='')
DISCORD_REDIRECT_URI = config('DISCORD_REDIRECT_URI', default='')

# GDAL / GEOS. На Linux (Docker) Django знаходить їх сам — шлях не задаємо.
# Шлях з .env застосовуємо, лише якщо файл справді існує: так один і той самий
# .env з маківськими шляхами не ламає контейнер.
_GEO_DEFAULTS = {
    'Windows': (r'C:\OSGeo4W\bin\gdal313.dll', r'C:\OSGeo4W\bin\geos_c.dll'),
    'Darwin': ('/opt/homebrew/opt/gdal/lib/libgdal.dylib', '/opt/homebrew/opt/geos/lib/libgeos_c.dylib'),
}
_gdal_default, _geos_default = _GEO_DEFAULTS.get(platform.system(), ('', ''))
for _name, _default in (('GDAL_LIBRARY_PATH', _gdal_default), ('GEOS_LIBRARY_PATH', _geos_default)):
    _path = config(_name, default='') or _default
    if _path and os.path.exists(_path):
        globals()[_name] = _path

# ---------- Безпека в продакшені ----------
# (у тестах вимкнено: test-клієнт ходить по http і отримував би 301)
if not DEBUG and not TESTING:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = _bool('SECURE_SSL_REDIRECT', True)
    # healthcheck контейнера ходить напряму по http
    SECURE_REDIRECT_EXEMPT = [r'^api/health/$']
    SECURE_HSTS_SECONDS = int(config('SECURE_HSTS_SECONDS', default='2592000'))  # 30 днів
    # вмикай, лише якщо ВСІ піддомени працюють по https
    SECURE_HSTS_INCLUDE_SUBDOMAINS = _bool('SECURE_HSTS_INCLUDE_SUBDOMAINS')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SIMPLE_JWT['AUTH_COOKIE_SECURE'] = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = 'same-origin'

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {'line': {'format': '{asctime} {levelname} {name}: {message}', 'style': '{'}},
    'handlers': {'console': {'class': 'logging.StreamHandler', 'formatter': 'line'}},
    'root': {'handlers': ['console'], 'level': config('LOG_LEVEL', default='INFO')},
    # 400/401/404 — звичайна робота API, а не проблеми сервера
    'loggers': {'django.request': {'level': 'ERROR'}},
}