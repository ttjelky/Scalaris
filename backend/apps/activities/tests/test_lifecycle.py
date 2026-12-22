"""Життєвий цикл активності: планування, скасування, фініш, місця, приватність."""
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from ..models import Activity, Checkpoint, Invitation, Location, SafetyShare, ZonePresence
from ..services import expire_activities, expire_invitations, process_location, start_scheduled
from ..stats import user_stats
from .base import KYIV_LAT, KYIV_LNG, BaseActivityTestCase, make_point

STEP = 0.001  # ~111 м


class LifecycleBase(BaseActivityTestCase):
    def setUp(self):
        super().setUp()
        self.alice = self.create_user('alice')
        self.bob = self.create_user('bob')
        self.carol = self.create_user('carol')

    def act_as(self, user):
        self.client.force_authenticate(user)

    def make(self, category='gathering', **extra):
        now = timezone.now()
        defaults = dict(
            creator=self.alice, title='A', point=make_point(KYIV_LAT, KYIV_LNG), started_at=now, activated_at=now,
            category=category, live_status=Activity.LiveStatus.ACTIVE, share_code=f'c{Activity.objects.count()}',
        )
        defaults.update(extra)
        return Activity.objects.create(**defaults)

    def scheduled(self, **delta):
        at = timezone.now() + timedelta(**delta)
        return self.make(live_status=Activity.LiveStatus.PENDING, activated_at=None, scheduled_at=at, started_at=at)

    def invite(self, activity, user, status='accepted', **extra):
        return Invitation.objects.create(
            from_user=activity.creator, to_user=user, activity=activity, status=status, **extra,
        )

    def cross(self, points=2, **extra):
        activity = self.make('cross', **extra)
        cps = [
            Checkpoint.objects.create(
                activity=activity, order=i + 1, point=make_point(KYIV_LAT + STEP * (i + 1), KYIV_LNG),
            ) for i in range(points)
        ]
        return activity, cps


class ScheduledTests(LifecycleBase):
    def test_creator_can_cancel_before_start(self):
        activity = self.scheduled(hours=5)
        self.act_as(self.alice)
        response = self.client.post(f'/api/activities/{activity.pk}/leave/')
        self.assertEqual(response.data['live_status'], 'cancelled')

    def test_accepting_does_not_start_it_early(self):
        activity = self.scheduled(hours=5)
        self.invite(activity, self.bob, 'pending').accept()
        activity.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.PENDING)

    def test_invitation_stays_open_until_start(self):
        activity = self.scheduled(days=2)
        inv = self.invite(activity, self.bob, 'pending')
        Invitation.objects.filter(pk=inv.pk).update(created_at=timezone.now() - timedelta(hours=10))
        self.assertEqual(expire_invitations(), 0)
        self.assertEqual(expire_invitations(now=activity.scheduled_at + timedelta(hours=3)), 1)

    def test_start_notifies_once(self):
        activity = self.scheduled(hours=1)
        later = activity.scheduled_at + timedelta(seconds=1)
        stale = list(Activity.objects.filter(pk=activity.pk))
        with patch('apps.activities.services.notify') as notify, \
                patch('apps.activities.services.broadcast_state') as broadcast:
            self.assertEqual(start_scheduled(now=later), 1)

            class Raced:  # другий процес прочитав активність до того, як перший її запустив
                def filter(self, **_):
                    return stale
            self.assertEqual(start_scheduled(Raced(), now=later), 0)
        self.assertEqual(notify.call_count, 1)
        broadcast.assert_called_once_with(activity.pk)

    def test_removing_schedule_starts_now(self):
        activity = self.scheduled(hours=5)
        self.act_as(self.alice)
        response = self.client.patch(f'/api/activities/{activity.pk}/', {'scheduled_at': None}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['live_status'], 'active')

    def test_safety_link_outlives_scheduled_start(self):
        activity = self.scheduled(days=2)
        self.act_as(self.alice)
        self.client.post(f'/api/activities/{activity.pk}/safety-link/')
        self.assertGreater(SafetyShare.objects.get().expires_at, activity.scheduled_at)


