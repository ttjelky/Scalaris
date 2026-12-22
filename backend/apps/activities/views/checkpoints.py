from rest_framework import permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response

from ..models import Activity, Invitation, Location, ParticipantCheckpoint
from ..services import MANUAL_PASS_FRESHNESS_MIN, distance_m, next_checkpoint, pass_checkpoint


class CheckpointsMixin:
    """Чекпоінти кросу й полювання: ручне зарахування і прогрес."""

    @action(
        detail=True,
        methods=['post'],
        url_path='checkpoints/(?P<checkpoint_id>[\\d]+)/pass',
        permission_classes=[permissions.IsAuthenticated],
    )
    def pass_checkpoint(self, request, pk=None, checkpoint_id=None):
        """Ручне зарахування чекпоінту. Основний шлях — автоматично з оновлення
        позиції (services.process_location). Тут ті самі правила: у кросі лише
        наступний за порядком і завжди лише якщо остання відома позиція — в його радіусі."""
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

        if activity.live_status != Activity.LiveStatus.ACTIVE or activity.is_time_over():
            return Response({'detail': 'Активність зараз не триває.'}, status=status.HTTP_400_BAD_REQUEST)

        if activity.category == Activity.Category.CROSS:
            expected = next_checkpoint(invitation)
            if expected is None or expected.pk != checkpoint.pk:
                return Response({'detail': 'Спершу пройди попередні чекпоїнти.'}, status=status.HTTP_400_BAD_REQUEST)

        location = Location.objects.filter(user=request.user).first()
        if location is None or not location.is_online(MANUAL_PASS_FRESHNESS_MIN) \
                or distance_m(location.point, checkpoint.point) > checkpoint.radius_m:
            return Response({'detail': 'Ти ще не дійшов(ла) до чекпоїнту.'}, status=status.HTTP_400_BAD_REQUEST)

        pass_checkpoint(invitation, checkpoint)
        return Response({'checkpoint_id': checkpoint.id, 'order': checkpoint.order, 'passed': True, 'created': True},
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='checkpoints/progress')
    def checkpoints_progress(self, request, pk=None):
        activity = self.get_object()
        total = activity.checkpoints.count()
        invitation = activity.invitations.filter(to_user=request.user).first()
        if invitation is None:
            return Response({'total': total, 'passed': [], 'current': min(1, total)})

        passed_ids = list(invitation.passed_checkpoints.values_list('checkpoint_id', flat=True))
        return Response({'total': total, 'passed': passed_ids, 'current': min(len(passed_ids) + 1, total)})
