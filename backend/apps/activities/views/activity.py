from django.db.models import Q
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from api.consumers import notify_zone_deleted
from apps.users.throttles import ActivityCreateThrottle, UserThrottle
from ..models import Activity, HiddenActivity, Invitation
from ..permissions import IsCreatorOrReadOnly
from ..serializers import ActivitySerializer
from ..services import cancel_activity, expire_activities, start_scheduled
from .chat import ChatMixin
from .checkpoints import CheckpointsMixin
from .geo import visible_activities
from .joining import JoiningMixin
from .nearby import NearbyMixin
from .social import SocialMixin

# Усе, що читає ActivitySerializer, — щоб не робити запит на кожного учасника
DETAIL_PREFETCH = (
    'checkpoints', 'invitations__to_user__location', 'invitations__activity', 'invitations__passed_checkpoints',
)


class ActivityViewSet(
    JoiningMixin, CheckpointsMixin, ChatMixin, SocialMixin, NearbyMixin, viewsets.ModelViewSet,
):
    """Активності: створення, перегляд, редагування, вихід, видалення.
    Решта дій — у тематичних міксинах поруч (joining, checkpoints, chat, social, nearby)."""
    serializer_class = ActivitySerializer
    permission_classes = [permissions.IsAuthenticated, IsCreatorOrReadOnly]

    def get_queryset(self):
        return visible_activities(self.request).select_related('creator').prefetch_related(
            *DETAIL_PREFETCH,
        )

    def get_throttles(self):
        if self.action == 'create':
            return [UserThrottle(), ActivityCreateThrottle()]
        return super().get_throttles()

    def _fresh(self, activity):
        """Серіалізувати щойно змінену активність зі свіжими учасниками."""
        fresh = Activity.objects.select_related('creator').prefetch_related(*DETAIL_PREFETCH).get(pk=activity.pk)
        return self.get_serializer(fresh).data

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
        return Response(self._fresh(activity))

    # ---------- Вийти ----------
    @action(detail=True, methods=['post'], url_path='leave', permission_classes=[permissions.IsAuthenticated])
    def leave(self, request, pk=None):
        """Творець — скасовує активність для всіх. Учасник — виходить лише сам."""
        activity = self.get_object()
        if activity.category == Activity.Category.ZONE:
            return Response({'detail': 'Із зони не виходять — її можна приховати або видалити.'},
                            status=status.HTTP_400_BAD_REQUEST)

        if activity.creator_id == request.user.pk:
            cancel_activity(activity)
        else:
            invitation = activity.invitations.filter(
                to_user=request.user,
                status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            ).first()
            if invitation is None:
                return Response({'detail': 'Ви не берете участі в цій активності.'},
                                status=status.HTTP_400_BAD_REQUEST)
            invitation.leave()
        return Response(self._fresh(activity))

    def destroy(self, request, *args, **kwargs):
        activity = self.get_object()
        activity_id = activity.pk
        was_zone = activity.category == Activity.Category.ZONE
        if activity.is_live and not was_zone:
            cancel_activity(activity)  # учасники дізнаються з сокета ще до видалення
        activity.delete()

        if was_zone:
            notify_zone_deleted(activity_id)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='hide', permission_classes=[permissions.IsAuthenticated])
    def hide(self, request, pk=None):
        """Приховати ігрову зону для поточного користувача назавжди."""
        activity = self.get_object()
        if activity.category != Activity.Category.ZONE:
            return Response({'detail': 'Можна приховати лише ігрові зони.'}, status=status.HTTP_400_BAD_REQUEST)
        HiddenActivity.objects.get_or_create(user=request.user, activity=activity)
        return Response({'detail': 'Зону приховано.'}, status=status.HTTP_200_OK)
