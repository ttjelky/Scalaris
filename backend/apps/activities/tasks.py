"""Сумісність зі старим імпортом: раніше тут була Celery-задача, але Celery в
проєкті ніколи не був підключений. Тепер це звичайна функція — її викликає
команда `python manage.py expire_activities` (cron) і лінива перевірка в API."""
from .services import expire_activities


def cancel_stale_pending_activities() -> int:
    return expire_activities()
