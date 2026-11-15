import secrets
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


FRIENDS_NEARBY_KM = 5


def notify_friends_nearby(activity, already_invited):
    """Push друзям поруч, які дали згоду: «Друг почав крос поруч — приєднатись?»"""
    from django.contrib.gis.measure import D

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
    max_participants = serializers.IntegerField(required=False, min_value=1, max_value=20)
    join_requests = serializers.SerializerMethodField()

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
             'avatar': inv.to_user.avatar.url if inv.to_user.avatar else None}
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
            if len(participants) > self.MAX_PARTICIPANTS:
                raise serializers.ValidationError(
                    {"participant_ids": f"Максимум {self.MAX_PARTICIPANTS} учасників на одну активність."}
                )

        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['latitude'] = instance.point.y
        data['longitude'] = instance.point.x
        request = self.context.get('request')
        # посилання-запрошення бачать лише учасники (інакше будь-хто міг би ним скористатися)
        if 'share_code' in data and (not request or not instance.is_participant(request.user)):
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
        if activity.category != Activity.Category.ZONE:
            transaction.on_commit(lambda: notify_friends_nearby(activity, participants))
        return activity

    def update(self, instance, validated_data):
        validated_data.pop('participant_ids', None)
        validated_data.pop('checkpoints_data', None)
        # тип активності після створення не змінюється — від нього залежить уся логіка
        validated_data.pop('category', None)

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
            instance.started_at = new_time or timezone.now()
            instance.reminder_sent = False

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if changes and instance.category != Activity.Category.ZONE:
            from ..services import _notify_people
            what = ' і '.join(changes)
            _notify_people(instance, f'Змінено {what}', f'«{instance.title}» — перевір деталі')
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


def taken_spots(activity):
    """Скільки місць зайнято (без автора): запрошені, що не відмовились і не вийшли."""
    return activity.invitations.exclude(to_user_id=activity.creator_id).exclude(
        status__in=[Invitation.Status.DECLINED, Invitation.Status.LEFT, Invitation.Status.EXPIRED],
    ).count()


class ActivityMessageSerializer(serializers.ModelSerializer):
    """Повідомлення чату: текст, точка на карті (kind=location) або системне."""
    author = serializers.SerializerMethodField()
    latitude = serializers.FloatField(write_only=True, required=False)
    longitude = serializers.FloatField(write_only=True, required=False)
    kind = serializers.ChoiceField(
        choices=[ActivityMessage.Kind.TEXT, ActivityMessage.Kind.LOCATION], required=False,
    )

    class Meta:
        model = ActivityMessage
        fields = ['id', 'author', 'kind', 'text', 'latitude', 'longitude', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']

    def get_author(self, obj):
        return {
            'id': obj.author_id,
            'username': obj.author.username,
            'avatar': obj.author.avatar.url if obj.author.avatar else None,
        }

    def validate(self, attrs):
        kind = attrs.get('kind', ActivityMessage.Kind.TEXT)
        text = (attrs.get('text') or '').strip()
        attrs['text'] = text
        if kind == ActivityMessage.Kind.LOCATION:
            lat, lng = attrs.pop('latitude', None), attrs.pop('longitude', None)
            if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
                raise serializers.ValidationError('Потрібна точка на карті.')
            attrs['point'] = Point(lng, lat, srid=4326)
        else:
            attrs.pop('latitude', None)
            attrs.pop('longitude', None)
            if not text:
                raise serializers.ValidationError({'text': 'Порожнє повідомлення.'})
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['latitude'] = instance.point.y if instance.point else None
        data['longitude'] = instance.point.x if instance.point else None
        return data


def system_message(activity, user, text):
    """Службовий рядок у чаті («X приєднався», «Y запізнюється на 10 хв») + розсилка в сокет."""
    message = ActivityMessage.objects.create(
        activity=activity, author=user, kind=ActivityMessage.Kind.SYSTEM, text=text,
    )
    try:
        from api.consumers import notify_chat_message
        notify_chat_message(activity.pk, ActivityMessageSerializer(message).data)
    except Exception:
        pass
    return message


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
            'id', 'title', 'description', 'category', 'place_name', 'latitude', 'longitude',
            'scheduled_at', 'started_at', 'live_status', 'duration_seconds', 'requires_approval',
            'max_participants', 'participants_count', 'spots_left', 'distance_m', 'my_status', 'creator',
        ]

    def get_creator(self, obj):
        return {'id': obj.creator_id, 'username': obj.creator.username,
                'avatar': obj.creator.avatar.url if obj.creator.avatar else None}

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
