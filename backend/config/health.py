"""GET /api/health/ — чи живий сервер і чи доступні база й кеш (для Docker і моніторингу)."""
import logging

from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from django.views.decorators.http import require_GET

logger = logging.getLogger(__name__)


def _check_database():
    with connection.cursor() as cursor:
        cursor.execute('SELECT 1')
        cursor.fetchone()


def _check_cache():
    cache.set('health', '1', 10)
    if cache.get('health') != '1':
        raise RuntimeError('кеш не зберіг значення')


@require_GET
def health(request):
    result = {}
    for name, check in (('database', _check_database), ('cache', _check_cache)):
        try:
            check()
            result[name] = 'ok'
        except Exception:
            logger.exception('Перевірка «%s» не пройшла', name)
            result[name] = 'error'
    healthy = all(value == 'ok' for value in result.values())
    return JsonResponse({'status': 'ok' if healthy else 'error', **result}, status=200 if healthy else 503)
