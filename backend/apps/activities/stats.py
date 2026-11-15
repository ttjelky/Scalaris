"""Статистика для профілю: скільки разів виходив, кілометри, перемоги."""
from django.db.models import Count, Max, Q, Sum

from .models import Activity, Invitation


def user_stats(user):
    done = [Activity.LiveStatus.COMPLETED, Activity.LiveStatus.CANCELLED]
    finished = Activity.LiveStatus.COMPLETED

    created = Activity.objects.filter(creator=user).exclude(category=Activity.Category.ZONE)
    joined = Invitation.objects.filter(
        to_user=user, status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT],
    ).exclude(activity__creator=user)

    arrived = Invitation.objects.filter(to_user=user, status=Invitation.Status.ARRIVED).count()

    quest_invs = Invitation.objects.filter(to_user=user, activity__category=Activity.Category.QUEST)
    quest_km = (quest_invs.aggregate(total=Sum('distance_m'))['total'] or 0) / 1000

    # перемога в квесті: найбільше метрів серед ≥2 учасників завершеного квесту
    quest_wins = 0
    finished_quests = (
        Activity.objects.filter(category=Activity.Category.QUEST, live_status=finished, invitations__to_user=user)
        .annotate(n=Count('invitations'), best=Max('invitations__distance_m'))
        .filter(n__gte=2)
    )
    for quest in finished_quests:
        mine = quest.invitations.filter(to_user=user).values_list('distance_m', flat=True).first() or 0
        if mine > 0 and mine >= quest.best:
            quest_wins += 1

    # крос пройдено: зараховані всі чекпоінти
    crosses_finished = 0
    for inv in Invitation.objects.filter(to_user=user, activity__category=Activity.Category.CROSS).annotate(
        passed=Count('passed_checkpoints', distinct=True), total=Count('activity__checkpoints', distinct=True),
    ):
        if inv.total and inv.passed >= inv.total:
            crosses_finished += 1

    return {
        'activities_created': created.count(),
        'activities_joined': joined.count(),
        'activities_finished': Activity.objects.filter(
            Q(creator=user) | Q(invitations__to_user=user), live_status=finished,
        ).exclude(category=Activity.Category.ZONE).distinct().count(),
        'gatherings_arrived': arrived,
        'crosses_finished': crosses_finished,
        'quest_km': round(quest_km, 2),
        'quest_wins': quest_wins,
        'friends': user.friends.count(),
        'history_total': Activity.objects.filter(
            Q(creator=user) | Q(invitations__to_user=user), live_status__in=done,
        ).exclude(category=Activity.Category.ZONE).distinct().count(),
    }
