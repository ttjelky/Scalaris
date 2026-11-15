"""Приватність (nearby, телефон, блокування) і керування акаунтом."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.activities.models import Activity, Invitation, Location
from apps.activities.tests.base import KYIV_LAT, KYIV_LNG, TEST_CHANNEL_LAYERS, make_point
from ..models import FriendRequest

User = get_user_model()
PASSWORD = 'TestPass123!'


@override_settings(CHANNEL_LAYERS=TEST_CHANNEL_LAYERS)
class PrivacyTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.alice = User.objects.create_user('alice', 'a@example.com', PASSWORD)
        self.bob = User.objects.create_user('bob', 'b@example.com', PASSWORD, phone='+380501112233')
        self.client.force_authenticate(self.alice)

    def _nearby(self, **params):
        return self.client.get('/api/activities/locations/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG, **params})

    def test_stale_locations_are_not_shown(self):
        loc = Location.objects.create(user=self.bob, point=make_point(KYIV_LAT, KYIV_LNG))
        Location.objects.filter(pk=loc.pk).update(updated_at=timezone.now() - timedelta(hours=3))
        self.assertEqual(self._nearby().data, [])

    def test_radius_is_capped(self):
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT + 1, KYIV_LNG))  # ~111 км
        self.assertEqual(self._nearby(radius=20000).data, [])

    def test_strangers_get_approximate_position_and_no_phone(self):
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT + 0.00037, KYIV_LNG + 0.00041))
        person = self._nearby().data[0]
        self.assertTrue(person['is_approximate'])
        self.assertEqual(person['phone'], '')
        self.assertNotEqual(person['latitude'], KYIV_LAT + 0.00037)

    def test_friends_get_exact_position_and_phone(self):
        self.alice.friends.add(self.bob)
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT + 0.00037, KYIV_LNG))
        person = self._nearby().data[0]
        self.assertFalse(person['is_approximate'])
        self.assertEqual(person['phone'], '+380501112233')

    def test_hidden_for_a_while_is_not_shown(self):
        User.objects.filter(pk=self.bob.pk).update(hidden_until=timezone.now() + timedelta(hours=1))
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT, KYIV_LNG))
        self.assertEqual(self._nearby().data, [])

    def test_block_cuts_ties_and_hides_profile(self):
        self.alice.friends.add(self.bob)
        FriendRequest.objects.create(from_user=self.bob, to_user=self.alice)
        activity = Activity.objects.create(
            creator=self.bob, title='X', point=make_point(KYIV_LAT, KYIV_LNG), started_at=timezone.now(),
            category=Activity.Category.GATHERING, live_status=Activity.LiveStatus.ACTIVE,
        )
        invitation = Invitation.objects.create(from_user=self.bob, to_user=self.alice, activity=activity)

        self.assertEqual(self.client.post(f'/api/users/{self.bob.pk}/block/').status_code, 201)
        self.assertFalse(self.alice.friends.filter(pk=self.bob.pk).exists())
        self.assertFalse(FriendRequest.objects.exists())
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, Invitation.Status.DECLINED)

        # для bob alice тепер не існує
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(f'/api/users/{self.alice.pk}/').status_code, 404)

    def test_notifications_skip_cancelled_activities(self):
        activity = Activity.objects.create(
            creator=self.bob, title='X', point=make_point(KYIV_LAT, KYIV_LNG), started_at=timezone.now(),
            category=Activity.Category.GATHERING, live_status=Activity.LiveStatus.CANCELLED,
        )
        Invitation.objects.create(from_user=self.bob, to_user=self.alice, activity=activity)
        self.assertEqual(self.client.get('/api/users/me/notifications/').data, [])
        self.assertEqual(self.client.get('/api/users/me/notifications/count/').data['count'], 0)


@override_settings(CHANNEL_LAYERS=TEST_CHANNEL_LAYERS)
class AccountTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user('alice', 'a@example.com', PASSWORD)
        self.client.force_authenticate(self.user)

    def test_change_password_requires_current(self):
        response = self.client.post('/api/users/me/password/', {
            'current_password': 'wrong', 'password': 'NewStrongPass1!', 'password_confirm': 'NewStrongPass1!',
        })
        self.assertEqual(response.status_code, 400)
        response = self.client.post('/api/users/me/password/', {
            'current_password': PASSWORD, 'password': 'NewStrongPass1!', 'password_confirm': 'NewStrongPass1!',
        })
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewStrongPass1!'))

    def test_discord_user_can_set_first_password(self):
        self.user.set_unusable_password()
        self.user.save()
        response = self.client.post('/api/users/me/password/', {
            'password': 'NewStrongPass1!', 'password_confirm': 'NewStrongPass1!',
        })
        self.assertEqual(response.status_code, 200, response.data)

    def test_change_email(self):
        response = self.client.post('/api/users/me/email/', {'email': 'new@example.com', 'password': PASSWORD})
        self.assertEqual(response.status_code, 200, response.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'new@example.com')

    def test_export_contains_profile(self):
        response = self.client.get('/api/users/me/export/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['profile']['username'], 'alice')

    def test_delete_account(self):
        self.assertEqual(self.client.post('/api/users/me/delete/', {'password': 'wrong'}).status_code, 400)
        self.assertEqual(self.client.post('/api/users/me/delete/', {'password': PASSWORD}).status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())

    def test_stats(self):
        response = self.client.get(f'/api/users/{self.user.pk}/stats/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['quest_km'], 0)

    def test_privacy_settings_are_editable(self):
        response = self.client.patch('/api/users/me/', {'phone_visibility': 'nobody', 'location_precision': 'exact'})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['phone_visibility'], 'nobody')
