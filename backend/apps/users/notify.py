"""
Сповіщення: лічильник на кнопці меню (WebSocket) + push на пристрої.

Одне місце, де рахується «скільки непрочитаних»: вхідні запити в друзі й
запрошення на ще живі активності (без заблокованих). Раніше ця формула
копіювалась у п'ять місць і рахувала запрошення на давно скасовані збори.
"""
from django.db.models import Q


def pending_friend_requests(user):
    from .models import FriendRequest
    from .privacy import Relations

    rel = Relations(user)
    return FriendRequest.objects.filter(to_user=user).exclude(
        from_user_id__in=rel.blocking_ids | rel.blocked_by_ids
    )


def pending_invitations(user):
    from apps.activities.models import Activity, Invitation
    from .privacy import Relations

    rel = Relations(user)
    return Invitation.objects.filter(
        to_user=user,
        status=Invitation.Status.PENDING,
        activity__live_status__in=[Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING],
    ).exclude(Q(from_user_id__in=rel.blocking_ids | rel.blocked_by_ids))


def pending_count(user):
    return pending_friend_requests(user).count() + pending_invitations(user).count()


def refresh_count(user):
    """Оновити лічильник у відкритих вкладках користувача."""
    try:
        from api.consumers import notify_user
        notify_user(user.pk, pending_count(user))
    except Exception:
        pass


def notify(user, title, body, url='/notifications'):
    """Нова подія для користувача: лічильник + push (якщо налаштовано)."""
    refresh_count(user)
    try:
        from .push import send_push
        send_push(user, title, body, url=url)
    except Exception:
        pass
