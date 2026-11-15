"""
Стосунки між поточним користувачем і рештою — друзі, блокування, запити.

Раніше кожен серіалізований користувач робив 4–5 окремих запитів до бази
(«чи друг?», «чи заблокований?», «чи є запит?»…). Тепер усе це читається
одним пакетом на HTTP-запит і кешується на об'єкті request.
"""
from django.db.models import Q

from .models import Block, FriendRequest, User

# Приблизна позиція для не-друзів: сітка ~200 м (0.002° широти ≈ 222 м)
APPROX_GRID_DEG = 0.002


class Relations:
    def __init__(self, user):
        self.user = user
        if not user or not user.is_authenticated:
            self.friend_ids = set()
            self.blocking_ids = set()
            self.blocked_by_ids = set()
            self.sent = {}
            self.received = {}
            return
        self.friend_ids = set(user.friends.values_list('pk', flat=True))
        self.blocking_ids = set(Block.objects.filter(blocker=user).values_list('blocked_id', flat=True))
        self.blocked_by_ids = set(Block.objects.filter(blocked=user).values_list('blocker_id', flat=True))
        self.sent = dict(FriendRequest.objects.filter(from_user=user).values_list('to_user_id', 'pk'))
        self.received = dict(FriendRequest.objects.filter(to_user=user).values_list('from_user_id', 'pk'))

    def is_self(self, other_id):
        return bool(self.user and self.user.pk == other_id)

    def is_friend(self, other_id):
        return other_id in self.friend_ids

    def any_block(self, other_id):
        """Блокування в будь-який бік — тоді ці двоє одне для одного не існують."""
        return other_id in self.blocking_ids or other_id in self.blocked_by_ids

    def friendship_status(self, other_id):
        if self.is_self(other_id):
            return 'none'
        if other_id in self.friend_ids:
            return 'friends'
        if other_id in self.sent:
            return 'request_sent'
        if other_id in self.received:
            return 'request_received'
        return 'none'

    def friend_request_id(self, other_id):
        if self.is_self(other_id):
            return None
        return self.sent.get(other_id) or self.received.get(other_id)

    def can_see_phone(self, owner):
        if self.is_self(owner.pk):
            return True
        if self.any_block(owner.pk):
            return False
        if owner.phone_visibility == User.PhoneVisibility.EVERYONE:
            return True
        if owner.phone_visibility == User.PhoneVisibility.FRIENDS:
            return self.is_friend(owner.pk)
        return False

    def sees_exact_location(self, owner):
        return (
            self.is_self(owner.pk)
            or self.is_friend(owner.pk)
            or owner.location_precision == User.LocationPrecision.EXACT
        )


def relations_for(request):
    """Relations поточного користувача, кешовані на час одного запиту."""
    if request is None:
        return Relations(None)
    cached = getattr(request, '_scalaris_relations', None)
    if cached is None:
        cached = Relations(getattr(request, 'user', None))
        request._scalaris_relations = cached
    return cached


def snap(value):
    """Прив'язати координату до сітки ~200 м — для приблизної позиції."""
    return round(round(value / APPROX_GRID_DEG) * APPROX_GRID_DEG, 6)


def visible_users_q(viewer):
    """Користувачі, яких viewer може бачити взагалі (без блокувань в обидва боки)."""
    rel = Relations(viewer)
    return ~Q(pk__in=rel.blocking_ids | rel.blocked_by_ids)


def blocked_between(a, b):
    return Block.objects.filter(Q(blocker=a, blocked=b) | Q(blocker=b, blocked=a)).exists()


def cut_ties(blocker, blocked):
    """Наслідки блокування: дружба, запити й спільні запрошення зникають."""
    from apps.activities.models import Invitation

    blocker.friends.remove(blocked)
    FriendRequest.objects.filter(
        Q(from_user=blocker, to_user=blocked) | Q(from_user=blocked, to_user=blocker)
    ).delete()
    Invitation.objects.filter(
        Q(from_user=blocker, to_user=blocked) | Q(from_user=blocked, to_user=blocker),
        status=Invitation.Status.PENDING,
    ).update(status=Invitation.Status.DECLINED)
