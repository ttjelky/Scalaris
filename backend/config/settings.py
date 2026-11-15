"""
Django settings for config project.
"""

from datetime import timedelta
from pathlib import Path
from decouple import config
import sys
import platform
import os

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY')

# За замовчуванням — продакшн-режим. Для розробки явно DEBUG=True у .env.
DEBUG = config('DEBUG', default='False').lower() == 'true'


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
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    # мова відповідей (помилки валідації) — за Accept-Language, за замовчуванням українська
    'django.middleware.locale.LocaleMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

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

STATIC_ROOT = BASE_DIR / 'staticfiles'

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
MEDIA_ROOT = BASE_DIR / 'media'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'login': '10/min',
        'register': '5/hour',
        'password_reset': '5/hour',
        'report': '20/day',
    },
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
    'AUTH_COOKIE_SECURE': config('AUTH_COOKIE_SECURE', default='False').lower() == 'true',
    'AUTH_COOKIE_SAMESITE': 'Lax',
}

# Шар каналів для WebSocket. Redis — для продакшену й кількох процесів.
# CHANNEL_LAYER=memory — локальна розробка без Redis (лише один процес сервера).
if config('CHANNEL_LAYER', default='redis').lower() == 'memory':
    CHANNEL_LAYERS = {'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}
else:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {
                'hosts': [(config('REDIS_HOST', default='127.0.0.1'), int(config('REDIS_PORT', default='6379')))],
            },
        },
    }


# Database
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

DATABASES = {
    'default': {
        'ENGINE': 'django.contrib.gis.db.backends.postgis',
        'NAME': config('DB_NAME', default='scalaris_db'),
        'USER': config('DB_USER', default='scalaris_user'),
        'PASSWORD': config('DB_PASSWORD', default='scalaris_pass'),
        'HOST': config('DB_HOST', default='localhost'),
        'PORT': config('DB_PORT', default='5432'),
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
EMAIL_USE_TLS = True
DEFAULT_FROM_EMAIL = config('DEFAULT_FROM_EMAIL', default=EMAIL_HOST_USER or 'no-reply@scalaris.app')

# Web Push (див. apps/users/push.py). Порожні — push вимкнено.
VAPID_PUBLIC_KEY = config('VAPID_PUBLIC_KEY', default='')
VAPID_PRIVATE_KEY = config('VAPID_PRIVATE_KEY', default='')
VAPID_SUBJECT = config('VAPID_SUBJECT', default=f'mailto:{DEFAULT_FROM_EMAIL}')

# Роздавати /media/ (аватари) самим Django. У продакшені краще віддавати їх
# nginx/Caddy, але без проксі вмикайте SERVE_MEDIA=True — інакше аватари 404.
SERVE_MEDIA = config('SERVE_MEDIA', default=str(DEBUG)).lower() == 'true'

DISCORD_CLIENT_ID = config('DISCORD_CLIENT_ID', default='')
DISCORD_CLIENT_SECRET = config('DISCORD_CLIENT_SECRET', default='')
DISCORD_REDIRECT_URI = config('DISCORD_REDIRECT_URI', default='')

STATIC_URL = 'static/'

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
TESTING = len(sys.argv) > 1 and sys.argv[1] == 'test'
if not DEBUG and not TESTING:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = config('SECURE_SSL_REDIRECT', default='True').lower() == 'true'
    SECURE_HSTS_SECONDS = int(config('SECURE_HSTS_SECONDS', default='2592000'))  # 30 днів
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SIMPLE_JWT['AUTH_COOKIE_SECURE'] = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_REFERRER_POLICY = 'same-origin'

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'root': {'handlers': ['console'], 'level': config('LOG_LEVEL', default='INFO')},
}