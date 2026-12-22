"""Друга хвиля механік: планування, відкриті активності, посилання-запрошення,
«запізнююсь», античит, фініш кросу й результати, kudos, присутність у зонах,
посилання безпеки, рейтинг, досягнення, модерація."""
from datetime import timedelta

from django.utils import timezone

from apps.users.models import Report, User
from ..models import (
    Activity, ActivityMessage, Checkpoint, Invitation, Location, SafetyShare, ZonePresence,
)
from ..services import expire_invitations, process_location, send_reminders, start_scheduled
from .base import BaseActivityTestCase, KYIV_LAT, KYIV_LNG, make_point

STEP = 0.001  # ~111 м


class FeaturesTwoTests(BaseActivityTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.create_user('alice')
        self.bob = self.create_user('bob')
        self.carol = self.create_user('carol')
        self.alice.friends.add(self.bob)

    def _activity(self, category='gathering', **extra):
        defaults = dict(
            creator=self.alice, title='A', point=make_point(KYIV_LAT, KYIV_LNG),
            started_at=timezone.now(), activated_at=timezone.now(), category=category,
            live_status=Activity.LiveStatus.ACTIVE, share_code=f'c{Activity.objects.count()}',
        )
        defaults.update(extra)
        return Activity.objects.create(**defaults)

    # ---------- Планування ----------
    def test_scheduled_activity_is_pending_then_starts(self):
        self.login('alice')
        start = timezone.now() + timedelta(hours=2)
        response = self.client.post('/api/activities/', {
            'title': 'Вечірній біг', 'category': 'gathering', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'participant_ids': [self.bob.pk], 'scheduled_at': start.isoformat(), 'place_name': 'біля мосту',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['live_status'], 'pending')
        self.assertEqual(response.data['place_name'], 'біля мосту')
        self.assertEqual(self.client.get('/api/activities/my-active/').data['id'], response.data['id'])

        activity = Activity.objects.get(pk=response.data['id'])
        self.assertEqual(start_scheduled(now=start + timedelta(seconds=1)), 1)
        activity.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.ACTIVE)

    def test_reminder_sent_once(self):
        activity = self._activity(live_status=Activity.LiveStatus.PENDING,
                                  scheduled_at=timezone.now() + timedelta(minutes=10))
        self.assertEqual(send_reminders(), 1)
        self.assertEqual(send_reminders(), 0)
        activity.refresh_from_db()
        self.assertTrue(activity.reminder_sent)

    def test_past_schedule_rejected(self):
        self.login('alice')
        response = self.client.post('/api/activities/', {
            'title': 'X', 'category': 'gathering', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'participant_ids': [self.bob.pk], 'scheduled_at': (timezone.now() - timedelta(hours=1)).isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, 400)

    def test_unanswered_invitations_expire(self):
        activity = self._activity()
        inv = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity)
        Invitation.objects.filter(pk=inv.pk).update(created_at=timezone.now() - timedelta(hours=3))
        self.assertEqual(expire_invitations(), 1)
        inv.refresh_from_db()
        self.assertEqual(inv.status, Invitation.Status.EXPIRED)

    # ---------- Відкриті активності ----------
    def test_open_activity_without_invites_and_join(self):
        self.login('alice')
        response = self.client.post('/api/activities/', {
            'title': 'Відкрита', 'category': 'gathering', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'is_open': True, 'max_participants': 3,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        activity_id = response.data['id']

        self.client.credentials()
        self.login('carol')
        nearby = self.client.get('/api/activities/open/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data
        self.assertEqual([a['id'] for a in nearby], [activity_id])
        self.assertEqual(nearby[0]['spots_left'], 3)

        response = self.client.post(f'/api/activities/{activity_id}/join/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(Invitation.objects.filter(activity_id=activity_id, to_user=self.carol, status='accepted').exists())
        self.assertTrue(ActivityMessage.objects.filter(activity_id=activity_id, kind='system').exists())

    def test_join_requires_approval(self):
        activity = self._activity(is_open=True, requires_approval=True)
        self.login('carol')
        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/join/').status_code, 202)
        self.client.credentials()
        self.login('alice')
        data = self.client.get(f'/api/activities/{activity.pk}/').data
        self.assertEqual([r['username'] for r in data['join_requests']], ['carol'])
        response = self.client.post(f'/api/activities/{activity.pk}/requests/{self.carol.pk}/approve/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(activity.invitations.get(to_user=self.carol).status, 'accepted')

    def test_full_open_activity_rejects_join(self):
        activity = self._activity(is_open=True, max_participants=1)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        self.login('carol')
        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/join/').status_code, 400)

    def test_closed_activity_cannot_be_joined_without_code(self):
        activity = self._activity()
        self.login('carol')
        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/join/').status_code, 404)

    def test_join_by_code(self):
        activity = self._activity(share_code='secret12')
        self.login('carol')
        self.assertEqual(self.client.post('/api/activities/join-by-code/', {'code': 'nope'}).status_code, 404)
        response = self.client.post('/api/activities/join-by-code/', {'code': 'secret12'})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(activity.invitations.filter(to_user=self.carol, status='accepted').exists())

    def test_share_code_hidden_from_outsiders(self):
        activity = self._activity(is_open=True, share_code='hidden99')
        self.login('carol')
        self.assertIsNone(self.client.get(f'/api/activities/{activity.pk}/').data['share_code'])
        self.client.credentials()
        self.login('alice')
        self.assertEqual(self.client.get(f'/api/activities/{activity.pk}/').data['share_code'], 'hidden99')

    # ---------- «Запізнююсь» ----------
    def test_late_status(self):
        activity = self._activity()
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        self.login('bob')
        response = self.client.post(f'/api/activities/{activity.pk}/late/', {'minutes': 10})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(activity.invitations.get(to_user=self.bob).late_minutes, 10)
        self.assertIn('10 хв', ActivityMessage.objects.get(kind='system').text)

    # ---------- Античит ----------
    def test_quest_ignores_vehicle_speed(self):
        activity = self._activity('quest', duration_seconds=3600)
        inv = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        now = timezone.now()
        # 300 м за 10 с = 30 м/с ≈ 108 км/год
        process_location(self.bob, make_point(KYIV_LAT + 0.0027, KYIV_LNG), make_point(KYIV_LAT, KYIV_LNG),
                         now - timedelta(seconds=10), now=now)
        inv.refresh_from_db()
        self.assertEqual(inv.distance_m, 0)
        self.assertTrue(inv.suspicious)

    def test_quest_counts_running_speed(self):
        activity = self._activity('quest', duration_seconds=3600, activated_at=timezone.now() - timedelta(minutes=10))
        inv = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        now = timezone.now()
        # ~111 м за 30 с ≈ 13 км/год — біг
        process_location(self.bob, make_point(KYIV_LAT + STEP, KYIV_LNG), make_point(KYIV_LAT, KYIV_LNG),
                         now - timedelta(seconds=30), now=now)
        inv.refresh_from_db()
        self.assertAlmostEqual(inv.distance_m, 111, delta=3)
        self.assertFalse(inv.suspicious)

    # ---------- Фініш кросу, результати, kudos ----------
    def test_cross_finish_and_results(self):
        activity = self._activity('cross', duration_seconds=3600)
        Checkpoint.objects.create(activity=activity, order=1, point=make_point(KYIV_LAT, KYIV_LNG))
        bob_inv = Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        Invitation.objects.create(from_user=self.alice, to_user=self.carol, activity=activity, status='accepted')
        process_location(self.bob, make_point(KYIV_LAT, KYIV_LNG))
        bob_inv.refresh_from_db()
        self.assertIsNotNone(bob_inv.finished_at)

        self.login('carol')
        data = self.client.get(f'/api/activities/{activity.pk}/results/').data
        self.assertEqual(data['participants'][0]['username'], 'bob')
        self.assertEqual(data['participants'][0]['place'], 1)
        self.assertIsNotNone(data['participants'][0]['finish_seconds'])

        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/kudos/', {'to_user': self.bob.pk}).status_code, 201)
        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/kudos/', {'to_user': self.bob.pk}).status_code, 200)
        data = self.client.get(f'/api/activities/{activity.pk}/results/').data
        bob = next(p for p in data['participants'] if p['username'] == 'bob')
        self.assertEqual(bob['kudos'], 1)
        self.assertTrue(bob['kudos_given'])

    def test_track_is_recorded_and_private(self):
        activity = self._activity('quest', duration_seconds=3600, activated_at=timezone.now() - timedelta(minutes=10))
        for user in (self.bob, self.carol):
            Invitation.objects.create(from_user=self.alice, to_user=user, activity=activity, status='accepted')
        # 5 м — шум GPS, до шляху не потрапляє
        for shift in (0, 0.000045, STEP, 2 * STEP):
            process_location(self.bob, make_point(KYIV_LAT + shift, KYIV_LNG))

        self.login('bob')
        track = self.client.get(f'/api/activities/{activity.pk}/results/').data['my_track']
        self.assertEqual(len(track), 3)
        self.assertEqual(track[0], [KYIV_LAT, KYIV_LNG])
        self.client.credentials()
        self.login('carol')
        response = self.client.get(f'/api/activities/{activity.pk}/results/')
        self.assertEqual(response.data['my_track'], [])
        self.assertNotIn('track', response.data['participants'][0])

    def test_results_only_for_members(self):
        activity = self._activity(is_open=True)
        self.login('carol')
        self.assertEqual(self.client.get(f'/api/activities/{activity.pk}/results/').status_code, 403)

    # ---------- Ігрові зони ----------
    def test_zone_presence_and_zone_chat(self):
        zone = self._activity('zone', geofence_radius_m=100, schedule='щовечора о 19:00')
        process_location(self.carol, make_point(KYIV_LAT + 0.0003, KYIV_LNG))
        self.assertTrue(ZonePresence.objects.filter(zone=zone, user=self.carol).exists())

        self.login('carol')
        zones = self.client.get('/api/activities/zones/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data['zones']
        self.assertEqual(zones[0]['present_count'], 1)
        self.assertEqual(zones[0]['schedule'], 'щовечора о 19:00')
        response = self.client.post(f'/api/activities/{zone.pk}/messages/', {'text': 'Хто на футбол?'})
        self.assertEqual(response.status_code, 201, response.data)

    # ---------- Чат: точка на карті ----------
    def test_location_message(self):
        activity = self._activity()
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        self.login('bob')
        response = self.client.post(f'/api/activities/{activity.pk}/messages/', {
            'kind': 'location', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['kind'], 'location')
        self.assertAlmostEqual(response.data['latitude'], KYIV_LAT)

    # ---------- Безпека ----------
    def test_safety_link_lifecycle(self):
        activity = self._activity()
        Location.objects.create(user=self.alice, point=make_point(KYIV_LAT, KYIV_LNG))
        self.login('alice')
        token = self.client.post(f'/api/activities/{activity.pk}/safety-link/').data['token']

        self.client.credentials()
        data = self.client.get(f'/api/safety/{token}/').data
        self.assertTrue(data['active'])
        self.assertAlmostEqual(data['location']['latitude'], KYIV_LAT)

        activity.cancel()
        self.assertFalse(self.client.get(f'/api/safety/{token}/').data['active'])
        self.assertEqual(SafetyShare.objects.count(), 1)

    # ---------- Соціальне ----------
    def test_friend_suggestions_from_shared_activities(self):
        activity = self._activity()
        Invitation.objects.create(from_user=self.alice, to_user=self.carol, activity=activity, status='arrived')
        self.login('alice')
        data = self.client.get('/api/users/me/suggestions/').data
        self.assertEqual([u['username'] for u in data], ['carol'])
        self.assertEqual(data[0]['activities_together'], 1)

    def test_weekly_leaderboard_and_stats(self):
        activity = self._activity(live_status=Activity.LiveStatus.COMPLETED)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='arrived')
        self.login('alice')
        rows = self.client.get('/api/users/me/leaderboard/').data['rows']
        self.assertEqual({r['username'] for r in rows}, {'alice', 'bob'})
        self.assertTrue(all(r['activities'] == 1 for r in rows))

        stats = self.client.get(f'/api/users/{self.bob.pk}/stats/').data
        self.assertGreater(stats['xp'], 0)
        self.assertEqual(stats['streak_weeks'], 1)
        earned = {b['id'] for b in stats['badges'] if b['earned']}
        self.assertIn('first_gathering', earned)
        host = next(b for b in stats['badges'] if b['id'] == 'host_5')
        self.assertEqual((host['progress'], host['target'], host['earned']), (0, 5, False))

    def test_quest_win_counts_against_other_participants(self):
        quest = self._activity(category='quest', live_status=Activity.LiveStatus.COMPLETED)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=quest, status='accepted', distance_m=4200)
        Invitation.objects.create(from_user=self.alice, to_user=self.carol, activity=quest, status='accepted', distance_m=3100)
        self.login('alice')
        self.assertEqual(self.client.get(f'/api/users/{self.bob.pk}/stats/').data['quest_wins'], 1)
        self.assertEqual(self.client.get(f'/api/users/{self.carol.pk}/stats/').data['quest_wins'], 0)

    def test_friends_in_motion(self):
        activity = self._activity('cross', duration_seconds=3600)
        Invitation.objects.create(from_user=self.alice, to_user=self.bob, activity=activity, status='accepted')
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT, KYIV_LNG))
        Location.objects.create(user=self.alice, point=make_point(KYIV_LAT, KYIV_LNG))
        self.login('alice')
        people = self.client.get('/api/activities/locations/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data
        bob = next(p for p in people if p['username'] == 'bob')
        self.assertEqual(bob['in_activity']['category'], 'cross')

    # ---------- Модерація ----------
    def test_three_reporters_hide_user_from_map(self):
        Location.objects.create(user=self.carol, point=make_point(KYIV_LAT, KYIV_LNG))
        reporters = [self.alice, self.bob, self.create_user('dave')]
        for reporter in reporters:
            Report.objects.create(reporter=reporter, reported=self.carol, reason='spam')
        from apps.users.views.block_report import auto_hide_if_needed
        auto_hide_if_needed(self.carol)
        self.carol.refresh_from_db()
        self.assertTrue(self.carol.moderation_hidden)

        self.login('alice')
        people = self.client.get('/api/activities/locations/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data
        self.assertNotIn('carol', [p['username'] for p in people])
        self.assertEqual(User.objects.get(pk=self.carol.pk).moderation_hidden, True)
