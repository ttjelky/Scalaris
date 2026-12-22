from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.users.notify import notify, refresh_count
from apps.users.privacy import relations_for
from apps.users.throttles import InviteThrottle, UserThrottle
from ..models import Activity, Invitation
from ..serializers import InviteMoreSerializer, system_message, taken_spots


class JoiningMixin:
    """Як потрапити в активність: запрошення, приєднання, посилання, заявки."""

    @action(detail=True, methods=['post'], url_path='invite',
            permission_classes=[permissions.IsAuthenticated], throttle_classes=[UserThrottle, InviteThrottle])
    def invite(self, request, pk=None):
        activity = self.get_object()
        if activity.creator_id != request.user.pk:
            raise PermissionDenied('Запрошувати може лише автор.')
        if not activity.is_live or activity.category == Activity.Category.ZONE:
            return Response({'detail': 'Запрошувати можна лише в живий або запланований збір, крос чи квест.'},
                            status=status.HTTP_400_BAD_REQUEST)
        serializer = InviteMoreSerializer(data=request.data, context={'request': request, 'activity': activity})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(self._fresh(activity))

    @transaction.atomic
    def _join(self, request, activity, via_code=False):
        """Спільна логіка приєднання: блокування, місця, схвалення."""
        user = request.user
        # рядок активності блокуємо: двоє не займуть одночасно останнє місце
        activity = Activity.objects.select_for_update().get(pk=activity.pk)
        if activity.category == Activity.Category.ZONE:
            return Response({'detail': 'До зони не приєднуються — просто приходь.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if activity.creator_id == user.pk:
            return Response({'detail': 'Це твоя активність.'}, status=status.HTTP_400_BAD_REQUEST)
        if not activity.is_live or activity.is_time_over():
            return Response({'detail': 'Активність уже завершилась.'}, status=status.HTTP_400_BAD_REQUEST)
        if relations_for(request).any_block(activity.creator_id):
            return Response({'detail': 'Приєднатися неможливо.'}, status=status.HTTP_403_FORBIDDEN)

        invitation = activity.invitations.filter(to_user=user).first()
        if invitation and invitation.status in (Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED):
            return Response(self._fresh(activity))
        if invitation and invitation.status == Invitation.Status.REQUESTED and not via_code:
            return Response({'detail': 'Заявку вже надіслано — чекаємо автора.', 'status': 'requested'},
                            status=status.HTTP_202_ACCEPTED)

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

        # запрошення могло висіти у сповіщеннях — тепер на нього відповіли
        transaction.on_commit(lambda: refresh_count(user))
        transaction.on_commit(invitation._notify_participants)
        if needs_approval:
            notify(activity.creator, 'Хоче приєднатися', f'{user.username} → «{activity.title}»', url='/home')
            return Response({'detail': 'Заявку надіслано — автор вирішить.', 'status': 'requested'},
                            status=status.HTTP_202_ACCEPTED)

        system_message(activity, user, f'{user.username} приєднується')
        notify(activity.creator, 'Новий учасник', f'{user.username} іде на «{activity.title}»', url='/home')
        return Response(self._fresh(activity))

    @action(detail=True, methods=['post'], url_path='join',
            permission_classes=[permissions.IsAuthenticated], throttle_classes=[UserThrottle, InviteThrottle])
    def join(self, request, pk=None):
        activity = self.get_object()
        if not activity.is_open:
            return Response({'detail': 'До цієї активності приєднуються лише за запрошенням.'},
                            status=status.HTTP_403_FORBIDDEN)
        return self._join(request, activity)

    @action(detail=False, methods=['post'], url_path='join-by-code',
            permission_classes=[permissions.IsAuthenticated], throttle_classes=[UserThrottle, InviteThrottle])
    def join_by_code(self, request):
        code = str(request.data.get('code') or '').strip()
        activity = Activity.objects.filter(share_code=code).first() if code else None
        if activity is None:
            return Response({'detail': 'Посилання недійсне.'}, status=status.HTTP_404_NOT_FOUND)
        return self._join(request, activity, via_code=True)

    @action(
        detail=True, methods=['post'], url_path=r'requests/(?P<user_id>\d+)/(?P<decision>approve|decline)',
        permission_classes=[permissions.IsAuthenticated],
    )
    @transaction.atomic
    def decide_request(self, request, pk=None, user_id=None, decision=None):
        activity = Activity.objects.select_for_update().get(pk=self.get_object().pk)
        if activity.creator_id != request.user.pk:
            raise PermissionDenied('Вирішує лише автор.')
        invitation = get_object_or_404(
            Invitation, activity=activity, to_user_id=user_id, status=Invitation.Status.REQUESTED,
        )
        if not activity.is_live:
            return Response({'detail': 'Активність уже завершилась.'}, status=status.HTTP_400_BAD_REQUEST)
        if decision == 'approve':
            if taken_spots(activity) >= activity.max_participants:
                return Response({'detail': 'Усі місця вже зайняті.'}, status=status.HTTP_400_BAD_REQUEST)
            invitation.status = Invitation.Status.ACCEPTED
            invitation.responded_at = timezone.now()
            invitation.save(update_fields=['status', 'responded_at'])
            system_message(activity, invitation.to_user, f'{invitation.to_user.username} приєднується')
            notify(invitation.to_user, 'Заявку схвалено', f'Ти йдеш на «{activity.title}»', url='/home')
        else:
            invitation.status = Invitation.Status.DECLINED
            invitation.responded_at = timezone.now()
            invitation.save(update_fields=['status', 'responded_at'])
            notify(invitation.to_user, 'Заявку відхилено', f'«{activity.title}» — цього разу без тебе')
        transaction.on_commit(invitation._notify_participants)
        return Response(self._fresh(activity))
