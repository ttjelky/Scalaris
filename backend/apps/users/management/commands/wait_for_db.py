import time

from django.core.management.base import BaseCommand, CommandError
from django.db import OperationalError, connection


class Command(BaseCommand):
    help = "Чекає, доки база даних почне приймати з'єднання."

    def add_arguments(self, parser):
        parser.add_argument('--timeout', type=int, default=60, help='скільки секунд чекати')

    def handle(self, *args, timeout, **options):
        deadline = time.monotonic() + timeout
        while True:
            try:
                connection.ensure_connection()
                connection.close()
                return
            except OperationalError as exc:
                if time.monotonic() >= deadline:
                    raise CommandError(f'База недоступна: {exc}') from exc
                self.stdout.write('Чекаємо на базу даних…')
                time.sleep(1)
