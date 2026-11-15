from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ..models import Block, Report, User
from ..notify import refresh_count
from ..privacy import cut_ties
from ..serializers import ReportSerializer, UserPublicSerializer


class BlockView(APIView):
    """Block or unblock another user. POST to block, DELETE to unblock.

    Blocking is mutual and symmetric: a blocked pair stops seeing each other
    on the map in both directions (enforced in the nearby queries), and each
    can unblock the other independently — the relationship is a single row
    keyed by (blocker, blocked), so there's no "who blocked whom" state to
    get out of sync."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk=None):
        if pk is not None and int(pk) == request.user.pk:
            return Response(
                {'detail': 'Не можна заблокувати самого себе.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        blocked_user = get_object_or_404(User, pk=pk)
        _, created = Block.objects.get_or_create(
            blocker=request.user, blocked=blocked_user
        )
        if not created:
            return Response(
                {'detail': 'Користувача вже заблоковано.'},
                status=status.HTTP_200_OK,
            )
        # блокування — це розрив: дружба, запити й запрошення між ними зникають
        cut_ties(request.user, blocked_user)
        refresh_count(request.user)
        refresh_count(blocked_user)
        return Response(status=status.HTTP_201_CREATED)

    def delete(self, request, pk=None):
        if pk is not None and int(pk) == request.user.pk:
            return Response(
                {'detail': 'Не можна розблокувати самого себе.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        blocked_user = get_object_or_404(User, pk=pk)
        deleted, _ = Block.objects.filter(
            blocker=request.user, blocked=blocked_user
        ).delete()
        if not deleted:
            return Response(
                {'detail': 'Користувача не було у списку заблокованих.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BlockedUsersListView(generics.ListAPIView):
    """GET /api/users/blocked/ — увесь список, без сторінок."""
    serializer_class = UserPublicSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        blocked_ids = Block.objects.filter(blocker=self.request.user).values_list('blocked_id', flat=True)
        return User.objects.filter(pk__in=blocked_ids).order_by('username')


class ReportUserView(APIView):
    """POST — поскаржитись на юзера (причина + опційні деталі)."""
    permission_classes = [permissions.IsAuthenticated]

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'report'

    def post(self, request, pk):
        if pk == request.user.pk:
            return Response(
                {'detail': 'Не можна поскаржитись на самого себе.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target = get_object_or_404(User, pk=pk)
        serializer = ReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        Report.objects.create(reporter=request.user, reported=target, **serializer.validated_data)
        auto_hide_if_needed(target)
        return Response({'detail': 'Дякуємо, скаргу надіслано.'}, status=status.HTTP_201_CREATED)


# Скільки різних людей мають поскаржитися за 30 днів, щоб користувача
# автоматично сховали з карти до перевірки модератором
AUTO_HIDE_REPORTERS = 3


def auto_hide_if_needed(user):
    from datetime import timedelta
    from django.utils import timezone

    reporters = (
        Report.objects.filter(
            reported=user, status=Report.Status.OPEN,
            created_at__gte=timezone.now() - timedelta(days=30),
        ).values('reporter_id').distinct().count()
    )
    if reporters >= AUTO_HIDE_REPORTERS and not user.moderation_hidden:
        user.moderation_hidden = True
        user.save(update_fields=['moderation_hidden'])
