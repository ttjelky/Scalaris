from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Count, Q
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.users.privacy import relations_for
from apps.users.serializers import UserPublicSerializer
from ..models import Activity, ActivityMessage, HiddenActivity, Invitation, Location, ParticipantCheckpoint
from ..permissions import IsCreatorOrReadOnly
from ..serializers import (
    ActivityHistorySerializer,
    ActivityListSerializer,
    ActivityMessageSerializer,
    ActivitySerializer,
    InviteMoreSerializer,
)
from ..services import distance_m, expire_activities, next_checkpoint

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
            | Q(category=Activity.Category.ZONE, is_friends_only=False)
            | Q(category=Activity.Category.ZONE, is_friends_only=True, creator_id__in=friends_and_me)
        )
        .exclude(creator_id__in=rel.blocking_ids | rel.blocked_by_ids)
        .distinct()
    )


class HistoryPagination(PageNumberPagination):
    page_size = 15


class ActivityViewSet(viewsets.ModelViewSet):
    """Активності: створення, перегляд, вихід, чекпоінти, чат, історія."""
    serializer_class = ActivitySerializer
    permission_classes = [permissions.IsAuthenticated, IsCreatorOrReadOnly]

    def get_queryset(self):
        return visible_activities(self.request).select_related('creator').prefetch_related(
            'checkpoints', 'invitations__to_user', 'invitations__passed_checkpoints',
        )

    def perform_create(self, serializer):
        serializer.save(creator=self.request.user)

    def _participant_or_403(self, activity):
        if not activity.is_participant(self.request.user):
            raise PermissionDenied('Ви не є учасником цієї активності.')

    # ---------- Моя поточна активність ----------
    @action(detail=False, methods=['get'], url_path='my-active')
    def my_active(self, request):
        """Live-збір, крос чи квест, де я творець або прийняв запрошення.
        Ігрові зони — не «поточна активність»: вони стоять на карті постійно."""
        user = request.user
        mine = Activity.objects.filter(
            Q(creator=user) | Q(
                invitations__to_user=user,
                invitations__status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            ),
            live_status=Activity.LiveStatus.ACTIVE,
        ).exclude(category=Activity.Category.ZONE).distinct()

        # кроси й квести з вичерпаним часом закриваємо тут, не чекаючи cron
        expire_activities(mine)

        activity = mine.filter(live_status=Activity.LiveStatus.ACTIVE).order_by('-started_at').first()
        if activity is None:
            return Response(None)
        return Response(self.get_serializer(activity).data)

    # ---------- Вийти ----------
    @action(detail=True, methods=['post'], url_path='leave', permission_classes=[permissions.IsAuthenticated])
    def leave(self, request, pk=None):
        """Творець — скасовує активність для всіх. Учасник — виходить лише сам."""
        activity = self.get_object()
        if activity.category == Activity.Category.ZONE:
            return Response({'detail': 'Із зони не виходять — її можна приховати або видалити.'},
                            status=status.HTTP_400_BAD_REQUEST)

        if activity.creator_id == request.user.pk:
            activity.cancel()
        else:
            invitation = activity.invitations.filter(
                to_user=request.user,
                status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            ).first()
            if invitation is None:
                return Response({'detail': 'Ви не берете участі в цій активності.'},
                                status=status.HTTP_400_BAD_REQUEST)
            invitation.leave()
        activity.refresh_from_db()
        return Response(self.get_serializer(activity).data)

    def destroy(self, request, *args, **kwargs):
        activity = self.get_object()
        activity_id = activity.pk
        was_zone = activity.category == Activity.Category.ZONE
        if activity.live_status == Activity.LiveStatus.ACTIVE and not was_zone:
            activity.cancel()  # учасники дізнаються з сокета ще до видалення
        activity.delete()

        if was_zone:
            try:
                from api.consumers import notify_zone_deleted
                notify_zone_deleted(activity_id)
            except Exception:
                pass

        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='hide', permission_classes=[permissions.IsAuthenticated])
    def hide(self, request, pk=None):
        """Приховати ігрову зону для поточного користувача назавжди."""
        activity = self.get_object()
        if activity.category != Activity.Category.ZONE:
            return Response({'detail': 'Можна приховати лише ігрові зони.'}, status=status.HTTP_400_BAD_REQUEST)
        HiddenActivity.objects.get_or_create(user=request.user, activity=activity)
        return Response({'detail': 'Зону приховано.'}, status=status.HTTP_200_OK)

    # ---------- Запросити ще ----------
    @action(detail=True, methods=['post'], url_path='invite', permission_classes=[permissions.IsAuthenticated])
    def invite(self, request, pk=None):
        activity = self.get_object()
        if activity.creator_id != request.user.pk:
            raise PermissionDenied('Запрошувати може лише автор.')
        if activity.live_status != Activity.LiveStatus.ACTIVE or activity.category == Activity.Category.ZONE:
            return Response({'detail': 'Запрошувати можна лише в активний збір, крос чи квест.'},
                            status=status.HTTP_400_BAD_REQUEST)
        serializer = InviteMoreSerializer(data=request.data, context={'request': request, 'activity': activity})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        activity.refresh_from_db()
        return Response(self.get_serializer(activity).data)

    # ---------- Чекпоінти кросу ----------
    @action(
        detail=True,
        methods=['post'],
        url_path='checkpoints/(?P<checkpoint_id>[\\d]+)/pass',
        permission_classes=[permissions.IsAuthenticated],
    )
    def pass_checkpoint(self, request, pk=None, checkpoint_id=None):
        """Ручне зарахування чекпоінту. Основний шлях — автоматично з оновлення
        позиції (services.process_location). Тут ті самі правила: лише наступний
        за порядком і лише якщо остання відома позиція — в його радіусі."""
        activity = self.get_object()
        checkpoint = activity.checkpoints.filter(pk=checkpoint_id).first()
        if checkpoint is None:
            return Response({'detail': 'Чекпоїнт не знайдено.'}, status=status.HTTP_404_NOT_FOUND)

        invitation = activity.invitations.filter(
            to_user=request.user,
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
        ).first()
        if invitation is None:
            return Response({'detail': 'Ви не є учасником цієї активності.'}, status=status.HTTP_403_FORBIDDEN)

        if ParticipantCheckpoint.objects.filter(invitation=invitation, checkpoint=checkpoint).exists():
            return Response({'checkpoint_id': checkpoint.id, 'order': checkpoint.order, 'passed': True, 'created': False})

        expected = next_checkpoint(invitation)
        if expected is None or expected.pk != checkpoint.pk:
            return Response({'detail': 'Спершу пройди попередні чекпоїнти.'}, status=status.HTTP_400_BAD_REQUEST)

        location = Location.objects.filter(user=request.user).first()
        if location is None or distance_m(location.point, checkpoint.point) > checkpoint.radius_m:
            return Response({'detail': 'Ти ще не дійшов(ла) до чекпоїнту.'}, status=status.HTTP_400_BAD_REQUEST)

        ParticipantCheckpoint.objects.create(invitation=invitation, checkpoint=checkpoint)
        invitation._notify_participants()
        return Response({'checkpoint_id': checkpoint.id, 'order': checkpoint.order, 'passed': True, 'created': True},
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='checkpoints/progress')
    def checkpoints_progress(self, request, pk=None):
        activity = self.get_object()
        total = activity.checkpoints.count()
        invitation = activity.invitations.filter(to_user=request.user).first()
        if invitation is None:
            return Response({'total': total, 'passed': [], 'current': 1})

        passed_ids = list(invitation.passed_checkpoints.values_list('checkpoint_id', flat=True))
        return Response({'total': total, 'passed': passed_ids, 'current': min(len(passed_ids) + 1, total)})

    # ---------- Чат учасників ----------
    @action(detail=True, methods=['get', 'post'], url_path='messages', permission_classes=[permissions.IsAuthenticated])
    def messages(self, request, pk=None):
        activity = self.get_object()
        self._participant_or_403(activity)

        if request.method == 'GET':
            qs = activity.messages.select_related('author')
            before = request.query_params.get('before')
            if before and before.isdigit():
                qs = qs.filter(pk__lt=int(before))
            items = list(qs.order_by('-pk')[:50])[::-1]
            return Response(ActivityMessageSerializer(items, many=True, context={'request': request}).data)

        if activity.live_status != Activity.LiveStatus.ACTIVE:
            return Response({'detail': 'Активність уже завершилась — чат лише для читання.'},
                            status=status.HTTP_400_BAD_REQUEST)
        serializer = ActivityMessageSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        message = serializer.save(activity=activity, author=request.user)
        payload = ActivityMessageSerializer(message, context={'request': request}).data
        try:
            from api.consumers import notify_chat_message
            notify_chat_message(activity.pk, payload)
        except Exception:
            pass
        return Response(payload, status=status.HTTP_201_CREATED)

    # ---------- Історія ----------
    @action(detail=False, methods=['get'], url_path='history')
    def history(self, request):
        """Мої завершені й скасовані активності — нові зверху, по 15."""
        user = request.user
        qs = (
            Activity.objects.filter(Q(creator=user) | Q(invitations__to_user=user))
            .filter(live_status__in=[Activity.LiveStatus.COMPLETED, Activity.LiveStatus.CANCELLED])
            .exclude(category=Activity.Category.ZONE)
            .select_related('creator')
            .annotate(participants_count=Count('invitations', distinct=True))
            .distinct()
            .order_by('-started_at')
        )
        paginator = HistoryPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        data = ActivityHistorySerializer(page, many=True, context={'request': request}).data
        return paginator.get_paginated_response(data)

    # ---------- Поруч ----------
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

        zones = (
            Activity.objects.filter(
                category=Activity.Category.ZONE,
                live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
                point__distance_lte=(point, D(km=radius_km)),
            )
            .exclude(pk__in=hidden_ids)
            .exclude(creator_id__in=rel.blocking_ids | rel.blocked_by_ids)
            .select_related('creator')
            .prefetch_related('invitations__to_user')
        )

        data = []
        for zone in zones:
            if zone.is_friends_only and zone.creator_id not in friend_ids:
                continue
            participants = [
                {
                    'id': inv.to_user.pk,
                    'username': inv.to_user.username,
                    'avatar': inv.to_user.avatar.url if inv.to_user.avatar else None,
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
                'creator': UserPublicSerializer(zone.creator, context={'request': request}).data,
                'participants': participants,
                'created_at': zone.created_at.isoformat(),
            })

        return Response({'zones': data, 'hidden_ids': list(hidden_ids)})
