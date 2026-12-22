from rest_framework import serializers

from apps.users.notify import notify, refresh_count
from apps.users.serializers import UserPublicSerializer
from ..models import Invitation


class InvitationSerializer(serializers.ModelSerializer):
    """Запрошення для читання: повні дані обох людей."""
    from_user = UserPublicSerializer(read_only=True)
    to_user = UserPublicSerializer(read_only=True)

    class Meta:
        model = Invitation
        fields = ['id', 'from_user', 'to_user', 'activity', 'status', 'created_at']
        read_only_fields = fields


class InvitationRespondSerializer(serializers.ModelSerializer):
    """Отримувач запрошення може лише прийняти або відхилити"""

    class Meta:
        model = Invitation
        fields = ['status']

    def validate_status(self, value):
        allowed = [Invitation.Status.ACCEPTED, Invitation.Status.DECLINED]
        if value not in allowed:
            raise serializers.ValidationError(
                "Статус можна змінити лише на 'accepted' або 'declined'"
            )
        return value

    def validate(self, attrs):
        invitation = self.instance
        if invitation.status != Invitation.Status.PENDING:
            raise serializers.ValidationError('На це запрошення ти вже відповів(ла).')
        if not invitation.activity.is_live:
            raise serializers.ValidationError('Ця активність уже завершилась або скасована.')
        return attrs

    def update(self, instance, validated_data):
        status = validated_data.get('status')
        if status == Invitation.Status.ACCEPTED:
            instance.accept()
            notify(
                instance.activity.creator,
                'Учасник приєднався',
                f'{instance.to_user.username} іде на «{instance.activity.title}»',
                url='/home',
            )
        elif status == Invitation.Status.DECLINED:
            instance.decline()
            refresh_count(instance.activity.creator)

        instance._notify_participants()
        refresh_count(instance.to_user)
        return instance
