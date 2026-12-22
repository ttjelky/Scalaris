"""
Тести для api.consumers (WebSocket): NotificationConsumer та ActivityConsumer.

Авторизація — першим повідомленням {"type": "auth", "token": ...}, не в URL.

ВАЖЛИВО: `api/` не є Django-застосунком (немає apps.py, немає запису в
INSTALLED_APPS — у ньому немає моделей, лише consumers.py/routing.py), тому
`manage.py test` без аргументів цей файл автоматично НЕ підхопить. Запускайте
явно:

    python manage.py test api.tests

Використовує InMemoryChannelLayer (через override_settings), тому реального
Redis не потрібно — весь group_send/group_add відбувається в пам'яті одного
процесу, чого достатньо для тестів.

Потребує channels>=4 (WebsocketCommunicator) та Django >=4.1 (підтримка
`async def test_...` методів у TestCase/TransactionTestCase).
"""
from unittest.mock import patch

from asgiref.sync import sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from api.consumers import notify_activity_cancelled, notify_activity_participants, notify_user
from api.routing import websocket_urlpatterns
from apps.activities.models import Activity, Invitation
from apps.users.models import FriendRequest

User = get_user_model()

TEST_CHANNEL_LAYERS = {
    'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'},
}


def make_point(lat=50.4501, lng=30.5234):
    return Point(lng, lat, srid=4326)


async def open_socket(application, path, token=None):
    """Підключитися й (якщо є токен) авторизуватися першим повідомленням."""
    communicator = WebsocketCommunicator(application, path)
    connected, _ = await communicator.connect()
    assert connected
    if token is not None:
        await communicator.send_json_to({'type': 'auth', 'token': token})
    return communicator


async def assert_closed_with(test, communicator, code):
    output = await communicator.receive_output()
    test.assertEqual(output['type'], 'websocket.close')
    test.assertEqual(output.get('code'), code)


@override_settings(CHANNEL_LAYERS=TEST_CHANNEL_LAYERS)
class NotificationConsumerTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(username='alice', email='a@example.com', password='pw')
        self.bob = User.objects.create_user(username='bob', email='b@example.com', password='pw')
        self.token = str(AccessToken.for_user(self.alice))
        self.application = URLRouter(websocket_urlpatterns)

    async def test_message_before_auth_closes_socket(self):
        communicator = await open_socket(self.application, '/api/ws/notifications/')
        await communicator.send_json_to({'type': 'get_count'})
        await assert_closed_with(self, communicator, 4001)

    async def test_invalid_token_closes_socket(self):
        communicator = await open_socket(self.application, '/api/ws/notifications/', token='not-a-real-token')
        await assert_closed_with(self, communicator, 4001)

    async def test_token_in_url_is_ignored(self):
        communicator = await open_socket(self.application, f'/api/ws/notifications/?token={self.token}')
        await communicator.send_json_to({'type': 'get_count'})
        await assert_closed_with(self, communicator, 4001)

    async def test_connect_with_valid_token_sends_initial_count(self):
        await sync_to_async(FriendRequest.objects.create)(from_user=self.bob, to_user=self.alice)

        communicator = await open_socket(self.application, '/api/ws/notifications/', token=self.token)

        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'notification_count')
        self.assertEqual(message['count'], 1)

        await communicator.disconnect()

    async def test_get_count_message_returns_current_count(self):
        communicator = await open_socket(self.application, '/api/ws/notifications/', token=self.token)
        await communicator.receive_json_from()  # initial count on connect

        await sync_to_async(FriendRequest.objects.create)(from_user=self.bob, to_user=self.alice)
        await communicator.send_json_to({'type': 'get_count'})

        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'notification_count')
        self.assertEqual(message['count'], 1)

        await communicator.disconnect()

    async def test_notify_user_pushes_update_to_connected_socket(self):
        communicator = await open_socket(self.application, '/api/ws/notifications/', token=self.token)
        await communicator.receive_json_from()  # initial count

        await sync_to_async(notify_user)(self.alice.pk, 5)

        message = await communicator.receive_json_from()
        self.assertEqual(message, {'type': 'notification_count', 'count': 5})

        await communicator.disconnect()


