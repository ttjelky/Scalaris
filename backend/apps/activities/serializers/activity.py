from datetime import timedelta

from django.contrib.gis.geos import Point
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.users.models import User
from apps.users.serializers import UserPublicSerializer
from apps.users.notify import notify
from apps.users.privacy import relations_for
from ..models import Activity, ActivityMessage, Checkpoint, Invitation, Location, participant_payload

# Кого можна запросити: друга — завжди, незнайомця — лише якщо він був
# поруч з точкою активності (≤ INVITE_RADIUS_KM) протягом останньої доби.
# Без цього правила будь-хто міг розсилати запрошення всім користувачам.
INVITE_RADIUS_KM = 10
INVITE_FRESHNESS = timedelta(hours=24)

CATEGORY_LABELS = {
    Activity.Category.GATHERING: 'збір',
    Activity.Category.CROSS: 'крос',
    Activity.Category.QUEST: 'квест',
}


def validate_invitees(request, users, point):
    """Перевіряє список запрошених; повертає його або кидає ValidationError."""
    rel = relations_for(request)
    blocked = [u.username for u in users if rel.any_block(u.pk)]
    if blocked:
        raise serializers.ValidationError('Не можна запросити: ' + ', '.join(blocked) + '.')

    strangers = [u for u in users if not rel.is_friend(u.pk)]
    if strangers and point is not None:
        from django.contrib.gis.measure import D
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


def notify_invited(activity, users):
    label = CATEGORY_LABELS.get(activity.category, 'активність')
    for user in users:
        notify(user, f'Запрошення на {label}', f'{activity.creator.username}: «{activity.title}»')


class CheckpointWriteSerializer(serializers.Serializer):
    """Один чекпоїнт при створенні кросу."""
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    order = serializers.IntegerField(min_value=1)
    radius_m = serializers.IntegerField(min_value=5, max_value=200, default=30)


class CheckpointReadSerializer(serializers.ModelSerializer):
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()

    class Meta:
        model = Checkpoint
        fields = ['id', 'order', 'latitude', 'longitude', 'radius_m']

    def get_latitude(self, obj):
        return obj.point.y

    def get_longitude(self, obj):
        return obj.point.x


class ActivitySerializer(serializers.ModelSerializer):
    """
    Створення/редагування/детальний перегляд однієї активності.
    """
    MAX_PARTICIPANTS = 8

    creator = UserPublicSerializer(read_only=True)
    latitude = serializers.FloatField(write_only=True)
    longitude = serializers.FloatField(write_only=True)
    participant_ids = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        many=True,
        write_only=True,
        required=False,
        allow_empty=True,
        help_text='Список id користувачів, яких запрошуємо. Максимум 8.'
    )
    checkpoints_data = CheckpointWriteSerializer(
        many=True,
        write_only=True,
        required=False,
        help_text='Список чекпоїнтів для кросу (category=cross).'
    )
    duration_seconds = serializers.IntegerField(
        required=False,
        min_value=30,
        max_value=86400,
        help_text='Тривалість кросу в секундах (30с – 24год).'
    )
    participants = serializers.SerializerMethodField()
    checkpoints = CheckpointReadSerializer(many=True, read_only=True)

    def get_participants(self, obj):
        invitations = sorted(obj.invitations.all(), key=lambda inv: inv.created_at)
        return [participant_payload(inv) for inv in invitations]

    class Meta:
        model = Activity
        fields = [
            'id', 'creator', 'title', 'description',
            'latitude', 'longitude', 'started_at', 'category', 'created_at',
            'live_status', 'geofence_radius_m', 'activated_at', 'completed_at',
            'participant_ids', 'participants', 'checkpoints',
            'checkpoints_data', 'duration_seconds', 'is_friends_only',
        ]
        read_only_fields = [
            'id', 'creator', 'created_at', 'started_at',
            'live_status', 'activated_at', 'completed_at', 'checkpoints',
        ]

    def validate_latitude(self, value):
        if not -90.0 <= value <= 90.0:
            raise serializers.ValidationError("Широта повинна бути в діапазоні від -90 до 90.")
        return value

    def validate_longitude(self, value):
        if not -180.0 <= value <= 180.0:
            raise serializers.ValidationError("Довгота повинна бути в діапазоні від -180 до 180.")
        return value

    def validate_participant_ids(self, value):
        request = self.context['request']

        if request.user in value:
            raise serializers.ValidationError(
                "Не можна запросити самого себе — ви й так учасник як автор."
            )
        validate_invitees(request, value, None)

        if len(value) > self.MAX_PARTICIPANTS:
            raise serializers.ValidationError(
                f"Максимум {self.MAX_PARTICIPANTS} учасників на одну активність."
            )

        if len(set(u.pk for u in value)) != len(value):
            raise serializers.ValidationError(
                "У списку учасників є повтори."
            )

        return value

    def validate(self, attrs):
        lat = attrs.get('latitude')
        lng = attrs.get('longitude')
        if (lat is None) != (lng is None):
            raise serializers.ValidationError(
                "Потрібно передати одночасно і latitude, і longitude або взагалі не передавати координати."
            )

        category = attrs.get('category')
        checkpoints_data = attrs.get('checkpoints_data')
        if category == Activity.Category.CROSS:
            if not checkpoints_data or len(checkpoints_data) < 2:
                raise serializers.ValidationError(
                    {"checkpoints_data": "Для кросу потрібно мінімум 2 чекпоїнти."}
                )
            duration = attrs.get('duration_seconds')
            if duration is None:
                raise serializers.ValidationError(
                    {"duration_seconds": "Для кросу тривалість обов'язкова."}
                )
            if duration < 30:
                raise serializers.ValidationError(
                    {"duration_seconds": "Мінімальна тривалість — 30 секунд."}
                )
            orders = [cp['order'] for cp in checkpoints_data]
            if sorted(orders) != list(range(1, len(orders) + 1)):
                raise serializers.ValidationError(
                    {"checkpoints_data": "Порядок чекпоїнтів має бути послідовним: 1, 2, 3 …"}
                )

        if category == Activity.Category.ZONE:
            participants = attrs.get('participant_ids', [])
            if participants:
                raise serializers.ValidationError(
                    {"participant_ids": "У ігрову зону не можна запрошувати учасників — оберіть видимість (is_friends_only) замість цього."}
                )

        if category and category != Activity.Category.ZONE and lat is not None:
            validate_invitees(
                self.context['request'], attrs.get('participant_ids', []), Point(lng, lat, srid=4326),
            )

        if category and category != Activity.Category.ZONE:
            participants = attrs.get('participant_ids', [])
            if not participants:
                raise serializers.ValidationError(
                    {"participant_ids": "Потрібно запросити хоча б одного учасника."}
                )
            if len(participants) > self.MAX_PARTICIPANTS:
                raise serializers.ValidationError(
                    {"participant_ids": f"Максимум {self.MAX_PARTICIPANTS} учасників на одну активність."}
                )

        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['latitude'] = instance.point.y
        data['longitude'] = instance.point.x
        return data

    @transaction.atomic
    def create(self, validated_data):
        lat = validated_data.pop('latitude')
        lng = validated_data.pop('longitude')
        participants = validated_data.pop('participant_ids', [])
        checkpoints_data = validated_data.pop('checkpoints_data', [])

        now = timezone.now()
        validated_data['point'] = Point(lng, lat, srid=4326)
        validated_data['creator'] = self.context['request'].user
        validated_data['started_at'] = now
        validated_data['live_status'] = Activity.LiveStatus.ACTIVE
        validated_data['activated_at'] = now

        activity = Activity.objects.create(**validated_data)

        Invitation.objects.bulk_create([
            Invitation(
                from_user=activity.creator,
                to_user=user,
                activity=activity,
            )
            for user in participants
        ])
        if activity.category in Activity.TIMED_CATEGORIES:
            # у кросі й квесті автор теж біжить — йому потрібен свій прогрес
            Invitation.objects.create(
                from_user=activity.creator, to_user=activity.creator, activity=activity,
                status=Invitation.Status.ACCEPTED, responded_at=now,
            )

        if activity.category == Activity.Category.CROSS and checkpoints_data:
            Checkpoint.objects.bulk_create([
                Checkpoint(
                    activity=activity,
                    order=cp['order'],
                    point=Point(cp['longitude'], cp['latitude'], srid=4326),
                    radius_m=cp.get('radius_m', 30),
                )
                for cp in checkpoints_data
            ])

        transaction.on_commit(lambda: notify_invited(activity, participants))
        return activity

    def update(self, instance, validated_data):
        validated_data.pop('participant_ids', None)
        validated_data.pop('checkpoints_data', None)
        # тип активності після створення не змінюється — від нього залежить уся логіка
        validated_data.pop('category', None)

        lat = validated_data.pop('latitude', None)
        lng = validated_data.pop('longitude', None)
        if lat is not None and lng is not None:
            instance.point = Point(lng, lat, srid=4326)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


