"""
WebSocket-канали Scalaris.

Авторизація — першим повідомленням, а не в URL:
    → {"type": "auth", "token": "<access token>"}
Раніше токен ішов у query-string і осідав у логах проксі та сервера. Поки
сокет не авторизований, будь-яке інше повідомлення закриває його з кодом 4001.

Канали:
  ws/notifications/   — лічильник сповіщень
  ws/activity/<id>/   — учасники live-активності + чат
  ws/zones/           — видалені ігрові зони (для всіх на карті)
"""
import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken

AUTH_FAILED = 4001
FORBIDDEN = 4003


class TokenAuthConsumer(AsyncWebsocketConsumer):
    """Приймає з'єднання, але нічого не надсилає, доки клієнт не авторизується."""

    group_name = None

    async def connect(self):
        self.user = None
        await self.accept()

    async def receive(self, text_data=None, bytes_data=None):
        try:
            data = json.loads(text_data or '')
        except (json.JSONDecodeError, TypeError):
            return

        if self.user is None:
            if data.get('type') != 'auth' or not await self._authenticate(data.get('token')):
                await self.close(code=AUTH_FAILED)
                return
            await self.on_authenticated()
            return

        await self.on_message(data)

    async def _authenticate(self, token):
        if not token:
            return False
        try:
            access_token = AccessToken(token)
            user_id = access_token['user_id']
        except (InvalidToken, TokenError, KeyError):
            return False
        self.user = await self._get_user(user_id)
        return self.user is not None

    async def disconnect(self, close_code):
        if self.group_name:
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def join(self, group_name):
        self.group_name = group_name
        await self.channel_layer.group_add(group_name, self.channel_name)

    async def send_json(self, payload):
        await self.send(text_data=json.dumps(payload))

    async def on_authenticated(self):  # pragma: no cover — перевизначається
        pass

    async def on_message(self, data):  # pragma: no cover
        pass

    @database_sync_to_async
    def _get_user(self, user_id):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        return User.objects.filter(pk=user_id, is_active=True).first()


class NotificationConsumer(TokenAuthConsumer):
    """Лічильник сповіщень: { "type": "notification_count", "count": <int> }."""

    async def on_authenticated(self):
        await self.join(f'notifications_{self.user.pk}')
        await self.send_count()

    async def on_message(self, data):
        if data.get('type') == 'get_count':
            await self.send_count()

    async def send_count(self):
        await self.send_json({'type': 'notification_count', 'count': await self.get_notification_count()})

    async def notification_update(self, event):
        await self.send_json({'type': 'notification_count', 'count': event['count']})

    @database_sync_to_async
    def get_notification_count(self):
        from apps.users.notify import pending_count
        return pending_count(self.user)


class ActivityConsumer(TokenAuthConsumer):
    """Учасники live-активності й чат. Підключитися може лише творець або запрошений."""

    async def on_authenticated(self):
        self.activity_id = int(self.scope['url_route']['kwargs']['activity_id'])
        is_participant = await self._is_participant()
        if is_participant is False:
            await self.close(code=FORBIDDEN)
            return
        await self.join(f'activity_{self.activity_id}')
        await self.send_state()

    async def on_message(self, data):
        if data.get('type') == 'get_state':
            await self.send_state()

    async def send_state(self):
        state = await self.get_activity_state()
        await self.send_json({
            'type': 'activity_state',
            **(state or {'live_status': 'unknown', 'participants': []}),
        })

    async def participant_update(self, event):
        await self.send_json({
            'type': 'participant_update',
            'participant': event['participant'],
            'activity_status': event['activity_status'],
        })

    async def activity_cancelled(self, event):
        await self.send_json({'type': 'activity_cancelled', 'reason': event.get('reason', 'cancelled')})

    async def chat_message(self, event):
        await self.send_json({'type': 'chat_message', 'message': event['message']})

    @database_sync_to_async
    def _is_participant(self):
        """True — творець або запрошений; None — активності немає (сокет
        лишається відкритим і повідомляє стан «unknown»)."""
        from apps.activities.models import Activity, Invitation

        activity = Activity.objects.filter(pk=self.activity_id).first()
        if activity is None:
            return None
        if activity.creator_id == self.user.pk:
            return True
        return Invitation.objects.filter(activity=activity, to_user=self.user).exists()

    @database_sync_to_async
    def get_activity_state(self):
        from apps.activities.models import Activity, participant_payload

        activity = Activity.objects.filter(pk=self.activity_id).first()
        if activity is None:
            return None
        invitations = (
            activity.invitations.select_related('to_user', 'activity')
            .prefetch_related('passed_checkpoints')
            .order_by('created_at')
        )
        return {
            'live_status': activity.live_status,
            'participants': [participant_payload(inv) for inv in invitations],
        }


class ZoneBroadcastConsumer(TokenAuthConsumer):
    """Видалені ігрові зони: { "type": "zone_deleted", "activity_id": <int> }."""

    async def on_authenticated(self):
        await self.join('zones_broadcast')

    async def zone_deleted(self, event):
        await self.send_json({'type': 'zone_deleted', 'activity_id': event['activity_id']})


# ---------- Надсилання з синхронного коду (views, models) ----------

def _group_send(group, message):
    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    async_to_sync(get_channel_layer().group_send)(group, message)


def notify_user(user_id, count):
    _group_send(f'notifications_{user_id}', {'type': 'notification_update', 'count': count})


def notify_activity_participants(activity_id, participant, activity_status):
    _group_send(f'activity_{activity_id}', {
        'type': 'participant_update',
        'participant': participant,
        'activity_status': activity_status,
    })


def notify_activity_cancelled(activity_id, reason='cancelled'):
    _group_send(f'activity_{activity_id}', {'type': 'activity_cancelled', 'reason': reason})


def notify_chat_message(activity_id, message):
    _group_send(f'activity_{activity_id}', {'type': 'chat_message', 'message': message})


def notify_zone_deleted(activity_id):
    _group_send('zones_broadcast', {'type': 'zone_deleted', 'activity_id': activity_id})
