"""
ASGI-вхід: HTTP — Django, WebSocket — Channels.

Порядок важливий: спершу DJANGO_SETTINGS_MODULE і get_asgi_application(),
і лише потім імпорт маршрутів сокетів — інакше consumers імпортують моделі
до того, як Django завантажив застосунки (AppRegistryNotReady).
"""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import OriginValidator  # noqa: E402
from django.conf import settings  # noqa: E402

import api.routing  # noqa: E402

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    # Origin сокета — наш хост або адреса фронту (він може жити на іншому домені).
    # Авторизація — першим повідомленням (див. consumers.py).
    'websocket': OriginValidator(
        URLRouter(api.routing.websocket_urlpatterns),
        [*settings.ALLOWED_HOSTS, *settings.CORS_ALLOWED_ORIGINS],
    ),
})
