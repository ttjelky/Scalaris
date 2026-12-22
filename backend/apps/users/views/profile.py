from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from ..cookies import clear_refresh_cookie, set_refresh_cookie
from ..models import PushSubscription, User
from ..privacy import relations_for
from ..push import push_enabled
from ..serializers import (
    ChangeEmailSerializer,
    ChangePasswordSerializer,
    DeleteAccountSerializer,
    PushSubscriptionSerializer,
    UserPublicSerializer,
    UserSerializer,
)
from ..sessions import revoke_all_sessions
from ..throttles import SensitiveActionThrottle


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class UserDetailView(generics.RetrieveAPIView):
    """Чужий профіль. Хто заблокував мене — для мене не існує (404).
    Кого заблокував я — бачу, щоб мати змогу розблокувати."""
    queryset = User.objects.filter(is_active=True)
    serializer_class = UserPublicSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        obj = super().get_object()
        if obj.pk in relations_for(self.request).blocked_by_ids:
            raise Http404
        return obj


class UserStatsView(APIView):
    """GET /api/users/<pk>/stats/ — статистика для профілю."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from apps.activities.stats import user_stats

        user = generics.get_object_or_404(User, pk=pk, is_active=True)
        if user.pk in relations_for(request).blocked_by_ids:
            raise Http404
        return Response(user_stats(user))


class ChangePasswordView(APIView):
    """POST /api/users/me/password/ — змінити або вперше встановити пароль."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [SensitiveActionThrottle]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['password'])
        request.user.save(update_fields=['password'])
        # інші пристрої виходять з акаунта, цей лишається з новим токеном
        revoke_all_sessions(request.user)
        response = Response({'detail': 'Пароль збережено.'})
        set_refresh_cookie(response, RefreshToken.for_user(request.user))
        return response


class ChangeEmailView(APIView):
    """POST /api/users/me/email/ — змінити пошту (потрібен пароль, якщо він є)."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [SensitiveActionThrottle]

    def post(self, request):
        serializer = ChangeEmailSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.email = serializer.validated_data['email']
        request.user.save(update_fields=['email'])
        return Response(UserSerializer(request.user, context={'request': request}).data)


class DeleteAccountView(APIView):
    """POST /api/users/me/delete/ — назавжди видалити акаунт і всі дані."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [SensitiveActionThrottle]

    def post(self, request):
        serializer = DeleteAccountSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        avatar, storage = user.avatar.name, user.avatar.storage
        with transaction.atomic():
            revoke_all_sessions(user)
            user.delete()
            if avatar:
                transaction.on_commit(lambda: storage.delete(avatar))
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response)
        return response


class ExportDataView(APIView):
    """GET /api/users/me/export/ — усі мої дані одним JSON-файлом."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.activities.models import Activity, ActivityMessage, Invitation, Location

        user = request.user
        location = Location.objects.filter(user=user).first()
        data = {
            'profile': UserSerializer(user, context={'request': request}).data,
            'date_joined': user.date_joined.isoformat(),
            'last_location': {
                'latitude': location.point.y, 'longitude': location.point.x,
                'updated_at': location.updated_at.isoformat(),
            } if location else None,
            'friends': list(user.friends.values('id', 'username')),
            'blocked': list(user.blocking.values('blocked_id', 'created_at')),
            'activities_created': [
                {'id': a.pk, 'title': a.title, 'category': a.category, 'status': a.live_status,
                 'started_at': a.started_at.isoformat(), 'latitude': a.point.y, 'longitude': a.point.x}
                for a in Activity.objects.filter(creator=user)
            ],
            'invitations': list(Invitation.objects.filter(to_user=user).values(
                'activity_id', 'status', 'created_at', 'arrived_at', 'distance_m', 'track',
            )),
            'messages': list(ActivityMessage.objects.filter(author=user).values('activity_id', 'text', 'created_at')),
            'reports_made': list(user.reports_made.values('reported_id', 'reason', 'details', 'created_at')),
        }
        response = Response(data)
        response['Content-Disposition'] = 'attachment; filename="scalaris-data.json"'
        return response


class PushSubscribeView(APIView):
    """POST — підписати цей браузер на push; DELETE — відписати."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = PushSubscriptionSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(status=status.HTTP_201_CREATED)

    def delete(self, request):
        endpoint = request.data.get('endpoint')
        PushSubscription.objects.filter(user=request.user, endpoint=endpoint).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PushConfigView(APIView):
    """GET — публічний VAPID-ключ (або null, якщо push не налаштовано)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({'public_key': settings.VAPID_PUBLIC_KEY if push_enabled() else None})


class FriendSuggestionsView(APIView):
    """GET /api/users/me/suggestions/ — люди, з якими ти вже бував на активностях,
    але ще не друзі (найчастіші — першими)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.activities.models import Invitation

        me = request.user
        rel = relations_for(request)
        together = Q(
            Q(activity__creator=me) | Q(activity__invitations__to_user=me),
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT],
        )
        exclude = rel.friend_ids | rel.blocking_ids | rel.blocked_by_ids | set(rel.sent) | set(rel.received) | {me.pk}
        counts = (
            Invitation.objects.filter(together)
            .exclude(to_user_id__in=exclude)
            .values('to_user_id')
            .annotate(times=Count('activity', distinct=True))
            .order_by('-times')[:10]
        )
        # автори активностей, на яких я був учасником, теж підходять
        hosts = (
            Invitation.objects.filter(
                to_user=me,
                status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT],
            )
            .exclude(activity__creator_id__in=exclude)
            .values('activity__creator_id')
            .annotate(times=Count('activity', distinct=True))
        )
        times = {row['to_user_id']: row['times'] for row in counts}
        for row in hosts:
            uid = row['activity__creator_id']
            times[uid] = times.get(uid, 0) + row['times']

        users = {u.pk: u for u in User.objects.filter(pk__in=times, is_active=True)}
        ordered = sorted((uid for uid in times if uid in users), key=lambda uid: -times[uid])[:10]
        data = []
        for uid in ordered:
            item = UserPublicSerializer(users[uid], context={'request': request}).data
            item['activities_together'] = times[uid]
            data.append(item)
        return Response(data)


class WeeklyLeaderboardView(APIView):
    """GET /api/users/me/leaderboard/ — рейтинг тижня серед друзів."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.activities.stats import weekly_leaderboard
        return Response(weekly_leaderboard(request.user))
