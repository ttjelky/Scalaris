"""Статистика для профілю: скільки разів виходив, кілометри, перемоги,
досвід і рівень, серія тижнів поспіль і досягнення."""
from collections import Counter
from datetime import timedelta
from math import floor, sqrt
from zoneinfo import ZoneInfo

from django.db.models import Count, F, Max, Q, Sum
from django.utils import timezone

from .models import Activity, Invitation, Kudos

KYIV = ZoneInfo('Europe/Kyiv')
PARTICIPATED = [Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT]


def _participated_finished(user):
    """Завершені активності, де людина була автором або учасником."""
    return Activity.objects.filter(
        Q(creator=user) | Q(invitations__to_user=user, invitations__status__in=PARTICIPATED),
        live_status=Activity.LiveStatus.COMPLETED,
    ).exclude(category=Activity.Category.ZONE).distinct()


def history_of(user):
    """Завершені й скасовані активності, де людина була автором або учасником.
    Фільтр — підзапитом, щоб annotate(Count('invitations')) рахував усіх учасників."""
    joined = Invitation.objects.filter(to_user=user, status__in=PARTICIPATED).values('activity_id')
    return Activity.objects.filter(
        Q(creator=user) | Q(pk__in=joined),
        live_status__in=[Activity.LiveStatus.COMPLETED, Activity.LiveStatus.CANCELLED],
    ).exclude(category=Activity.Category.ZONE)


