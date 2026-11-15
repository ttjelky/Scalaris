import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.core.management.base import BaseCommand


def _b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()


class Command(BaseCommand):
    help = 'Генерує пару VAPID-ключів для Web Push — вставте їх у backend/.env (фронт отримує публічний ключ з API).'

    def handle(self, *args, **options):
        key = ec.generate_private_key(ec.SECP256R1())
        private = _b64(key.private_numbers().private_value.to_bytes(32, 'big'))
        public = _b64(key.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint,
        ))
        self.stdout.write('backend/.env:')
        self.stdout.write(f'  VAPID_PUBLIC_KEY={public}')
        self.stdout.write(f'  VAPID_PRIVATE_KEY={private}')
        self.stdout.write('  VAPID_SUBJECT=mailto:you@example.com')
