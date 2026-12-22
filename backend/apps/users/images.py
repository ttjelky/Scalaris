"""Підготовка аватара: прибрати метадані (EXIF містить GPS), зменшити, перекодувати."""
import uuid
import warnings
from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

AVATAR_SIZE = 512
MAX_PIXELS = 40_000_000
ALLOWED_FORMATS = ('JPEG', 'PNG', 'WEBP')


class BadImage(ValueError):
    """Файл не є зображенням підтримуваного формату або завеликий."""


def prepare_avatar(upload):
    """Повертає новий WEBP-файл із випадковою назвою або кидає BadImage."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', Image.DecompressionBombWarning)
            upload.seek(0)
            image = Image.open(upload, formats=ALLOWED_FORMATS)
            if image.width * image.height > MAX_PIXELS:
                raise BadImage('Фото має завелику роздільну здатність.')
            image = ImageOps.exif_transpose(image)
            image = image.convert('RGBA' if 'A' in image.getbands() or 'transparency' in image.info else 'RGB')
            image.thumbnail((AVATAR_SIZE, AVATAR_SIZE))
            clean = Image.new(image.mode, image.size)
            clean.paste(image)
            buffer = BytesIO()
            clean.save(buffer, format='WEBP', quality=86)
    except BadImage:
        raise
    except Exception as exc:
        raise BadImage('Не вдалося прочитати фото. Підійдуть JPEG, PNG або WebP.') from exc
    return ContentFile(buffer.getvalue(), name=f'{uuid.uuid4().hex}.webp')
