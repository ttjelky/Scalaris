"""«Полювання» на місця, види зборів і названі чекпоінти."""
from datetime import timedelta

from django.utils import timezone

from ..models import Activity, Checkpoint, Invitation
from ..services import process_location
from ..stats import user_stats
from .base import BaseActivityTestCase, KYIV_LAT, KYIV_LNG, make_point

URL = '/api/activities/'
PLACES = [
    {'latitude': 50.4501, 'longitude': 30.5234, 'order': 1, 'radius_m': 60, 'name': 'Кав’ярня'},
    {'latitude': 50.4530, 'longitude': 30.5260, 'order': 2, 'radius_m': 60, 'name': 'Музей'},
    {'latitude': 50.4560, 'longitude': 30.5290, 'order': 3, 'radius_m': 60},
]


class HuntTests(BaseActivityTestCase):
    def setUp(self):
        super().setUp()
        self.ann = self.create_user('ann')
        self.bob = self.create_user('bob')
        self.login('ann')

    def _create(self, **extra):
        return self.client.post(URL, {
            'title': 'Полювання', 'category': 'hunt', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG,
            'is_open': True, 'duration_seconds': 3600, 'checkpoints_data': PLACES, **extra,
        }, format='json')

    def _hunt(self):
        response = self._create()
        self.assertEqual(response.status_code, 201, response.data)
        return Activity.objects.get(pk=response.data['id']), response.data

    def _walk_to(self, user, index):
        place = PLACES[index]
        return process_location(user, make_point(place['latitude'], place['longitude']))

    def test_places_keep_their_names(self):
        _, data = self._hunt()
        self.assertEqual([c['name'] for c in data['checkpoints']], ['Кав’ярня', 'Музей', ''])

    def test_needs_two_places(self):
        self.assertEqual(self._create(checkpoints_data=PLACES[:1]).status_code, 400)

    def test_places_count_in_any_order_and_last_one_finishes(self):
        hunt, _ = self._hunt()
        ids = list(hunt.checkpoints.values_list('pk', flat=True))
        self.assertEqual(self._walk_to(self.ann, 2), [('checkpoint', ids[2])])
        self.assertEqual(self._walk_to(self.ann, 2), [])  # двічі не зараховуємо
        self.assertEqual(self._walk_to(self.ann, 0), [('checkpoint', ids[0])])
        self.assertEqual(self._walk_to(self.ann, 1), [('checkpoint', ids[1]), ('finished', hunt.pk)])
        hunt.refresh_from_db()
        self.assertEqual(hunt.live_status, Activity.LiveStatus.COMPLETED)

    def test_overlapping_places_are_found_one_by_one(self):
        hunt, _ = self._hunt()
        near = Checkpoint.objects.create(activity=hunt, order=4, point=make_point(50.4502, 30.5234), radius_m=60)
        first = self._walk_to(self.ann, 0)
        self.assertNotEqual(first, [('checkpoint', near.pk)])
        self.assertEqual(self._walk_to(self.ann, 0), [('checkpoint', near.pk)])

    def test_someone_elses_find_does_not_count_for_me(self):
        hunt, _ = self._hunt()
        Invitation.objects.create(from_user=self.ann, to_user=self.bob, activity=hunt, status='accepted')
        self._walk_to(self.ann, 0)
        self.assertEqual(len(self._walk_to(self.bob, 0)), 1)

    def test_manual_pass_skips_order_in_hunt_only(self):
        hunt, data = self._hunt()
        self.client.post(f'{URL}update-location/', {'latitude': 50.40, 'longitude': 30.40}, format='json')
        url = f"{URL}{hunt.pk}/checkpoints/{data['checkpoints'][2]['id']}/pass/"
        response = self.client.post(url)
        self.assertEqual(response.status_code, 400)
        self.assertIn('не дійшов', response.data['detail'])  # далеко, а не «спершу попередні»

    def test_cross_still_requires_order(self):
        response = self._create(category='cross')
        cross = Activity.objects.get(pk=response.data['id'])
        self.assertEqual(self._walk_to(self.ann, 2), [])
        self.assertEqual(self._walk_to(self.ann, 0), [('checkpoint', cross.checkpoints.first().pk)])

    def test_time_runs_out(self):
        hunt, _ = self._hunt()
        Activity.objects.filter(pk=hunt.pk).update(activated_at=timezone.now() - timedelta(hours=2))
        self._walk_to(self.ann, 0)
        hunt.refresh_from_db()
        self.assertEqual(hunt.live_status, Activity.LiveStatus.COMPLETED)

    def test_results_and_stats(self):
        hunt, _ = self._hunt()
        Invitation.objects.create(from_user=self.ann, to_user=self.bob, activity=hunt, status='accepted')
        self._walk_to(self.bob, 1)
        for i in (1, 0, 2):
            self._walk_to(self.ann, i)
        rows = self.client.get(f'{URL}{hunt.pk}/results/').data['participants']
        self.assertEqual([(r['username'], r['checkpoints_passed']) for r in rows], [('ann', 3), ('bob', 1)])
        stats = user_stats(self.ann)
        self.assertEqual((stats['hunts_finished'], stats['crosses_finished']), (1, 0))


class KindTests(BaseActivityTestCase):
    def setUp(self):
        super().setUp()
        self.create_user('ann')
        self.login('ann')

    def _create(self, **data):
        return self.client.post(URL, {
            'title': 'Кава', 'latitude': KYIV_LAT, 'longitude': KYIV_LNG, 'is_open': True, **data,
        }, format='json')

    def test_gathering_keeps_its_kind(self):
        response = self._create(category='gathering', kind='coffee', place_name='Кав’ярня')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['kind'], 'coffee')
        nearby = self.client.get(f'{URL}open/nearby/', {'lat': KYIV_LAT, 'lng': KYIV_LNG}).data
        self.assertEqual(nearby[0]['kind'], 'coffee')

    def test_kind_is_optional_and_checked(self):
        self.assertEqual(self._create(category='gathering').data['kind'], '')
        self.assertEqual(self._create(category='gathering', kind='sleep').status_code, 400)

    def test_only_gatherings_have_a_kind(self):
        response = self._create(category='quest', kind='coffee', duration_seconds=600)
        self.assertEqual(response.status_code, 400)
        self.assertIn('kind', response.data)
