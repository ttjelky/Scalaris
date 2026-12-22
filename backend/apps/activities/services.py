"""
Ігрова логіка, що спрацьовує від руху людей.

Кожне оновлення позиції (POST /activities/locations/) проходить через
`process_location()` — саме тут сервер, а не фронт, вирішує:
  • учасник збору дійшов до точки → статус «на місці», а коли дійшли всі — збір завершено;
  • учасник кросу зайшов у радіус наступного чекпоінту → чекпоінт зараховано
    (строго по порядку, тож «зрізати» маршрут не вийде);
  • учасник квесту пройшов ще N метрів → додаємо до його кілометражу.

`tick()` — усе, що залежить від часу: запуск запланованих активностей, нагадування
за 15 хв, згасання запрошень без відповіді, завершення кросів/квестів за часом.
Викликається ліниво з API і командою `python manage.py expire_activities` (cron).
"""
import logging
from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.users.models import User
from apps.users.notify import notify, refresh_count
from .models import Activity, Checkpoint, Invitation, ParticipantCheckpoint, ZonePresence

logger = logging.getLogger(__name__)

EARTH_RADIUS_M = 6_371_000

# Квест: крок, довший за цей за один пінг, вважаємо стрибком GPS або «телепортом»
MAX_STEP_M = 400
# ...і не рахуємо кроки, якщо між пінгами пройшло забагато часу (людина
# закрила застосунок і відкрила в іншому місці)
MAX_STEP_GAP = timedelta(minutes=3)
# дрібніші кроки — шум GPS на місці
MIN_STEP_M = 3

# Пройдений шлях для екрана фінішу: крок запису й стеля (≈15 км)
TRACK_STEP_M = 10
TRACK_MAX_POINTS = 1500

STALE_PENDING_AFTER = timedelta(hours=2)
INVITATION_TTL = timedelta(hours=2)
REMINDER_BEFORE = timedelta(minutes=15)
# Активність без ліміту часу, яку забули завершити, закриваємо самі: інакше
# вона назавжди лишиться «поточною» і не дасть створити нову
MAX_LIVE = timedelta(hours=24)
# Позиція, старша за це, не доводить, що людина зараз біля чекпоінта
MANUAL_PASS_FRESHNESS_MIN = 5

# Античит: швидше за ~25 км/год пішки й бігом не рухаються — це транспорт.
# Швидкість оцінюємо лише між пінгами, рознесеними хоча б на SPEED_MIN_GAP:
# на коротших інтервалах похибка GPS дає хибні «ривки».
MAX_SPEED_MPS = 7.0
SPEED_MIN_GAP = timedelta(seconds=5)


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
        if activity.is_time_over(now) and activity.complete():
            changed += 1

    forgotten = qs.filter(
        Q(activated_at__lt=now - MAX_LIVE) | Q(activated_at__isnull=True, started_at__lt=now - MAX_LIVE),
        live_status=Activity.LiveStatus.ACTIVE,
        duration_seconds__isnull=True,
    ).exclude(category=Activity.Category.ZONE)
    for activity in forgotten:
        if activity.complete():
            changed += 1

    changed += qs.filter(
        live_status=Activity.LiveStatus.PENDING,
        scheduled_at__isnull=True,
        started_at__lt=now - STALE_PENDING_AFTER,
    ).exclude(category=Activity.Category.ZONE).update(
        live_status=Activity.LiveStatus.CANCELLED,
        completed_at=now,
    )
    return changed


def start_scheduled(queryset=None, now=None):
    """Запланована активність, час якої настав, стає live; учасникам — push."""
    now = now or timezone.now()
    qs = queryset if queryset is not None else Activity.objects.all()
    started = 0
    for activity in qs.filter(live_status=Activity.LiveStatus.PENDING, scheduled_at__lte=now):
        # умова в UPDATE: cron і запит користувача можуть прийти сюди одночасно
        won = Activity.objects.filter(pk=activity.pk, live_status=Activity.LiveStatus.PENDING).update(
            live_status=Activity.LiveStatus.ACTIVE, activated_at=now,
        )
        if not won:
            continue
        broadcast_state(activity.pk)
        notify_people(activity, 'Почалося!', f'«{activity.title}» стартує зараз')
        started += 1
    return started


