from datetime import timedelta

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.measure import D
from django.db.models import Count, Exists, OuterRef, Q
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.users.privacy import relations_for
from apps.users.serializers import UserPublicSerializer
from ..models import Activity, HiddenActivity, ZonePresence
from ..serializers import ActivityListSerializer, OpenActivitySerializer
from ..serializers.fields import avatar_url
from .geo import parse_geo_params, visible_activities


class NearbyMixin:
    """Що є навколо: відкриті активності, видимі мені активності, ігрові зони."""

    @action(detail=False, methods=['get'], url_path='open/nearby')
    def open_nearby(self, request):
        point, radius_km = parse_geo_params(request)
        rel = relations_for(request)
        qs = (
            Activity.objects.filter(
                is_open=True,
                live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
                point__distance_lte=(point, D(km=radius_km)),
            )
            .exclude(category=Activity.Category.ZONE)
            .exclude(creator_id__in=rel.blocking_ids | rel.blocked_by_ids)
            .select_related('creator')
            .prefetch_related('invitations')
            .annotate(distance=Distance('point', point))
            .order_by('distance')
        )
        return Response(OpenActivitySerializer(qs, many=True, context={'request': request}).data)

    @action(detail=False, methods=['get'], url_path='near-me')
    def near_me(self, request):
        point, radius_km = parse_geo_params(request)
        queryset = (
            visible_activities(request)
            .filter(
                live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
                point__distance_lte=(point, D(km=radius_km)),
            )
            .select_related('creator')
            .prefetch_related(
                'checkpoints', 'invitations__to_user__location', 'invitations__activity',
                'invitations__passed_checkpoints',
            )
            .annotate(distance=Distance('point', point))
            .order_by('distance')
        )
        serializer = ActivityListSerializer(queryset, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='zones/nearby')
    def nearby_zones(self, request):
        point, radius_km = parse_geo_params(request)
        rel = relations_for(request)
        friend_ids = rel.friend_ids | {request.user.pk}
        hidden_ids = set(HiddenActivity.objects.filter(user=request.user).values_list('activity_id', flat=True))

        now = timezone.now()
        mine = ZonePresence.objects.filter(
            zone=OuterRef('pk'), user=request.user, last_seen_at__gte=now - timedelta(hours=24),
        )
        zones = (
            Activity.objects.filter(
                category=Activity.Category.ZONE,
                live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
                point__distance_lte=(point, D(km=radius_km)),
            )
            .exclude(pk__in=hidden_ids)
            .exclude(creator_id__in=rel.blocking_ids | rel.blocked_by_ids)
            .filter(Q(is_friends_only=False) | Q(creator_id__in=friend_ids))
            .select_related('creator')
            .prefetch_related('invitations__to_user')
            .annotate(
                live_count=Count('presences', filter=Q(
                    presences__last_seen_at__gte=now - ZonePresence.LIVE_WINDOW,
                ), distinct=True),
                was_here=Exists(mine),
            )
        )

        data = []
        for zone in zones:
            participants = [
                {
                    'id': inv.to_user.pk,
                    'username': inv.to_user.username,
                    'avatar': avatar_url(inv.to_user),
                    'status': inv.status,
                }
                for inv in zone.invitations.all()
            ]
            data.append({
                'id': zone.pk,
                'title': zone.title,
                'description': zone.description,
                'latitude': zone.point.y,
                'longitude': zone.point.x,
                'radius': zone.geofence_radius_m,
                'is_friends_only': zone.is_friends_only,
                'schedule': zone.schedule,
                'present_count': zone.live_count,
                # чи був я тут за добу — тоді відкритий чат зони
                'me_present': zone.creator_id == request.user.pk or zone.was_here,
                'creator': UserPublicSerializer(zone.creator, context={'request': request}).data,
                'participants': participants,
                'created_at': zone.created_at.isoformat(),
            })

        return Response({'zones': data, 'hidden_ids': list(hidden_ids)})