@override_settings(CHANNEL_LAYERS=TEST_CHANNEL_LAYERS)
class ActivityConsumerTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(username='alice', email='a@example.com', password='pw')
        self.bob = User.objects.create_user(username='bob', email='b@example.com', password='pw')
        self.token = str(AccessToken.for_user(self.alice))
        self.activity = Activity.objects.create(
            creator=self.alice, title='Run', point=make_point(),
            started_at=timezone.now(), category=Activity.Category.GATHERING,
            live_status=Activity.LiveStatus.ACTIVE,
        )
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=self.activity)
        self.application = URLRouter(websocket_urlpatterns)

    async def test_message_before_auth_closes_socket(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/')
        await communicator.send_json_to({'type': 'get_state'})
        await assert_closed_with(self, communicator, 4001)

    async def test_outsider_is_rejected(self):
        carol = await sync_to_async(User.objects.create_user)(username='carol', email='c@example.com', password='pw')
        token = str(AccessToken.for_user(carol))
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=token)
        await assert_closed_with(self, communicator, 4003)

    async def test_pending_invitee_cannot_read_chat_socket(self):
        token = str(AccessToken.for_user(self.bob))
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=token)
        await assert_closed_with(self, communicator, 4003)

    async def test_socket_closes_when_participant_leaves(self):
        invitation = await sync_to_async(Invitation.objects.select_related('activity', 'to_user').get)()
        await sync_to_async(invitation.accept)()
        communicator = await open_socket(
            self.application, f'/api/ws/activity/{self.activity.pk}/', token=str(AccessToken.for_user(self.bob)),
        )
        await communicator.receive_json_from()
        await sync_to_async(invitation.leave)()
        message = await communicator.receive_json_from()
        self.assertEqual(message['participant']['status'], 'left')
        await assert_closed_with(self, communicator, 4003)

    async def test_garbage_messages_are_ignored(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=self.token)
        await communicator.receive_json_from()
        for garbage in ('[1, 2]', '"text"', 'null', '{broken', 'x' * 10000):
            await communicator.send_to(text_data=garbage)
        await communicator.send_json_to({'type': 'get_state'})
        self.assertEqual((await communicator.receive_json_from())['type'], 'activity_state')
        await communicator.disconnect()

    async def test_unauthenticated_socket_is_closed_by_timeout(self):
        with patch('api.consumers.AUTH_TIMEOUT_SECONDS', 0.05):
            communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/')
            await assert_closed_with(self, communicator, 4001)

    async def test_connect_sends_current_activity_state(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=self.token)

        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'activity_state')
        self.assertEqual(message['live_status'], Activity.LiveStatus.ACTIVE)
        usernames = [p['username'] for p in message['participants']]
        self.assertIn('bob', usernames)

        await communicator.disconnect()

    async def test_connect_to_nonexistent_activity_reports_unknown_state(self):
        communicator = await open_socket(self.application, '/api/ws/activity/999999/', token=self.token)

        message = await communicator.receive_json_from()
        self.assertEqual(message['live_status'], 'unknown')
        self.assertEqual(message['participants'], [])

        await communicator.disconnect()

    async def test_participant_update_is_broadcast_to_connected_clients(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=self.token)
        await communicator.receive_json_from()  # initial activity_state

        participant = {'id': self.bob.pk, 'username': 'bob', 'status': 'accepted', 'avatar': None}
        await sync_to_async(notify_activity_participants)(self.activity.pk, participant, 'active')

        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'participant_update')
        self.assertEqual(message['participant'], participant)
        self.assertEqual(message['activity_status'], 'active')

        await communicator.disconnect()

    async def test_activity_cancelled_is_broadcast_to_connected_clients(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=self.token)
        await communicator.receive_json_from()  # initial activity_state

        await sync_to_async(notify_activity_cancelled)(self.activity.pk)

        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'activity_cancelled')
        self.assertEqual(message['reason'], 'cancelled')

        await communicator.disconnect()

    async def test_get_state_message_returns_current_state(self):
        communicator = await open_socket(self.application, f'/api/ws/activity/{self.activity.pk}/', token=self.token)
        await communicator.receive_json_from()  # initial activity_state

        await communicator.send_json_to({'type': 'get_state'})
        message = await communicator.receive_json_from()
        self.assertEqual(message['type'], 'activity_state')
        self.assertEqual(message['live_status'], Activity.LiveStatus.ACTIVE)

        await communicator.disconnect()