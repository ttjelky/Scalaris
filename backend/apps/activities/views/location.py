from datetime import timedelta

from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.users.privacy import relations_for, snap
from apps.users.serializers import UserPublicSerializer
from ..models import Activity, Invitation, Location
from ..serializers import LocationSerializer
from ..services import distance_m
from .geo import parse_geo_params

# Людей, які не оновлювали позицію довше за це, на карті не показуємо:
# точка тижневої давнини — це не «поруч», а слід, де людина буває.
NEARBY_FRESHNESS = timedelta(minutes=30)
# Приблизна точка зміщена від справжньої щонайбільше на ~160 м — настільки
# ширше шукаємо в базі, а точний відбір робимо за тією точкою, яку віддаємо
SNAP_MARGIN_KM = 0.2


class LocationViewSet(viewsets.GenericViewSet):
    """Позиція поточного користувача: створення/оновлення без доступу до чужих записів."""
    serializer_class = LocationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def create(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(self.get_serializer(instance).data, status=status.HTTP_201_CREATED)

    def update(self, request, pk=None):
        """Те саме, що create: позиція в користувача одна, id у шляху ні на що не впливає."""
        response = self.create(request)
        response.status_code = status.HTTP_200_OK
        return response

    @action(detail=False, methods=['get'], url_path='nearby')
    def nearby(self, request):
        """Люди поруч, які зараз ділляться позицією.

        Захист приватності:
          • радіус обрізано до 10 км, позиції старші за 30 хв не віддаються;
          • «невидимі» (вимкнули карту або сховались на час) не потрапляють;
          • заблоковані в будь-який бік не бачать одне одного;
          • незнайомцям, які обрали «приблизну позицію», віддаємо точку на сітці ~200 м,
            а відстань і потрапляння в радіус рахуємо від неї ж: інакше, змінюючи
            свою точку й радіус, справжню позицію можна було б вирахувати.
        """
        point, radius_km = parse_geo_params(request)
        rel = relations_for(request)
        now = timezone.now()

        locations = (
            Location.objects.filter(
                user__is_active=True,
                user__is_visible_on_map=True,
                user__moderation_hidden=False,
                updated_at__gte=now - NEARBY_FRESHNESS,
                point__distance_lte=(point, D(km=radius_km + SNAP_MARGIN_KM)),
            )
            .filter(Q(user__hidden_until__isnull=True) | Q(user__hidden_until__lte=now))
            .exclude(user=request.user)
            .exclude(user_id__in=rel.blocking_ids | rel.blocked_by_ids)
            .select_related('user')
        )

        visible = []
        for loc in locations:
            exact = rel.sees_exact_location(loc.user)
            shown = loc.point if exact else Point(snap(loc.point.x), snap(loc.point.y), srid=4326)
            meters = distance_m(point, shown)
            if meters <= radius_km * 1000:
                visible.append((meters, loc, shown, exact))
        visible.sort(key=lambda row: row[0])
        in_motion = friends_in_motion(rel.friend_ids & {loc.user_id for _, loc, _, _ in visible})

        data = []
        for meters, loc, shown, exact in visible:
            data.append({
                **UserPublicSerializer(loc.user, context={'request': request}).data,
                'latitude': shown.y,
                'longitude': shown.x,
                'is_approximate': not exact,
                'distance_m': round(meters) if exact else int(round(meters / 100) * 100),
                'is_online': loc.is_online(),
                # «друг зараз на кросі» — лише для друзів
                'in_activity': in_motion.get(loc.user_id),
            })
        return Response(data)


def friends_in_motion(friend_ids):
    """{user_id: {'category', 'title', 'id', 'is_open'}} — у якій live-активності зараз друг."""
    if not friend_ids:
        return {}
    live = Activity.objects.filter(live_status=Activity.LiveStatus.ACTIVE).exclude(category=Activity.Category.ZONE)
    result = {}
    for activity in live.filter(creator_id__in=friend_ids):
        result[activity.creator_id] = {'id': activity.pk, 'category': activity.category,
                                       'title': activity.title, 'is_open': activity.is_open}
    for inv in Invitation.objects.filter(
        to_user_id__in=friend_ids, activity__in=live,
        status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
    ).select_related('activity'):
        a = inv.activity
        result.setdefault(inv.to_user_id, {'id': a.pk, 'category': a.category, 'title': a.title, 'is_open': a.is_open})
    return result