class FinishTests(LifecycleBase):
    def test_cross_without_limit_completes_when_everyone_finishes(self):
        activity, cps = self.cross()
        self.invite(activity, self.alice)
        self.invite(activity, self.bob)
        for user in (self.alice, self.bob):
            for cp in cps:
                process_location(user, cp.point)
            activity.refresh_from_db()
            expected = 'completed' if user == self.bob else 'active'
            self.assertEqual(activity.live_status, expected)

    def test_manual_pass_records_finish(self):
        activity, cps = self.cross(points=1, duration_seconds=600)
        self.invite(activity, self.alice)
        inv = self.invite(activity, self.bob)
        Location.objects.create(user=self.bob, point=cps[0].point)
        self.act_as(self.bob)
        response = self.client.post(f'/api/activities/{activity.pk}/checkpoints/{cps[0].pk}/pass/')
        self.assertEqual(response.status_code, 201, response.data)
        inv.refresh_from_db()
        self.assertIsNotNone(inv.finished_at)

    def test_manual_pass_needs_fresh_position_and_live_cross(self):
        activity, cps = self.cross(points=1, duration_seconds=600)
        self.invite(activity, self.bob)
        Location.objects.create(user=self.bob, point=cps[0].point)
        self.act_as(self.bob)
        url = f'/api/activities/{activity.pk}/checkpoints/{cps[0].pk}/pass/'
        Location.objects.update(updated_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.client.post(url).status_code, 400)
        Location.objects.update(updated_at=timezone.now())
        Activity.objects.filter(pk=activity.pk).update(activated_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.client.post(url).status_code, 400)

    def test_gathering_completes_when_last_missing_person_leaves(self):
        activity = self.make()
        self.invite(activity, self.bob, 'arrived')
        self.invite(activity, self.carol).leave()
        activity.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.COMPLETED)

    def test_forgotten_activity_is_closed_after_a_day(self):
        activity = self.make(activated_at=timezone.now() - timedelta(hours=25))
        zone = self.make('zone', activated_at=timezone.now() - timedelta(days=30))
        self.assertEqual(expire_activities(), 1)
        activity.refresh_from_db()
        zone.refresh_from_db()
        self.assertEqual(activity.live_status, Activity.LiveStatus.COMPLETED)
        self.assertEqual(zone.live_status, Activity.LiveStatus.ACTIVE)

    def test_finished_activity_cannot_be_edited(self):
        activity = self.make(live_status=Activity.LiveStatus.COMPLETED)
        self.act_as(self.alice)
        self.assertEqual(self.client.patch(f'/api/activities/{activity.pk}/', {'title': 'X'}).status_code, 400)


class SpotsTests(LifecycleBase):
    def test_requests_do_not_take_spots_but_approval_respects_limit(self):
        activity = self.make(is_open=True, requires_approval=True, max_participants=1)
        for user in (self.bob, self.carol):
            self.act_as(user)
            self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/join/').status_code, 202)
        self.act_as(self.alice)
        base = f'/api/activities/{activity.pk}/requests'
        response = self.client.post(f'{base}/{self.bob.pk}/approve/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([p['status'] for p in response.data['participants'] if p['id'] == self.bob.pk], ['accepted'])
        self.assertEqual(self.client.post(f'{base}/{self.carol.pk}/approve/').status_code, 400)

    def test_zone_cannot_be_joined_by_code(self):
        self.make('zone', share_code='zonecode')
        self.act_as(self.bob)
        response = self.client.post('/api/activities/join-by-code/', {'code': 'zonecode'})
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Invitation.objects.exists())

    def test_time_over_activity_cannot_be_joined(self):
        activity = self.make('quest', is_open=True, duration_seconds=60,
                             activated_at=timezone.now() - timedelta(hours=1))
        self.act_as(self.bob)
        self.assertEqual(self.client.post(f'/api/activities/{activity.pk}/join/').status_code, 400)


