from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import FriendRequest, PushSubscription, Report, User
from .privacy import relations_for

# Аватар: обмеження розміру файлу (Pillow сам перевіряє, що це справжнє зображення)
MAX_AVATAR_BYTES = 5 * 1024 * 1024


class RelativeImageField(serializers.ImageField):
    """Like ImageField, but always serializes to a relative (MEDIA_URL-based)
    path instead of an absolute URI.

    DRF's default ImageField.to_representation() calls
    `request.build_absolute_uri(value.url)` whenever a `request` is present
    in the serializer context (which it always is for API views). This
    override skips that and just returns `value.url` as-is, so uploads
    still work exactly as before — only the read representation changes.
    """

    def to_representation(self, value):
        if not value:
            return None
        return value.url


class UserSerializer(serializers.ModelSerializer):
    """Свій профіль (/me/): усе, включно з налаштуваннями приватності."""
    avatar = RelativeImageField(required=False, allow_null=True)
    has_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'avatar', 'bio', 'phone', 'is_visible_on_map',
            'discord_username', 'phone_visibility', 'location_precision', 'hidden_until',
            'notify_friends_nearby', 'has_password',
        ]
        # email міняється окремим запитом із паролем (ChangeEmailSerializer)
        read_only_fields = ['id', 'discord_username', 'email', 'has_password']

    def get_has_password(self, obj):
        return obj.has_usable_password()

    def validate_avatar(self, value):
        if value and value.size > MAX_AVATAR_BYTES:
            raise serializers.ValidationError('Фото завелике — максимум 5 МБ.')
        return value


class UserPublicSerializer(serializers.ModelSerializer):
    """Чужий профіль. Телефон — лише якщо власник дозволив (phone_visibility).
    Стосунки (друг / заблокований / запит) читаються одним пакетом на запит —
    див. privacy.relations_for."""
    avatar = RelativeImageField(read_only=True)
    phone = serializers.SerializerMethodField()
    is_blocked = serializers.SerializerMethodField()
    friendship_status = serializers.SerializerMethodField()
    friend_request_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'avatar', 'bio', 'phone', 'is_blocked',
            'friendship_status', 'friend_request_id',
        ]

    def _rel(self):
        return relations_for(self.context.get('request'))

    def get_phone(self, obj):
        return obj.phone if self._rel().can_see_phone(obj) else ''

    def get_is_blocked(self, obj):
        return obj.pk in self._rel().blocking_ids

    def get_friendship_status(self, obj):
        return self._rel().friendship_status(obj.pk)

    def get_friend_request_id(self, obj):
        return self._rel().friend_request_id(obj.pk)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'password_confirm']
        read_only_fields = ['id']

    def validate(self, attrs):
        if attrs['password'] != attrs.pop('password_confirm'):
            raise serializers.ValidationError({'password_confirm': 'Паролі не збігаються.'})
        return attrs

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('Акаунт із такою поштою вже існує.')
        return value

    def validate_username(self, value):
        # «Jelky» і «jelky» — одна людина; без цього можна видати себе за іншого
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('Це імʼя вже зайняте.')
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
        )
    
class FriendRequestSerializer(serializers.ModelSerializer):
    from_user = UserPublicSerializer(read_only=True)
    to_user = UserPublicSerializer(read_only=True)

    class Meta:
        model = FriendRequest
        fields = ['id', 'from_user', 'to_user', 'created_at']


class PasswordResetSerializer(serializers.Serializer):
    """Only validates that `email` is a well-formed email address.

    Deliberately does NOT check whether the address belongs to a real
    account: that check now lives entirely in PasswordResetView, which
    always returns the same 200 response either way. Doing the existence
    check here used to return 400 for unknown emails vs. 200 for known
    ones — a textbook account-enumeration oracle via the status code,
    regardless of what the error text said.
    """
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField()
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['password'] != attrs.pop('password_confirm'):
            raise serializers.ValidationError({'password_confirm': 'Паролі не збігаються.'})
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    """Зміна пароля. Хто зайшов через Discord і пароля не має — встановлює
    його без старого (current_password не потрібен)."""
    current_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = self.context['request'].user
        if user.has_usable_password() and not user.check_password(attrs.get('current_password') or ''):
            raise serializers.ValidationError({'current_password': 'Неправильний поточний пароль.'})
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError({'password_confirm': 'Паролі не збігаються.'})
        return attrs


class ChangeEmailSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    def validate_email(self, value):
        user = self.context['request'].user
        if User.objects.filter(email__iexact=value).exclude(pk=user.pk).exists():
            raise serializers.ValidationError('Акаунт із такою поштою вже існує.')
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        if user.has_usable_password() and not user.check_password(attrs.get('password') or ''):
            raise serializers.ValidationError({'password': 'Неправильний пароль.'})
        return attrs


class DeleteAccountSerializer(serializers.Serializer):
    """Видалення акаунта: пароль (або слово «ВИДАЛИТИ», якщо пароля немає)."""
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    confirm = serializers.CharField(write_only=True, required=False, allow_blank=True)

    def validate(self, attrs):
        user = self.context['request'].user
        if user.has_usable_password():
            if not user.check_password(attrs.get('password') or ''):
                raise serializers.ValidationError({'password': 'Неправильний пароль.'})
        elif (attrs.get('confirm') or '').strip().upper() not in ('ВИДАЛИТИ', 'DELETE'):
            raise serializers.ValidationError({'confirm': 'Напиши «ВИДАЛИТИ», щоб підтвердити.'})
        return attrs


class PushSubscriptionSerializer(serializers.Serializer):
    endpoint = serializers.URLField(max_length=500)
    keys = serializers.DictField(child=serializers.CharField())

    def validate_keys(self, value):
        if not value.get('p256dh') or not value.get('auth'):
            raise serializers.ValidationError('Потрібні ключі p256dh і auth.')
        return value

    def save(self, **kwargs):
        user = self.context['request'].user
        data = self.validated_data
        sub, _ = PushSubscription.objects.update_or_create(
            endpoint=data['endpoint'],
            defaults={'user': user, 'p256dh': data['keys']['p256dh'], 'auth': data['keys']['auth']},
        )
        return sub


class ReportSerializer(serializers.Serializer):
    reason = serializers.ChoiceField(choices=Report.Reason.choices)
    details = serializers.CharField(max_length=500, required=False, allow_blank=True)