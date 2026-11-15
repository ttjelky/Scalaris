from django.core.management.base import BaseCommand

from apps.activities.services import expire_activities


class Command(BaseCommand):
    help = 'Завершує кроси й квести, у яких скінчився час, і скасовує збори, які ніхто не прийняв за 2 години.'

    def handle(self, *args, **options):
        changed = expire_activities()
        self.stdout.write(self.style.SUCCESS(f'Оновлено активностей: {changed}'))
