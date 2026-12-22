from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Block, FriendRequest, User
from ..notify import notify, refresh_count
from ..serializers import FriendRequestSerializer, UserPublicSerializer
from ..throttles import FriendRequestThrottle


class SendFriendRequestView(APIView):
    """POST /api/users/<pk>/friend-request/ — надіслати запит у друзі."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [FriendRequestThrottle]

    def post(self, request, pk):
        if pk == request.user.pk:
            return Response(
                {'detail': 'Не можна надіслати запит у друзі самому собі.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target = get_object_or_404(User, pk=pk, is_active=True)

        if Block.objects.filter(blocker=target, blocked=request.user).exists():
            return Response(
                {'detail': 'Ви не можете надіслати запит цьому користувачу.'},
                status=status.HTTP_403_FORBIDDEN
            )
        if Block.objects.filter(blocker=request.user, blocked=target).exists():
            return Response(
                {'detail': 'Ви заблокували цього користувача. Розблокуйте його перед тим як додавати у друзі.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if request.user.friends.filter(pk=pk).exists():
            return Response(
                {'detail': 'Ви вже друзі.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        incoming = FriendRequest.objects.filter(from_user=target, to_user=request.user).first()
        if incoming:
            request.user.friends.add(target)
            incoming.delete()
            FriendRequest.objects.filter(from_user=request.user, to_user=target).delete()
            notify(target, 'Тепер ви друзі', f'{request.user.username} прийняв(ла) твій запит',
                   url=f'/profile/{request.user.pk}')
            refresh_count(request.user)
            return Response(
                {'detail': 'Запит прийнято!', 'friendship_status': 'friends'},
                status=status.HTTP_200_OK,
            )

        friend_request, created = FriendRequest.objects.get_or_create(
            from_user=request.user,
            to_user=target,
        )
        payload = {
            'detail': 'Запит надіслано!' if created else 'Запит уже надіслано.',
            'friend_request_id': friend_request.id,
            'friendship_status': 'request_sent',
        }

        if created:
            notify(target, 'Запит у друзі', f'{request.user.username} хоче додати тебе в друзі')

        return Response(payload, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AcceptFriendRequestView(APIView):
    """POST /api/friend-requests/<pk>/accept/ — прийняти запит (pk - ID запиту)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        friend_request = get_object_or_404(FriendRequest, pk=pk, to_user=request.user)
        from_user = friend_request.from_user

        request.user.friends.add(from_user)

        friend_request.delete()

        FriendRequest.objects.filter(from_user=request.user, to_user=from_user).delete()

        notify(from_user, 'Тепер ви друзі', f'{request.user.username} прийняв(ла) твій запит', url=f'/profile/{request.user.pk}')
        refresh_count(request.user)

        return Response({'detail': 'Запит прийнято!'}, status=status.HTTP_200_OK)


class RejectFriendRequestView(APIView):
    """DELETE /api/friend-requests/<pk>/reject/ — відхилити/скасувати запит (pk - ID запиту)."""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        friend_request = get_object_or_404(
            FriendRequest,
            Q(to_user=request.user) | Q(from_user=request.user),
            pk=pk
        )

        other_user = friend_request.from_user if friend_request.to_user == request.user else friend_request.to_user

        friend_request.delete()

        refresh_count(other_user)
        refresh_count(request.user)

        return Response(status=status.HTTP_204_NO_CONTENT)


class RemoveFriendView(APIView):
    """DELETE /api/users/<pk>/friend/ — видалити з друзів (pk - ID юзера)."""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        target = get_object_or_404(User, pk=pk)
        request.user.friends.remove(target)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FriendsListView(generics.ListAPIView):
    """GET /api/me/friends/ — мої друзі (увесь список, без сторінок:
    фронт фільтрує карту за друзями, і перша сторінка з 20 давала хибний фільтр)."""
    serializer_class = UserPublicSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return self.request.user.friends.order_by('username')


class SentFriendRequestsView(generics.ListAPIView):
    """GET /api/me/friend-requests/sent/ — надіслані мною запити."""
    serializer_class = FriendRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return self.request.user.sent_friend_requests.select_related('to_user').order_by('-created_at')


class ReceivedFriendRequestsView(generics.ListAPIView):
    """GET /api/me/friend-requests/received/ — вхідні запити."""
    serializer_class = FriendRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return self.request.user.received_friend_requests.select_related('from_user').order_by('-created_at')
