from rest_framework import permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response

from api.consumers import notify_chat_message
from apps.users.throttles import ChatThrottle, UserThrottle
from ..serializers import ActivityMessageSerializer


class ChatMixin:
    """Чат учасників активності або відвідувачів ігрової зони."""

    @action(detail=True, methods=['get', 'post'], url_path='messages',
            permission_classes=[permissions.IsAuthenticated], throttle_classes=[UserThrottle, ChatThrottle])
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

        if not activity.is_live:
            return Response({'detail': 'Активність уже завершилась — чат лише для читання.'},
                            status=status.HTTP_400_BAD_REQUEST)
        serializer = ActivityMessageSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        message = serializer.save(activity=activity, author=request.user)
        payload = ActivityMessageSerializer(message, context={'request': request}).data
        notify_chat_message(activity.pk, payload)
        return Response(payload, status=status.HTTP_201_CREATED)
