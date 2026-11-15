"""
Web Push: сповіщення на телефон/комп'ютер, навіть коли вкладка закрита.

Працює, лише якщо в .env задано VAPID-ключі (див. .env.example):
  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT=mailto:you@example.com
Без них send_push() тихо нічого не робить — застосунок працює як раніше.
Ключі генеруються командою: python manage.py generate_vapid_keys
"""
import json
import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def push_enabled():
    return bool(getattr(settings, 'VAPID_PRIVATE_KEY', '') and getattr(settings, 'VAPID_PUBLIC_KEY', ''))


def send_push(user, title, body, url='/home', tag=None):
    """Надіслати push на всі пристрої користувача. Мертві підписки (410/404) видаляються."""
    if not push_enabled():
        return 0
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:  # pragma: no cover
        logger.warning('pywebpush не встановлено — push вимкнено')
        return 0

    payload = json.dumps({'title': title, 'body': body, 'url': url, 'tag': tag or url})
    sent = 0
    for sub in list(user.push_subscriptions.all()):
        try:
            webpush(
                subscription_info={'endpoint': sub.endpoint, 'keys': {'p256dh': sub.p256dh, 'auth': sub.auth}},
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={'sub': settings.VAPID_SUBJECT},
                timeout=5,
            )
            sent += 1
        except WebPushException as exc:
            status = getattr(getattr(exc, 'response', None), 'status_code', None)
            if status in (404, 410):
                sub.delete()
            else:
                logger.warning('push failed: %s', exc)
        except Exception as exc:  # мережа тощо — push не має ламати основний запит
            logger.warning('push failed: %s', exc)
    return sent