class ValidationTests(LifecycleBase):
    def payload(self, **extra):
        return {'title': 'X', 'category': 'gathering', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
                'is_open': True, **extra}

    def test_bad_input_is_rejected(self):
        self.act_as(self.alice)
        point = {'latitude': KYIV_LAT, 'longitude': KYIV_LNG}
        cases = [
            {'latitude': 'nan'},
            {'description': 'x' * 1001},
            {'geofence_radius_m': 100000},
            {'category': 'cross', 'checkpoints_data': [{**point, 'order': 1}, {**point, 'order': 2, 'latitude': 500}]},
            {'category': 'cross', 'checkpoints_data': [{**point, 'order': i} for i in range(1, 40)]},
        ]
        for extra in cases:
            response = self.client.post('/api/activities/', self.payload(**extra), format='json')
            self.assertEqual(response.status_code, 400, extra)

    def test_nan_radius_is_rejected(self):
        self.act_as(self.alice)
        response = self.client.get('/api/activities/locations/nearby/',
                                   {'lat': KYIV_LAT, 'lng': KYIV_LNG, 'radius': 'nan'})
        self.assertEqual(response.status_code, 400)

    def test_put_location_without_existing_one(self):
        self.act_as(self.alice)
        response = self.client.put('/api/activities/locations/1/', {'latitude': KYIV_LAT, 'longitude': KYIV_LNG})
        self.assertEqual(response.status_code, 200, response.data)


class PrivacyTests(LifecycleBase):
    def test_radius_probe_does_not_reveal_exact_position(self):
        """Незнайомець не може звузити радіус навколо своєї точки й дізнатися справжню позицію."""
        real = (KYIV_LAT + 0.0009, KYIV_LNG + 0.0009)
        Location.objects.create(user=self.bob, point=make_point(*real))
        self.act_as(self.alice)

        def ask(lat, lng, radius):
            return self.client.get('/api/activities/locations/nearby/',
                                   {'lat': lat, 'lng': lng, 'radius': radius}).data
        shown = ask(*real, 5)[0]
        self.assertTrue(shown['is_approximate'])
        at_shown = ask(shown['latitude'], shown['longitude'], 0.1)
        self.assertEqual(at_shown[0]['distance_m'], 0)

        before = ask(*real, 5)[0]
        # людина рухається в межах тієї самої клітинки сітки — для сторонніх нічого не змінюється
        Location.objects.filter(user=self.bob).update(point=make_point(real[0] - 0.0003, real[1] - 0.0003))
        self.assertEqual(ask(*real, 5)[0]['distance_m'], before['distance_m'])

    def test_outsiders_do_not_see_distance_of_participants(self):
        activity = self.make(is_open=True)
        self.invite(activity, self.bob)
        Location.objects.create(user=self.bob, point=make_point(KYIV_LAT + STEP, KYIV_LNG))

        def distance():
            data = self.client.get(f'/api/activities/{activity.pk}/').data
            return data['participants'][0]['distance_to_point_m']
        self.act_as(self.carol)
        self.assertIsNone(distance())
        self.act_as(self.alice)
        self.assertIsNotNone(distance())


class StatsAndHistoryTests(LifecycleBase):
    def test_declined_activity_is_not_mine(self):
        activity = self.make(live_status=Activity.LiveStatus.COMPLETED)
        self.invite(activity, self.bob, 'declined')
        stats = user_stats(self.bob)
        self.assertEqual((stats['activities_finished'], stats['history_total']), (0, 0))
        self.act_as(self.bob)
        self.assertEqual(self.client.get('/api/activities/history/').data['count'], 0)

    def test_cheater_does_not_win_quest(self):
        quest = self.make('quest', live_status=Activity.LiveStatus.COMPLETED)
        self.invite(quest, self.bob, distance_m=9000, suspicious=True)
        self.invite(quest, self.carol, distance_m=2000)
        self.assertEqual(user_stats(self.bob)['quest_wins'], 0)
        self.assertEqual(user_stats(self.carol)['quest_wins'], 1)

    def test_history_counts_all_participants(self):
        activity = self.make(live_status=Activity.LiveStatus.COMPLETED)
        self.invite(activity, self.bob)
        self.invite(activity, self.carol)
        self.act_as(self.bob)
        self.assertEqual(self.client.get('/api/activities/history/').data['results'][0]['participants_count'], 2)


class ZoneTests(LifecycleBase):
    def test_present_count_and_me_present(self):
        zone = self.make('zone')
        ZonePresence.objects.create(zone=zone, user=self.bob)
        ZonePresence.objects.create(zone=zone, user=self.carol)
        self.act_as(self.bob)
        data = self.client.get('/api/activities/zones/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data['zones'][0]
        self.assertEqual((data['present_count'], data['me_present']), (2, True))
