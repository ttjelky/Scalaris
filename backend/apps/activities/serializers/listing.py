"""Короткі подання активності: відкриті на карті та рядок історії."""
from rest_framework import serializers

from ..models import Activity
from ..results import DONE
from .fields import avatar_url
from .invites import taken_spots


class OpenActivitySerializer(serializers.ModelSerializer):
    """Відкрита активність на карті: що, де, коли, скільки місць і мій статус."""
    creator = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    participants_count = serializers.SerializerMethodField()
    spots_left = serializers.SerializerMethodField()
    distance_m = serializers.SerializerMethodField()
    my_status = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            'id', 'title', 'description', 'category', 'kind', 'place_name', 'latitude', 'longitude',
            'scheduled_at', 'started_at', 'live_status', 'duration_seconds', 'requires_approval',
            'max_participants', 'participants_count', 'spots_left', 'distance_m', 'my_status', 'creator',
        ]

    def get_creator(self, obj):
        return {'id': obj.creator_id, 'username': obj.creator.username,
                'avatar': avatar_url(obj.creator)}

    def get_latitude(self, obj):
        return obj.point.y

    def get_longitude(self, obj):
        return obj.point.x

    def get_participants_count(self, obj):
        return taken_spots(obj)

    def get_spots_left(self, obj):
        return max(0, obj.max_participants - taken_spots(obj))

    def get_distance_m(self, obj):
        distance = getattr(obj, 'distance', None)
        return round(distance.m) if distance is not None else None

    def get_my_status(self, obj):
        request = self.context.get('request')
        if not request:
            return None
        if obj.creator_id == request.user.pk:
            return 'creator'
        inv = next((i for i in obj.invitations.all() if i.to_user_id == request.user.pk), None)
        return inv.status if inv else None


class ActivityHistorySerializer(serializers.ModelSerializer):
    """Рядок історії: що, коли, з ким, чим закінчилось і мій результат."""
    creator = serializers.SerializerMethodField()
    participants_count = serializers.IntegerField(read_only=True)
    my_result = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            'id', 'title', 'category', 'kind', 'live_status', 'started_at', 'completed_at',
            'duration_seconds', 'creator', 'participants_count', 'my_result',
        ]

    def get_creator(self, obj):
        return {'id': obj.creator_id, 'username': obj.creator.username}

    def get_my_result(self, obj):
        user = self.context['request'].user
        inv = obj.invitations.filter(to_user=user).first()
        if inv is None:
            return None
        result = {'status': inv.status}
        if obj.category == Activity.Category.QUEST:
            # той самий порядок, що й на екрані результатів
            ranking = list(
                obj.invitations.filter(status__in=DONE)
                .order_by('suspicious', '-distance_m').values_list('to_user_id', flat=True)
            )
            result['distance_km'] = round(inv.distance_m / 1000, 2)
            result['place'] = ranking.index(user.pk) + 1 if user.pk in ranking else None
        if obj.category in Activity.CHECKPOINT_CATEGORIES:
            result['checkpoints_passed'] = inv.passed_checkpoints.count()
            result['checkpoints_total'] = obj.checkpoints.count()
        return result
