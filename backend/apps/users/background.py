"""
Дрібні фонові задачі без Celery: push і листи не мають затримувати відповідь API.

Задачі виконуються в кількох потоках цього ж процесу. Якщо процес упаде посеред
відправки, лист або push загубиться — для сповіщень це прийнятно.
У тестах (BACKGROUND_TASKS_SYNC=True) усе виконується одразу.
"""
import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import close_old_connections, connection

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix='scalaris-bg')


def _run(fn, args, kwargs):
    close_old_connections()
    try:
        fn(*args, **kwargs)
    except Exception:
        logger.exception('Фонова задача %s не вдалася', getattr(fn, '__name__', fn))
    finally:
        # у потоку своє з'єднання з базою — не тримаємо його відкритим
        connection.close()


def run_in_background(fn, *args, **kwargs):
    if settings.BACKGROUND_TASKS_SYNC:
        try:
            fn(*args, **kwargs)
        except Exception:
            logger.exception('Задача %s не вдалася', getattr(fn, '__name__', fn))
        return
    _executor.submit(_run, fn, args, kwargs)