def week_start(now=None):
    """Понеділок 00:00 за Києвом — початок поточного тижня."""
    local = (now or timezone.now()).astimezone(KYIV)
    monday = (local - timedelta(days=local.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return monday


def streak_weeks(user, now=None):
    """Скільки тижнів поспіль (до цього або минулого) людина завершувала хоч одну активність."""
    weeks = set()
    for started in _participated_finished(user).values_list('started_at', flat=True):
        local = started.astimezone(KYIV)
        weeks.add((local - timedelta(days=local.weekday())).date())
    current = week_start(now).date()
    if current not in weeks:
        current -= timedelta(days=7)  # цього тижня ще не встиг — серія не згоріла
    streak = 0
    while current in weeks:
        streak += 1
        current -= timedelta(days=7)
    return streak


def level_for(xp):
    level = floor(sqrt(xp / 100)) + 1
    return level, (level - 1) ** 2 * 100, level ** 2 * 100


BADGES = [
    # (id, назва, опис, показник зі статистики, скільки потрібно)
    ('first_gathering', 'Перший збір', 'Дійти до точки збору', 'gatherings_arrived', 1),
    ('first_cross', 'Перший крос', 'Пройти всі чекпоінти кросу', 'crosses_finished', 1),
    ('quest_10km', '10 км', 'Набрати 10 км у квестах', 'quest_km', 10),
    ('quest_win', 'Переможець', 'Виграти квест', 'quest_wins', 1),
    ('early_bird', 'Ранній птах', 'Активність до 8:00', 'early_starts', 1),
    ('host_5', 'Організатор', 'Провести 5 активностей', 'hosted_finished', 5),
    ('streak_4', 'Місяць у русі', '4 тижні поспіль', 'streak_weeks', 4),
    ('social_5', 'Своя компанія', '5 друзів', 'friends', 5),
    ('kudos_10', 'Душа компанії', 'Отримати 10 подяк', 'kudos_received', 10),
]


def user_stats(user):
    finished = Activity.LiveStatus.COMPLETED

    created = Activity.objects.filter(creator=user).exclude(category=Activity.Category.ZONE)
    joined = Invitation.objects.filter(
        to_user=user, status__in=PARTICIPATED,
    ).exclude(activity__creator=user)

    arrived = Invitation.objects.filter(to_user=user, status=Invitation.Status.ARRIVED).count()

    quest_invs = Invitation.objects.filter(
        to_user=user, activity__category=Activity.Category.QUEST, status__in=PARTICIPATED,
    )
    quest_km = (quest_invs.aggregate(total=Sum('distance_m'))['total'] or 0) / 1000

    # перемога в квесті: найбільше метрів серед ≥2 учасників завершеного квесту.
    # Хто відмовився, не суперник; хто їхав транспортом, не переможець.
    quest_wins = 0
    finished_quests = (
        # фільтр по учаснику — через підзапит: інакше JOIN обріже annotate
        # до одного запрошення самого користувача і n завжди буде 1
        Activity.objects.filter(
            category=Activity.Category.QUEST, live_status=finished,
            pk__in=quest_invs.filter(suspicious=False).values('activity_id'),
        )
        .annotate(
            n=Count('invitations', filter=Q(invitations__status__in=PARTICIPATED)),
            best=Max('invitations__distance_m', filter=Q(
                invitations__status__in=PARTICIPATED, invitations__suspicious=False,
            )),
        )
        .filter(n__gte=2)
    )
    for quest in finished_quests:
        mine = quest.invitations.filter(to_user=user).values_list('distance_m', flat=True).first() or 0
        if mine > 0 and mine >= quest.best:
            quest_wins += 1

    # крос чи полювання пройдено: зараховані всі чекпоінти
    completed = Counter()
    for inv in Invitation.objects.filter(
        to_user=user, activity__category__in=Activity.CHECKPOINT_CATEGORIES,
    ).annotate(
        category=F('activity__category'),
        passed=Count('passed_checkpoints', distinct=True), total=Count('activity__checkpoints', distinct=True),
    ):
        if inv.total and inv.passed >= inv.total:
            completed[inv.category] += 1

    finished_qs = _participated_finished(user)
    early = sum(1 for d in finished_qs.values_list('started_at', flat=True) if d.astimezone(KYIV).hour < 8)
    kudos_received = Kudos.objects.filter(to_user=user).count()

    stats = {
        'activities_created': created.count(),
        'activities_joined': joined.count(),
        'activities_finished': finished_qs.count(),
        'gatherings_arrived': arrived,
        'crosses_finished': completed[Activity.Category.CROSS],
        'hunts_finished': completed[Activity.Category.HUNT],
        'quest_km': round(quest_km, 2),
        'quest_wins': quest_wins,
        'friends': user.friends.count(),
        'history_total': history_of(user).count(),
        'hosted_finished': created.filter(live_status=finished).count(),
        'early_starts': early,
        'kudos_received': kudos_received,
        'streak_weeks': streak_weeks(user),
    }

    # досвід: участь, прибуття, фініш кросу чи полювання, кілометри, перемоги, подяки
    xp = (
        stats['activities_finished'] * 50
        + stats['gatherings_arrived'] * 20
        + (stats['crosses_finished'] + stats['hunts_finished']) * 100
        + int(stats['quest_km'] * 10)
        + stats['quest_wins'] * 30
        + kudos_received * 5
    )
    level, level_from, level_to = level_for(xp)
    stats.update({
        'xp': xp,
        'level': level,
        'level_from': level_from,
        'level_to': level_to,
        'badges': [
            {
                'id': bid, 'title': title, 'description': desc,
                'progress': min(stats[key], target), 'target': target, 'earned': stats[key] >= target,
            }
            for bid, title, desc, key, target in BADGES
        ],
    })
    return stats


def weekly_leaderboard(user, now=None):
    """Рейтинг тижня серед друзів (і мене): активності й кілометри з понеділка."""
    since = week_start(now)
    people = list(user.friends.all()) + [user]
    rows = []
    for person in people:
        finished = _participated_finished(person).filter(started_at__gte=since).count()
        km = (Invitation.objects.filter(
            to_user=person, activity__category=Activity.Category.QUEST, activity__started_at__gte=since,
        ).aggregate(total=Sum('distance_m'))['total'] or 0) / 1000
        rows.append({
            'id': person.pk,
            'username': person.username,
            'avatar': person.avatar.url if person.avatar else None,
            'is_me': person.pk == user.pk,
            'activities': finished,
            'km': round(km, 2),
            'score': round(finished * 10 + km * 5, 1),
        })
    rows.sort(key=lambda r: (-r['score'], r['username']))
    for place, row in enumerate(rows, 1):
        row['place'] = place
    return {'since': since.isoformat(), 'rows': rows}
