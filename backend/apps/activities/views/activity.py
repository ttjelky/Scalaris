import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.users.privacy import relations_for
from apps.users.serializers import UserPublicSerializer
from ..models import Activity, ActivityMessage, HiddenActivity, Invitation, Kudos, Location, ParticipantCheckpoint, SafetyShare
from ..permissions import IsCreatorOrReadOnly
from ..serializers import (
    ActivityHistorySerializer,
    ActivityListSerializer,
    ActivityMessageSerializer,
    ActivitySerializer,
    InviteMoreSerializer,
    OpenActivitySerializer,
    system_message,
    taken_spots,
)
from ..results import build_results
from ..services import distance_m, expire_activities, next_checkpoint, start_scheduled, zone_live_count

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
            | Q(is_open=True, live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING])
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
        live = [Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING]
        mine = Activity.objects.filter(
            Q(creator=user) | Q(
                invitations__to_user=user,
                invitations__status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            ),
            live_status__in=live,
        ).exclude(category=Activity.Category.ZONE).distinct()

        # заплановані, час яких настав, — стартуємо; прострочені — закриваємо (не чекаючи cron)
        start_scheduled(mine)
        expire_activities(mine)

        # спершу та, що вже йде; інакше — найближча запланована
        activity = (
            mine.filter(live_status=Activity.LiveStatus.ACTIVE).order_by('-started_at').first()
            or mine.filter(live_status=Activity.LiveStatus.PENDING, scheduled_at__isnull=False)
            .order_by('scheduled_at').first()
        )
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
        if activity.live_status not in (Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING) \
                or activity.category == Activity.Category.ZONE:
            return Response({'detail': 'Запрошувати можна лише в живий або запланований збір, крос чи квест.'},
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

        if activity.live_status not in (Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING):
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

    # ---------- Відкриті активності поруч ----------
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

    def _join(self, request, activity, via_code=False):
        """Спільна логіка приєднання: блокування, місця, схвалення."""
        user = request.user
        if activity.creator_id == user.pk:
            return Response({'detail': 'Це твоя активність.'}, status=status.HTTP_400_BAD_REQUEST)
        if activity.live_status not in (Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING):
            return Response({'detail': 'Активність уже завершилась.'}, status=status.HTTP_400_BAD_REQUEST)
        if relations_for(request).any_block(activity.creator_id):
            return Response({'detail': 'Приєднатися неможливо.'}, status=status.HTTP_403_FORBIDDEN)

        invitation = activity.invitations.filter(to_user=user).first()
        if invitation and invitation.status in (Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED):
            return Response(self.get_serializer(activity).data)
        if invitation and invitation.status == Invitation.Status.REQUESTED and not via_code:
            return Response({'detail': 'Заявку вже надіслано — чекаємо автора.'}, status=status.HTTP_200_OK)

        if taken_spots(activity) >= activity.max_participants and not (
            invitation and invitation.status == Invitation.Status.PENDING
        ):
            return Response({'detail': 'Усі місця вже зайняті.'}, status=status.HTTP_400_BAD_REQUEST)

        needs_approval = activity.requires_approval and not via_code
        new_status = Invitation.Status.REQUESTED if needs_approval else Invitation.Status.ACCEPTED
        if invitation is None:
            invitation = Invitation.objects.create(
                from_user=activity.creator, to_user=user, activity=activity, status=new_status,
                responded_at=timezone.now(),
            )
        else:
            invitation.status = new_status
            invitation.responded_at = timezone.now()
            invitation.save(update_fields=['status', 'responded_at'])

        from apps.users.notify import notify
        if needs_approval:
            notify(activity.creator, 'Хоче приєднатися', f'{user.username} → «{activity.title}»', url='/home')
            return Response({'detail': 'Заявку надіслано — автор вирішить.', 'status': 'requested'},
                            status=status.HTTP_202_ACCEPTED)

        system_message(activity, user, f'{user.username} приєднується')
        invitation._notify_participants()
        notify(activity.creator, 'Новий учасник', f'{user.username} іде на «{activity.title}»', url='/home')
        activity.refresh_from_db()
        return Response(self.get_serializer(activity).data)

    @action(detail=True, methods=['post'], url_path='join', permission_classes=[permissions.IsAuthenticated])
    def join(self, request, pk=None):
        activity = self.get_object()
        if not activity.is_open:
            return Response({'detail': 'До цієї активності приєднуються лише за запрошенням.'},
                            status=status.HTTP_403_FORBIDDEN)
        return self._join(request, activity)

    @action(detail=False, methods=['post'], url_path='join-by-code', permission_classes=[permissions.IsAuthenticated])
    def join_by_code(self, request):
        code = (request.data.get('code') or '').strip()
        activity = Activity.objects.filter(share_code=code).first() if code else None
        if activity is None:
            return Response({'detail': 'Посилання недійсне.'}, status=status.HTTP_404_NOT_FOUND)
        return self._join(request, activity, via_code=True)

    @action(
        detail=True, methods=['post'], url_path=r'requests/(?P<user_id>\d+)/(?P<decision>approve|decline)',
        permission_classes=[permissions.IsAuthenticated],
    )
    def decide_request(self, request, pk=None, user_id=None, decision=None):
        activity = self.get_object()
        if activity.creator_id != request.user.pk:
            raise PermissionDenied('Вирішує лише автор.')
        invitation = get_object_or_404(
            Invitation, activity=activity, to_user_id=user_id, status=Invitation.Status.REQUESTED,
        )
        from apps.users.notify import notify
        if decision == 'approve':
            if taken_spots(activity) > activity.max_participants:
                return Response({'detail': 'Усі місця вже зайняті.'}, status=status.HTTP_400_BAD_REQUEST)
            invitation.status = Invitation.Status.ACCEPTED
            invitation.save(update_fields=['status'])
            system_message(activity, invitation.to_user, f'{invitation.to_user.username} приєднується')
            notify(invitation.to_user, 'Заявку схвалено', f'Ти йдеш на «{activity.title}»', url='/home')
        else:
            invitation.status = Invitation.Status.DECLINED
            invitation.save(update_fields=['status'])
            notify(invitation.to_user, 'Заявку відхилено', f'«{activity.title}» — цього разу без тебе')
        invitation._notify_participants()
        activity.refresh_from_db()
        return Response(self.get_serializer(activity).data)

    # ---------- «Запізнююсь» ----------
    @action(detail=True, methods=['post'], url_path='late', permission_classes=[permissions.IsAuthenticated])
    def late(self, request, pk=None):
        activity = self.get_object()
        invitation = activity.invitations.filter(
            to_user=request.user, status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
        ).first()
        if invitation is None:
            return Response({'detail': 'Ви не берете участі в цій активності.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            minutes = int(request.data.get('minutes', 0))
        except (TypeError, ValueError):
            minutes = -1
        if not 0 <= minutes <= 180:
            return Response({'minutes': ['Від 0 до 180 хвилин.']}, status=status.HTTP_400_BAD_REQUEST)
        invitation.late_minutes = minutes or None
        invitation.late_reported_at = timezone.now() if minutes else None
        invitation.save(update_fields=['late_minutes', 'late_reported_at'])
        if minutes:
            system_message(activity, request.user, f'{request.user.username} запізнюється на {minutes} хв')
        invitation._notify_participants()
        return Response({'late_minutes': invitation.late_minutes})

    # ---------- Результати й kudos ----------
    @action(detail=True, methods=['get'], url_path='results', permission_classes=[permissions.IsAuthenticated])
    def results(self, request, pk=None):
        activity = self.get_object()
        if activity.creator_id != request.user.pk and not activity.invitations.filter(to_user=request.user).exists():
            raise PermissionDenied('Результати бачать лише учасники.')
        data = build_results(activity, request.user)
        rel = relations_for(request)
        for row in data['participants']:
            row['friendship_status'] = 'me' if row['id'] == request.user.pk else rel.friendship_status(row['id'])
        return Response(data)

    @action(detail=True, methods=['post'], url_path='kudos', permission_classes=[permissions.IsAuthenticated])
    def kudos(self, request, pk=None):
        activity = self.get_object()
        try:
            to_id = int(request.data.get('to_user'))
        except (TypeError, ValueError):
            return Response({'to_user': ['Кому?']}, status=status.HTTP_400_BAD_REQUEST)
        member_ids = set(activity.invitations.filter(
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT],
        ).values_list('to_user_id', flat=True)) | {activity.creator_id}
        if request.user.pk not in member_ids or to_id not in member_ids or to_id == request.user.pk:
            return Response({'detail': 'Дякувати можна іншим учасникам цієї активності.'},
                            status=status.HTTP_400_BAD_REQUEST)
        _, created = Kudos.objects.get_or_create(activity=activity, from_user=request.user, to_user_id=to_id)
        if created:
            from apps.users.models import User
            from apps.users.notify import notify
            notify(User.objects.get(pk=to_id), 'Тобі подякували 👏',
                   f'{request.user.username} — за «{activity.title}»', url='/history')
        return Response({'kudos': True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    # ---------- Безпека: живе посилання для довіреної людини ----------
    @action(detail=True, methods=['post', 'delete'], url_path='safety-link',
            permission_classes=[permissions.IsAuthenticated])
    def safety_link(self, request, pk=None):
        activity = self.get_object()
        self._participant_or_403(activity)
        if request.method == 'DELETE':
            SafetyShare.objects.filter(user=request.user, activity=activity).update(revoked=True)
            return Response(status=status.HTTP_204_NO_CONTENT)

        ends_at = activity.ends_at
        expires = (ends_at + timedelta(hours=1)) if ends_at else timezone.now() + timedelta(hours=6)
        share = SafetyShare.objects.filter(
            user=request.user, activity=activity, revoked=False, expires_at__gt=timezone.now(),
        ).first() or SafetyShare.objects.create(
            user=request.user, activity=activity, token=secrets.token_urlsafe(24), expires_at=expires,
        )
        return Response({
            'url': f'{settings.FRONTEND_URL}/safe/{share.token}',
            'token': share.token,
            'expires_at': share.expires_at.isoformat(),
        }, status=status.HTTP_201_CREATED)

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
                'schedule': zone.schedule,
                'present_count': zone_live_count(zone),
                # чи був я тут за добу — тоді відкритий чат зони
                'me_present': zone.creator_id == request.user.pk or zone.presences.filter(
                    user=request.user, last_seen_at__gte=timezone.now() - timedelta(hours=24),
                ).exists(),
                'creator': UserPublicSerializer(zone.creator, context={'request': request}).data,
                'participants': participants,
                'created_at': zone.created_at.isoformat(),
            })

        return Response({'zones': data, 'hidden_ids': list(hidden_ids)})
