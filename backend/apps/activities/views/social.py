import secrets
from datetime import timedelta

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.users.models import User
from apps.users.notify import notify
from apps.users.privacy import relations_for
from ..models import Invitation, Kudos, SafetyShare
from ..results import DONE, build_results
from ..serializers import ActivityHistorySerializer, system_message
from ..stats import history_of


class HistoryPagination(PageNumberPagination):
    page_size = 15


class SocialMixin:
    """Під час і після активності: «запізнююсь», результати, подяки, безпека, історія."""

    @action(detail=True, methods=['post'], url_path='late', permission_classes=[permissions.IsAuthenticated])
    def late(self, request, pk=None):
        activity = self.get_object()
        invitation = activity.invitations.filter(
            to_user=request.user, status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
        ).first()
        if invitation is None or not activity.is_live:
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

        if not activity.is_live:
            return Response({'detail': 'Активність уже завершилась.'}, status=status.HTTP_400_BAD_REQUEST)
        ends_at = activity.ends_at
        # для запланованої відлік — від старту, а не від моменту створення посилання
        expires = (
            ends_at + timedelta(hours=1) if ends_at
            else max(timezone.now(), activity.started_at) + timedelta(hours=6)
        )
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
        qs = (
            history_of(request.user)
            .select_related('creator')
            .annotate(participants_count=Count('invitations', filter=Q(invitations__status__in=DONE), distinct=True))
            .order_by('-started_at', '-pk')
        )
        paginator = HistoryPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        data = ActivityHistorySerializer(page, many=True, context={'request': request}).data
        return paginator.get_paginated_response(data)