def send_reminders(now=None):
    """Нагадування за 15 хв до запланованого старту — один раз."""
    now = now or timezone.now()
    due = Activity.objects.filter(
        live_status=Activity.LiveStatus.PENDING,
        scheduled_at__gt=now,
        scheduled_at__lte=now + REMINDER_BEFORE,
        reminder_sent=False,
    )
    sent = 0
    for activity in due:
        won = Activity.objects.filter(pk=activity.pk, reminder_sent=False).update(reminder_sent=True)
        if not won:
            continue
        minutes = max(1, int((activity.scheduled_at - now).total_seconds() // 60))
        place = f' · {activity.place_name}' if activity.place_name else ''
        notify_people(activity, f'За {minutes} хв: {activity.title}', f'Час збиратися{place}')
        sent += 1
    return sent


def expire_invitations(now=None):
    """Запрошення без відповіді довше 2 годин — «не відповів(ла)».
    На заплановану активність можна відповісти аж до її старту (і ще 2 години)."""
    now = now or timezone.now()
    deadline = now - INVITATION_TTL
    stale = Invitation.objects.filter(
        Q(activity__scheduled_at__isnull=True) | Q(activity__scheduled_at__lt=deadline),
        status=Invitation.Status.PENDING, created_at__lt=deadline,
    )
    rows = list(stale.values_list('pk', 'to_user_id'))
    if not rows:
        return 0
    changed = Invitation.objects.filter(
        pk__in=[pk for pk, _ in rows], status=Invitation.Status.PENDING,
    ).update(status=Invitation.Status.EXPIRED, responded_at=now)
    for user in User.objects.filter(pk__in={user_id for _, user_id in rows}):
        refresh_count(user)
    return changed


def tick(now=None):
    """Усе, що залежить від часу. Безпечно викликати часто."""
    now = now or timezone.now()
    return {
        'started': start_scheduled(now=now),
        'reminders': send_reminders(now=now),
        'invitations_expired': expire_invitations(now=now),
        'finished': expire_activities(now=now),
    }


def broadcast_state(activity_id):
    """Відкриті вкладки учасників перечитають стан активності."""
    from api.consumers import notify_activity_state
    notify_activity_state(activity_id)


def notify_people(activity, title, body, exclude_creator=False):
    """Push автору й усім, хто прийняв запрошення."""
    ids = set(activity.invitations.filter(
        status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
    ).values_list('to_user_id', flat=True)) | {activity.creator_id}
    if exclude_creator:
        ids.discard(activity.creator_id)
    for user in User.objects.filter(pk__in=ids):
        notify(user, title, body, url='/home')


def cancel_activity(activity):
    """Скасувати активність і повідомити тих, хто збирався прийти."""
    if not activity.cancel():
        return False
    notify_people(activity, 'Скасовано', f'«{activity.title}» не відбудеться', exclude_creator=True)
    # запрошення без відповіді зникають зі сповіщень — оновлюємо лічильники
    waiting = activity.invitations.filter(status=Invitation.Status.PENDING).values('to_user_id')
    for user in User.objects.filter(pk__in=waiting):
        refresh_count(user)
    return True


def reached_checkpoint(invitation, point):
    """Чекпоінт, який можна зарахувати в цій точці, або None. У кросі це лише
    наступний за порядком, у полюванні — найближчий з іще не знайдених."""
    if invitation.activity.category == Activity.Category.HUNT:
        candidates = invitation.activity.checkpoints.exclude(passes__invitation=invitation)
    else:
        candidates = filter(None, [next_checkpoint(invitation)])
    within = [cp for cp in candidates if distance_m(point, cp.point) <= cp.radius_m]
    return min(within, key=lambda cp: distance_m(point, cp.point), default=None)


def pass_checkpoint(invitation, checkpoint, now=None):
    """Зарахувати чекпоінт (порядок і відстань перевіряє той, хто викликає).
    Повертає (зараховано щойно, це був фініш)."""
    now = now or timezone.now()
    _, created = ParticipantCheckpoint.objects.get_or_create(invitation=invitation, checkpoint=checkpoint)
    if not created:
        return False, False
    finished = next_checkpoint(invitation) is None and invitation.finished_at is None
    if finished:
        Invitation.objects.filter(pk=invitation.pk).update(finished_at=now)
        invitation.finished_at = now
    invitation._notify_participants()
    if finished:
        invitation.activity.maybe_complete()
    return True, finished


def _live_invitations(user):
    return (
        Invitation.objects.filter(
            to_user=user,
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
            activity__live_status=Activity.LiveStatus.ACTIVE,
        )
        .select_related('activity')
    )


def speed_mps(point, previous_point, previous_at, now):
    if previous_point is None or previous_at is None:
        return 0
    seconds = (now - previous_at).total_seconds()
    if seconds <= 0:
        return 0
    return distance_m(previous_point, point) / seconds


def process_location(user, point, previous_point=None, previous_at=None, now=None):
    """Застосувати новий пінг позиції до всіх live-активностей користувача.
    Повертає список подій (для логів і тестів): ('arrived', id), ('checkpoint', id),
    ('finished', id), ('distance', id, m), ('suspicious', id), ('zone', id)."""
    now = now or timezone.now()
    events = []
    too_fast = False
    if previous_at is not None and SPEED_MIN_GAP <= now - previous_at <= MAX_STEP_GAP:
        too_fast = speed_mps(point, previous_point, previous_at, now) > MAX_SPEED_MPS

    events.extend(_update_zone_presence(user, point))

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

        elif activity.category in Activity.CHECKPOINT_CATEGORIES:
            if too_fast and not invitation.suspicious:
                Invitation.objects.filter(pk=invitation.pk).update(suspicious=True)
                invitation.suspicious = True
                events.append(('suspicious', activity.pk))
            if invitation.finished_at is None:
                record_track(invitation, point)
            checkpoint = reached_checkpoint(invitation, point)
            if checkpoint:
                created, finished = pass_checkpoint(invitation, checkpoint, now)
                if created:
                    events.append(('checkpoint', checkpoint.pk))
                if finished:
                    events.append(('finished', activity.pk))

        elif activity.category == Activity.Category.QUEST:
            if too_fast:
                # у транспорті кілометри не рахуємо і позначаємо учасника
                if not invitation.suspicious:
                    Invitation.objects.filter(pk=invitation.pk).update(suspicious=True)
                    invitation.suspicious = True
                    invitation._notify_participants()
                events.append(('suspicious', activity.pk))
                continue
            record_track(invitation, point)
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


def record_track(invitation, point):
    """Дописати точку до пройденого шляху: не частіше, ніж кожні TRACK_STEP_M метрів."""
    with transaction.atomic():
        inv = Invitation.objects.select_for_update().only('pk', 'track').get(pk=invitation.pk)
        if len(inv.track) >= TRACK_MAX_POINTS:
            return
        if inv.track:
            lat, lng = inv.track[-1]
            if distance_m(Point(lng, lat, srid=4326), point) < TRACK_STEP_M:
                return
        inv.track.append([round(point.y, 5), round(point.x, 5)])
        inv.save(update_fields=['track'])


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


def _update_zone_presence(user, point):
    """Користувач усередині ігрової зони → відмічаємо присутність («зараз тут N»)."""
    events = []
    zones = Activity.objects.filter(
        category=Activity.Category.ZONE,
        live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
        point__distance_lte=(point, D(m=500)),
    )
    for zone in zones:
        if distance_m(point, zone.point) <= zone.geofence_radius_m:
            ZonePresence.objects.update_or_create(zone=zone, user=user, defaults={})
            events.append(('zone', zone.pk))
    return events


def next_checkpoint(invitation):
    """Перший непройдений за порядком чекпоінт; None — пройдено всі."""
    passed = invitation.passed_checkpoints.values_list('checkpoint_id', flat=True)
    return (
        Checkpoint.objects.filter(activity_id=invitation.activity_id)
        .exclude(pk__in=passed)
        .order_by('order')
        .first()
    )
