"""Кого й скільки можна запросити, розсилка запрошень і підрахунок місць."""
from datetime import timedelta

from django.contrib.gis.measure import D
from django.utils import timezone
from rest_framework import serializers

from apps.users.models import User
from apps.users.notify import notify
from apps.users.privacy import relations_for
from ..models import Activity, Invitation, Location

# Кого можна запросити: друга — завжди, незнайомця — лише якщо він був
# поруч з точкою активності (≤ INVITE_RADIUS_KM) протягом останньої доби.
# Без цього правила будь-хто міг розсилати запрошення всім користувачам.
INVITE_RADIUS_KM = 10
INVITE_FRESHNESS = timedelta(hours=24)

# «Друг почав … поруч» — кому це цікаво
FRIENDS_NEARBY_KM = 5

CATEGORY_LABELS = {
    Activity.Category.GATHERING: 'збір',
    Activity.Category.CROSS: 'крос',
    Activity.Category.QUEST: 'квест',
    Activity.Category.HUNT: 'полювання',
}


def validate_invitees(request, users, point):
    """Перевіряє список запрошених; повертає його або кидає ValidationError."""
    rel = relations_for(request)
    blocked = [u.username for u in users if rel.any_block(u.pk)]
    if blocked:
        raise serializers.ValidationError('Не можна запросити: ' + ', '.join(blocked) + '.')

    strangers = [u for u in users if not rel.is_friend(u.pk)]
    if strangers and point is not None:
        nearby_ids = set(
            Location.objects.filter(
                user__in=strangers,
                updated_at__gte=timezone.now() - INVITE_FRESHNESS,
                point__distance_lte=(point, D(km=INVITE_RADIUS_KM)),
            ).values_list('user_id', flat=True)
        )
        far = [u.username for u in strangers if u.pk not in nearby_ids]
        if far:
            raise serializers.ValidationError(
                'Запрошувати можна друзів або людей поруч. Далеко: ' + ', '.join(far) + '.'
            )
    return users


def notify_friends_nearby(activity, already_invited):
    """Push друзям поруч, які дали згоду: «Друг почав крос поруч — приєднатись?»"""
    if not activity.is_open:
        return  # до закритої без запрошення не приєднатися — не дражнимо
    creator = activity.creator
    invited_ids = {u.pk for u in already_invited}
    friends = creator.friends.filter(
        notify_friends_nearby=True,
        location__updated_at__gte=timezone.now() - timedelta(minutes=30),
        location__point__distance_lte=(activity.point, D(km=FRIENDS_NEARBY_KM)),
    ).exclude(pk__in=invited_ids)
    label = CATEGORY_LABELS.get(activity.category, 'активність')
    for friend in friends:
        notify(friend, f'{creator.username} почав(ла) {label} поруч', f'«{activity.title}» — приєднатись?')


def notify_invited(activity, users):
    label = CATEGORY_LABELS.get(activity.category, 'активність')
    for user in users:
        notify(user, f'Запрошення на {label}', f'{activity.creator.username}: «{activity.title}»')


class InviteMoreSerializer(serializers.Serializer):
    """Дозапросити людей у вже створену активність."""
    participant_ids = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True), many=True, allow_empty=False,
    )

    def validate_participant_ids(self, value):
        activity = self.context['activity']
        request = self.context['request']
        already = set(activity.invitations.values_list('to_user_id', flat=True)) | {activity.creator_id}
        fresh = [u for u in value if u.pk not in already]
        if not fresh:
            raise serializers.ValidationError('Усі ці люди вже запрошені.')
        total = taken_spots(activity) + len(fresh)
        if total > activity.max_participants:
            raise serializers.ValidationError(f'Максимум {activity.max_participants} учасників.')
        validate_invitees(request, fresh, activity.point)
        return fresh

    def save(self):
        activity = self.context['activity']
        users = self.validated_data['participant_ids']
        Invitation.objects.bulk_create([
            Invitation(from_user=activity.creator, to_user=u, activity=activity) for u in users
        ])
        notify_invited(activity, users)
        for inv in activity.invitations.filter(to_user__in=users).select_related('to_user', 'activity'):
            inv._notify_participants()
        return users


# Хто займає місце: ті, хто йде, і ті, хто ще думає. Заявка на приєднання місця
# не займає — інакше кілька заявок закрили б активність для всіх.
OCCUPIES_SPOT = (Invitation.Status.PENDING, Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED)


def taken_spots(activity):
    """Скільки місць зайнято (без автора). Рахує в пам'яті, щоб працював prefetch."""
    return sum(
        1 for inv in activity.invitations.all()
        if inv.to_user_id != activity.creator_id and inv.status in OCCUPIES_SPOT
    )