class ActivityListSerializer(ActivitySerializer):
    """Для списку/пошуку поруч — додає відстань, якщо вона була проанотована у queryset"""
    distance_km = serializers.SerializerMethodField()

    class Meta(ActivitySerializer.Meta):
        fields = ActivitySerializer.Meta.fields + ['distance_km']

    def get_distance_km(self, obj):
        distance = getattr(obj, 'distance', None)
        return round(distance.km, 2) if distance is not None else None


class InviteMoreSerializer(serializers.Serializer):
    """Дозапросити людей у вже створену активність."""
    participant_ids = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(is_active=True), many=True)

    def validate_participant_ids(self, value):
        activity = self.context['activity']
        request = self.context['request']
        already = set(activity.invitations.values_list('to_user_id', flat=True)) | {activity.creator_id}
        fresh = [u for u in value if u.pk not in already]
        if not fresh:
            raise serializers.ValidationError('Усі ці люди вже запрошені.')
        total = activity.invitations.exclude(to_user_id=activity.creator_id).count() + len(fresh)
        if total > ActivitySerializer.MAX_PARTICIPANTS:
            raise serializers.ValidationError(f'Максимум {ActivitySerializer.MAX_PARTICIPANTS} учасників.')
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


class ActivityMessageSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()

    class Meta:
        model = ActivityMessage
        fields = ['id', 'author', 'text', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']

    def get_author(self, obj):
        return {
            'id': obj.author_id,
            'username': obj.author.username,
            'avatar': obj.author.avatar.url if obj.author.avatar else None,
        }

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Порожнє повідомлення.')
        return value


class ActivityHistorySerializer(serializers.ModelSerializer):
    """Рядок історії: що, коли, з ким, чим закінчилось і мій результат."""
    creator = serializers.SerializerMethodField()
    participants_count = serializers.IntegerField(read_only=True)
    my_result = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            'id', 'title', 'category', 'live_status', 'started_at', 'completed_at',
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
            ranking = list(obj.invitations.order_by('-distance_m').values_list('to_user_id', flat=True))
            result['distance_km'] = round(inv.distance_m / 1000, 2)
            result['place'] = ranking.index(user.pk) + 1 if user.pk in ranking else None
        if obj.category == Activity.Category.CROSS:
            result['checkpoints_passed'] = inv.passed_checkpoints.count()
            result['checkpoints_total'] = obj.checkpoints.count()
        return result
