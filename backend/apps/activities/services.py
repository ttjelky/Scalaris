"""
Ігрова логіка, що спрацьовує від руху людей.

Кожне оновлення позиції (POST /activities/locations/) проходить через
`process_location()` — саме тут сервер, а не фронт, вирішує:
  • учасник збору дійшов до точки → статус «на місці», а коли дійшли всі — збір завершено;
  • учасник кросу зайшов у радіус наступного чекпоінту → чекпоінт зараховано
    (строго по порядку, тож «зрізати» маршрут не вийде);
  • учасник квесту пройшов ще N метрів → додаємо до його кілометражу.

`expire_activities()` завершує кроси й квести, у яких скінчився час, і скасовує
збори, які ніхто не прийняв за 2 години. Викликається ліниво з my-active /
process_location і вручну командою `python manage.py expire_activities`.
"""
from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

from django.db import transaction
from django.utils import timezone

from .models import Activity, Checkpoint, Invitation, ParticipantCheckpoint

EARTH_RADIUS_M = 6_371_000

# Квест: крок, довший за цей за один пінг, вважаємо стрибком GPS або «телепортом»
MAX_STEP_M = 400
# ...і не рахуємо кроки, якщо між пінгами пройшло забагато часу (людина
# закрила застосунок і відкрила в іншому місці)
MAX_STEP_GAP = timedelta(minutes=3)
# дрібніші кроки — шум GPS на місці
MIN_STEP_M = 3

STALE_PENDING_AFTER = timedelta(hours=2)


def distance_m(a, b):
    """Відстань між двома Point (lng/lat, SRID 4326) у метрах — haversine."""
    lng1, lat1, lng2, lat2 = map(radians, (a.x, a.y, b.x, b.y))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lng2 - lng1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(h))


def expire_activities(queryset=None, now=None):
    """Завершує прострочені кроси/квести й скасовує давні непідтверджені збори.
    Повертає кількість змінених активностей."""
    now = now or timezone.now()
    qs = queryset if queryset is not None else Activity.objects.all()
    changed = 0

    timed = qs.filter(
        live_status=Activity.LiveStatus.ACTIVE,
        category__in=Activity.TIMED_CATEGORIES,
        duration_seconds__isnull=False,
    )
    for activity in timed:
        if activity.is_time_over(now):
            activity.complete()
            changed += 1

    changed += qs.filter(
        live_status=Activity.LiveStatus.PENDING,
        started_at__lt=now - STALE_PENDING_AFTER,
    ).exclude(category=Activity.Category.ZONE).update(
        live_status=Activity.LiveStatus.CANCELLED,
        completed_at=now,
    )
    return changed


def _live_invitations(user):
    return (
        Invitation.objects.filter(
            to_user=user,
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            activity__live_status=Activity.LiveStatus.ACTIVE,
        )
        .select_related('activity')
    )


def process_location(user, point, previous_point=None, previous_at=None, now=None):
    """Застосувати новий пінг позиції до всіх live-активностей користувача.
    Повертає список подій (для логів і тестів): ('arrived', id), ('checkpoint', id), ('distance', id, m)."""
    now = now or timezone.now()
    events = []

    for invitation in _live_invitations(user):
        activity = invitation.activity

        if activity.is_time_over(now):
            activity.complete()
            continue

        if activity.category == Activity.Category.GATHERING:
            if invitation.status == Invitation.Status.ACCEPTED and \
                    distance_m(point, activity.point) <= activity.geofence_radius_m:
                invitation.mark_arrived()
                events.append(('arrived', activity.pk))

        elif activity.category == Activity.Category.CROSS:
            checkpoint = next_checkpoint(invitation)
            if checkpoint and distance_m(point, checkpoint.point) <= checkpoint.radius_m:
                _, created = ParticipantCheckpoint.objects.get_or_create(
                    invitation=invitation, checkpoint=checkpoint,
                )
                if created:
                    events.append(('checkpoint', checkpoint.pk))
                    invitation._notify_participants()

        elif activity.category == Activity.Category.QUEST:
            step = _counted_step(point, previous_point, previous_at, now, since=activity.activated_at)
            if step:
                with transaction.atomic():
                    inv = Invitation.objects.select_for_update().get(pk=invitation.pk)
                    inv.distance_m += step
                    inv.save(update_fields=['distance_m'])
                events.append(('distance', activity.pk, step))
                invitation.refresh_from_db(fields=['distance_m'])
                invitation._notify_participants()

    return events


def _counted_step(point, previous_point, previous_at, now, since=None):
    if previous_point is None or previous_at is None:
        return 0
    if since and previous_at < since:
        # попередній пінг був ще до старту квесту
        return 0
    if now - previous_at > MAX_STEP_GAP:
        return 0
    step = distance_m(previous_point, point)
    if step < MIN_STEP_M or step > MAX_STEP_M:
        return 0
    return step


def next_checkpoint(invitation):
    """Перший непройдений чекпоінт кросу — лише його можна зарахувати."""
    passed = invitation.passed_checkpoints.values_list('checkpoint_id', flat=True)
    return (
        Checkpoint.objects.filter(activity_id=invitation.activity_id)
        .exclude(pk__in=passed)
        .order_by('order')
        .first()
    )
