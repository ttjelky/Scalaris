"""Спільне для всіх «поруч»: параметри пошуку й видимість активностей."""
from math import isfinite

from django.contrib.gis.geos import Point
from django.db.models import Q
from rest_framework.exceptions import ValidationError

from apps.users.privacy import relations_for
from ..models import Activity

# Найбільший радіус пошуку, який віддає сервер (км). Більше — це вже не «поруч»,
# а спосіб вивантажити всіх користувачів міста.
MAX_RADIUS_KM = 10.0


def parse_geo_params(request):
    """lat, lng, radius (км, обрізаний до MAX_RADIUS_KM) або ValidationError."""
    try:
        lat = float(request.query_params['lat'])
        lng = float(request.query_params['lng'])
        radius_km = float(request.query_params.get('radius', 5))
    except (KeyError, ValueError):
        raise ValidationError({'detail': 'Потрібні числові параметри lat, lng (radius — опційний, км)'})
    if not all(map(isfinite, (lat, lng, radius_km))):
        raise ValidationError({'detail': 'Потрібні звичайні числа.'})
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise ValidationError({'detail': 'Координати поза межами.'})
    radius_km = min(max(radius_km, 0.1), MAX_RADIUS_KM)
    return Point(lng, lat, srid=4326), radius_km


def visible_activities(request):
    """Активності, які користувач має право бачити: свої, ті, куди його
    запросили, і ігрові зони (публічні або друзів). Без заблокованих авторів."""
    user = request.user
    rel = relations_for(request)
    friends_and_me = rel.friend_ids | {user.pk}
    return (
        Activity.objects.filter(
            Q(creator=user)
            | Q(invitations__to_user=user)
            | Q(is_open=True, live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING])
            | Q(category=Activity.Category.ZONE, is_friends_only=False)
            | Q(category=Activity.Category.ZONE, is_friends_only=True, creator_id__in=friends_and_me)
        )
        .exclude(creator_id__in=rel.blocking_ids | rel.blocked_by_ids)
        .distinct()
    )
