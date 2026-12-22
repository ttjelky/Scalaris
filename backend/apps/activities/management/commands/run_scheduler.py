"""Планувальник без cron і Celery: окремий контейнер із цією командою."""
import logging
import signal
import threading
import time

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.activities.services import tick

logger = logging.getLogger(__name__)

DAY = 24 * 60 * 60


class Command(BaseCommand):
    help = (
        'Працює постійно: щохвилини запускає заплановані активності, нагадування й завершення '
        '(те саме, що expire_activities), а раз на добу чистить прострочені токени.'
    )

    def add_arguments(self, parser):
        parser.add_argument('--interval', type=int, default=60, help='пауза між перевірками, секунди')

    def handle(self, *args, interval, **options):
        stop = threading.Event()
        for name in (signal.SIGTERM, signal.SIGINT):
            signal.signal(name, lambda *_: stop.set())

        logger.info('Планувальник запущено, інтервал %s с', interval)
        next_cleanup = 0
        while not stop.is_set():
            close_old_connections()
            try:
                result = tick()
                if any(result.values()):
                    logger.info('tick: %s', result)
                if time.monotonic() >= next_cleanup:
                    call_command('flushexpiredtokens')
                    next_cleanup = time.monotonic() + DAY
            except Exception:
                # тимчасовий збій бази не має зупиняти планувальник
                logger.exception('Планувальник: помилка, спробуємо наступного разу')
            stop.wait(interval)
        logger.info('Планувальник зупинено')
