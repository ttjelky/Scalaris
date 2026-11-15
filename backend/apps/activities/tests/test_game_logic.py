"""Ігрова логіка, яку раніше рахував (або не рахував) фронт:
вихід учасника, прибуття на збір, чекпоінти, кілометри квесту, кінець за часом,
дозапрошення, чат, історія."""
from datetime import timedelta

from django.utils import timezone

from ..models import Activity, ActivityMessage, Checkpoint, Invitation, Location, ParticipantCheckpoint
from ..services import expire_activities
from .base import BaseActivityTestCase, KYIV_LAT, KYIV_LNG, make_point

# ~111 м на 0.001° широти
STEP = 0.001


class GameLogicTests(BaseActivityTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.create_user('alice')
        self.bob = self.create_user('bob')
        self.alice.friends.add(self.bob)

    def _activity(self, category, **extra):
        return Activity.objects.create(
            creator=self.alice, title='A', point=make_point(KYIV_LAT, KYIV_LNG),
            started_at=timezone.now(), activated_at=timezone.now(), category=category,
            live_status=Activity.LiveStatus.ACTIVE, **extra,
        )

    def _ping(self, lat, lng=KYIV_LNG):
        return self.client.post('/api/activities/locations/', {'latitude': lat, 'longitude': lng})

    # ---------- вихід ----------
    def test_participant_leave_only_removes_themselves(self):
        activity = self._activity(Activity.Category.GATHERING)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity).accept()

        self.login('bob')
        response = self.client.post(f'/api/activities/{activity.pk}/leave/')
        self.assertEqual(response.status_code, 200)

        activity.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.ACTIVE)
        self.assertEqual(activity.invitations.get(to_user=self.bob).status, Invitation.Status.LEFT)
        self.assertIsNone(self.client.get('/api/activities/my-active/').data)

    # ---------- збір: прибуття ----------
    def test_arrival_is_detected_from_location_and_completes_gathering(self):
        activity = self._activity(Activity.Category.GATHERING, geofence_radius_m=50)
        invitation = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity)
        invitation.accept()

        self.login('bob')
        self._ping(KYIV_LAT + 5 * STEP)  # ~550 м — ще далеко
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, Invitation.Status.ACCEPTED)

        self._ping(KYIV_LAT + 0.0002)  # ~22 м — на місці
        invitation.refresh_from_db()
        activity.refresh_from_db()
        self.assertEqual(invitation.status, Invitation.Status.ARRIVED)
        self.assertEqual(activity.live_status, Activity.LiveStatus.COMPLETED)

    # ---------- крос: чекпоінти по черзі ----------
    def test_cross_checkpoints_pass_in_order_from_location(self):
        activity = self._activity(Activity.Category.CROSS, duration_seconds=3600)
        cp1 = Checkpoint.objects.create(activity=activity, order=1, point=make_point(KYIV_LAT + 2 * STEP, KYIV_LNG))
        cp2 = Checkpoint.objects.create(activity=activity, order=2, point=make_point(KYIV_LAT + 4 * STEP, KYIV_LNG))
        invitation = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity)
        invitation.accept()

        self.login('bob')
        self._ping(KYIV_LAT + 4 * STEP)  # одразу на другий — не зараховується
        self.assertFalse(ParticipantCheckpoint.objects.filter(invitation=invitation).exists())

        self._ping(KYIV_LAT + 2 * STEP)
        self._ping(KYIV_LAT + 4 * STEP)
        passed = set(ParticipantCheckpoint.objects.filter(invitation=invitation).values_list('checkpoint_id', flat=True))
        self.assertEqual(passed, {cp1.pk, cp2.pk})

    def test_creator_of_cross_is_a_participant(self):
        self.login('alice')
        response = self.client.post('/api/activities/', {
            'title': 'Крос', 'category': 'cross', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'participant_ids': [self.bob.pk], 'duration_seconds': 900,
            'checkpoints_data': [
                {'latitude': KYIV_LAT, 'longitude': KYIV_LNG, 'order': 1},
                {'latitude': KYIV_LAT + STEP, 'longitude': KYIV_LNG, 'order': 2},
            ],
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        ids = {p['id'] for p in response.data['participants']}
        self.assertIn(self.alice.pk, ids)

    # ---------- квест: кілометри ----------
    def test_quest_distance_accumulates_and_ignores_teleports(self):
        activity = self._activity(Activity.Category.QUEST, duration_seconds=3600)
        invitation = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity)
        invitation.accept()

        self.login('bob')
        self._ping(KYIV_LAT)
        self._ping(KYIV_LAT + STEP)        # +~111 м
        self._ping(KYIV_LAT + 2 * STEP)    # +~111 м
        self._ping(KYIV_LAT + 0.5)         # стрибок на 55 км — не рахується
        invitation.refresh_from_db()
        self.assertAlmostEqual(invitation.distance_m, 222, delta=5)

        data = self.client.get('/api/activities/my-active/').data
        me = next(p for p in data['participants'] if p['id'] == self.bob.pk)
        self.assertAlmostEqual(me['distance_km'], 0.22, delta=0.01)

    # ---------- кінець за часом ----------
    def test_cross_expires_on_server(self):
        activity = self._activity(Activity.Category.CROSS, duration_seconds=60)
        Activity.objects.filter(pk=activity.pk).update(activated_at=timezone.now() - timedelta(minutes=5))

        self.login('alice')
        self.assertIsNone(self.client.get('/api/activities/my-active/').data)
        activity.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.COMPLETED)

    def test_expire_activities_command_function(self):
        activity = self._activity(Activity.Category.QUEST, duration_seconds=60)
        Activity.objects.filter(pk=activity.pk).update(activated_at=timezone.now() - timedelta(minutes=2))
        self.assertEqual(expire_activities(), 1)

    # ---------- зона — не поточна активність ----------
    def test_zone_is_not_my_active(self):
        self._activity(Activity.Category.ZONE)
        self.login('alice')
        self.assertIsNone(self.client.get('/api/activities/my-active/').data)

    # ---------- запрошення ----------
    def test_cannot_invite_far_stranger(self):
        carol = self.create_user('carol')
        Location.objects.create(user=carol, point=make_point(KYIV_LAT + 1, KYIV_LNG))  # ~111 км
        self.login('alice')
        response = self.client.post('/api/activities/', {
            'title': 'Збір', 'category': 'gathering', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'participant_ids': [carol.pk],
        }, format='json')
        self.assertEqual(response.status_code, 400)

    def test_invite_more_people(self):
        activity = self._activity(Activity.Category.GATHERING)
        carol = self.create_user('carol')
        self.alice.friends.add(carol)
        self.login('alice')
        response = self.client.post(f'/api/activities/{activity.pk}/invite/', {'participant_ids': [carol.pk]}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(activity.invitations.filter(to_user=carol).exists())

    def test_cannot_accept_invitation_to_cancelled_activity(self):
        activity = self._activity(Activity.Category.GATHERING)
        invitation = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity)
        activity.cancel()
        self.login('bob')
        response = self.client.patch(f'/api/activities/invitations/{invitation.pk}/respond/', {'status': 'accepted'})
        self.assertEqual(response.status_code, 400)

    # ---------- чат ----------
    def test_chat_for_participants_only(self):
        activity = self._activity(Activity.Category.GATHERING)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity).accept()

        self.login('bob')
        response = self.client.post(f'/api/activities/{activity.pk}/messages/', {'text': 'Я вже біля входу'})
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.client.get(f'/api/activities/{activity.pk}/messages/').data[0]['text'], 'Я вже біля входу')

        carol = self.create_user('carol')
        Invitation.objects.create(from_user=self.alice, to_user=carol, activity=activity).decline()
        self.client.credentials()
        self.login('carol')
        self.assertEqual(self.client.get(f'/api/activities/{activity.pk}/messages/').status_code, 403)
        self.assertEqual(ActivityMessage.objects.count(), 1)

    # ---------- історія ----------
    def test_history_lists_finished_activities(self):
        done = self._activity(Activity.Category.GATHERING)
        done.cancel()
        self._activity(Activity.Category.GATHERING)  # ще триває
        self.login('alice')
        data = self.client.get('/api/activities/history/').data
        self.assertEqual([a['id'] for a in data['results']], [done.pk])
