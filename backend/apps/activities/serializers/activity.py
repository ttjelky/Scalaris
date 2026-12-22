import secrets
from datetime import timedelta

from django.contrib.gis.geos import Point
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.users.models import User
from apps.users.serializers import UserPublicSerializer
from ..models import Activity, Checkpoint, Invitation, participant_payload
from ..services import broadcast_state, notify_people
from .checkpoint import CheckpointReadSerializer, CheckpointWriteSerializer
from .fields import LatitudeField, LongitudeField, avatar_url
from .invites import notify_friends_nearby, notify_invited, taken_spots, validate_invitees


class ActivitySerializer(serializers.ModelSerializer):
    """
    Створення/редагування/детальний перегляд однієї активності.
    """
    MAX_PARTICIPANTS = 8
    MAX_CHECKPOINTS = 30

    creator = UserPublicSerializer(read_only=True)
    latitude = LatitudeField(write_only=True)
    longitude = LongitudeField(write_only=True)
    description = serializers.CharField(required=False, allow_blank=True, max_length=1000)
    geofence_radius_m = serializers.IntegerField(required=False, min_value=10, max_value=500)
    participant_ids = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True),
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
        help_text='Список чекпоїнтів для кросу й полювання (category=cross, hunt).'
    )
    duration_seconds = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=30,
        max_value=86400,
        help_text='Тривалість кросу чи квесту в секундах (30с – 24год). '
                  'Крос без тривалості закінчується, коли фінішують усі.'
    )
    participants = serializers.SerializerMethodField()
    checkpoints = CheckpointReadSerializer(many=True, read_only=True)
    max_participants = serializers.IntegerField(required=False, min_value=1, max_value=20)
    join_requests = serializers.SerializerMethodField()

    def get_participants(self, obj):
        invitations = sorted(obj.invitations.all(), key=lambda inv: inv.created_at)
        member = self._is_member(obj)
        return [participant_payload(inv, with_distance=member) for inv in invitations]

    def _is_member(self, obj):
        """Чи бере поточний користувач участь (без запиту в базу на кожен рядок)."""
        request = self.context.get('request')
        if not request:
            return False
        return obj.creator_id == request.user.pk or any(
            inv.to_user_id == request.user.pk
            and inv.status in (Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED)
            for inv in obj.invitations.all()
        )

    class Meta:
        model = Activity
        fields = [
            'id', 'creator', 'title', 'description',
            'latitude', 'longitude', 'started_at', 'category', 'kind', 'created_at',
            'live_status', 'geofence_radius_m', 'activated_at', 'completed_at',
            'participant_ids', 'participants', 'checkpoints',
            'checkpoints_data', 'duration_seconds', 'is_friends_only',
            'scheduled_at', 'place_name', 'is_open', 'requires_approval',
            'max_participants', 'share_code', 'schedule', 'join_requests',
        ]
        read_only_fields = [
            'id', 'creator', 'created_at', 'started_at',
            'live_status', 'activated_at', 'completed_at', 'checkpoints', 'share_code',
        ]

    def get_join_requests(self, obj):
        """Заявки на приєднання — бачить лише автор."""
        request = self.context.get('request')
        if not request or obj.creator_id != request.user.pk:
            return []
        return [
            {'id': inv.to_user_id, 'username': inv.to_user.username,
             'avatar': avatar_url(inv.to_user)}
            for inv in obj.invitations.all() if inv.status == Invitation.Status.REQUESTED
        ]

    def validate_scheduled_at(self, value):
        if value is None:
            return value
        now = timezone.now()
        if value < now - timedelta(minutes=5):
            raise serializers.ValidationError('Цей час уже минув.')
        if value > now + timedelta(days=14):
            raise serializers.ValidationError('Плануй не далі ніж на два тижні вперед.')
        return value

    def validate_participant_ids(self, value):
        request = self.context['request']

        if request.user in value:
            raise serializers.ValidationError(
                "Не можна запросити самого себе — ви й так учасник як автор."
            )
        validate_invitees(request, value, None)

        # стільки дозволяє max_participants; точне число місць перевіряє validate()
        if len(value) > 20:
            raise serializers.ValidationError('Максимум 20 учасників на одну активність.')

        if len(set(u.pk for u in value)) != len(value):
            raise serializers.ValidationError(
                "У списку учасників є повтори."
            )

        return value

    def validate_max_participants(self, value):
        if self.instance is not None and value < taken_spots(self.instance):
            raise serializers.ValidationError('Уже зайнято більше місць.')
        return value

    def validate_checkpoints_data(self, value):
        if len(value) > self.MAX_CHECKPOINTS:
            raise serializers.ValidationError(f'Максимум {self.MAX_CHECKPOINTS} чекпоїнтів.')
        return value

    def validate(self, attrs):
        if self.instance is not None and not self.instance.is_live:
            raise serializers.ValidationError('Активність уже завершилась — змінити її не можна.')
        lat = attrs.get('latitude')
        lng = attrs.get('longitude')
        if (lat is None) != (lng is None):
            raise serializers.ValidationError(
                "Потрібно передати одночасно і latitude, і longitude або взагалі не передавати координати."
            )

        category = attrs.get('category')
        checkpoints_data = attrs.get('checkpoints_data')
        if category and category != Activity.Category.GATHERING and attrs.get('kind'):
            raise serializers.ValidationError({'kind': 'Вид є лише у збору.'})
        if category in Activity.CHECKPOINT_CATEGORIES:
            if not checkpoints_data or len(checkpoints_data) < 2:
                raise serializers.ValidationError(
                    {"checkpoints_data": "Потрібно мінімум 2 чекпоїнти."}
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
            # відкриту активність можна створити й без запрошень — люди приєднаються самі
            if not participants and not attrs.get('is_open'):
                raise serializers.ValidationError(
                    {"participant_ids": "Запроси хоча б одного учасника або зроби активність відкритою."}
                )
            limit = attrs.get('max_participants') or self.MAX_PARTICIPANTS
            if len(participants) > limit:
                raise serializers.ValidationError(
                    {"participant_ids": f"Запрошених більше, ніж місць ({limit})."}
                )

        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['latitude'] = instance.point.y
        data['longitude'] = instance.point.x
        # посилання-запрошення бачать лише учасники (інакше будь-хто міг би ним скористатися)
        if 'share_code' in data and not self._is_member(instance):
            data['share_code'] = None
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
        validated_data['share_code'] = secrets.token_urlsafe(6)[:8]

        scheduled_at = validated_data.get('scheduled_at')
        if scheduled_at and scheduled_at > now + timedelta(minutes=1):
            # запланована: поки чекає старту — pending, стартує в services.start_scheduled
            validated_data['started_at'] = scheduled_at
            validated_data['live_status'] = Activity.LiveStatus.PENDING
        else:
            validated_data['scheduled_at'] = None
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

        if activity.category in Activity.CHECKPOINT_CATEGORIES and checkpoints_data:
            Checkpoint.objects.bulk_create([
                Checkpoint(
                    activity=activity,
                    order=cp['order'],
                    point=Point(cp['longitude'], cp['latitude'], srid=4326),
                    radius_m=cp.get('radius_m', 30),
                    name=cp.get('name', ''),
                )
                for cp in checkpoints_data
            ])

        transaction.on_commit(lambda: notify_invited(activity, participants))
        if activity.category != Activity.Category.ZONE:
            transaction.on_commit(lambda: notify_friends_nearby(activity, participants))
        return activity

    def update(self, instance, validated_data):
        validated_data.pop('participant_ids', None)
        validated_data.pop('checkpoints_data', None)
        # тип активності після створення не змінюється — від нього залежить уся логіка
        validated_data.pop('category', None)
        if instance.category != Activity.Category.GATHERING:
            validated_data.pop('kind', None)

        changes = []
        lat = validated_data.pop('latitude', None)
        lng = validated_data.pop('longitude', None)
        if lat is not None and lng is not None:
            new_point = Point(lng, lat, srid=4326)
            if new_point.distance(instance.point) > 1e-6:
                changes.append('місце')
            instance.point = new_point
        if 'place_name' in validated_data and validated_data['place_name'] != instance.place_name:
            if 'місце' not in changes:
                changes.append('місце')

        new_time = validated_data.get('scheduled_at', instance.scheduled_at)
        if 'scheduled_at' in validated_data and new_time != instance.scheduled_at:
            if instance.live_status != Activity.LiveStatus.PENDING:
                raise serializers.ValidationError({'scheduled_at': 'Активність уже почалась — час не змінити.'})
            changes.append('час')
            instance.reminder_sent = False
            if new_time and new_time > timezone.now():
                instance.started_at = new_time
            else:
                # планування прибрали або час уже настав — починаємо зараз
                validated_data['scheduled_at'] = None
                instance.started_at = instance.activated_at = timezone.now()
                instance.live_status = Activity.LiveStatus.ACTIVE

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if changes and instance.category != Activity.Category.ZONE:
            what = ' і '.join(changes)
            notify_people(instance, f'Змінено {what}', f'«{instance.title}» — перевір деталі', exclude_creator=True)
            broadcast_state(instance.pk)
        return instance


class ActivityListSerializer(ActivitySerializer):
    """Для списку/пошуку поруч — додає відстань, якщо вона була проанотована у queryset"""
    distance_km = serializers.SerializerMethodField()

    class Meta(ActivitySerializer.Meta):
        fields = ActivitySerializer.Meta.fields + ['distance_km']

    def get_distance_km(self, obj):
        distance = getattr(obj, 'distance', None)
        return round(distance.km, 2) if distance is not None else None
