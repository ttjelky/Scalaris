from django.core.management.base import BaseCommand

from apps.activities.services import tick


class Command(BaseCommand):
    help = 'Запускає заплановані активності, шле нагадування, гасить старі запрошення й завершує кроси/квести за часом. Для cron, раз на 1–5 хв.'

    def handle(self, *args, **options):
        result = tick()
        self.stdout.write(self.style.SUCCESS(', '.join(f'{k}: {v}' for k, v in result.items())))
