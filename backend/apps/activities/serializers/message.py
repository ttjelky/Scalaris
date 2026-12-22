from django.contrib.gis.geos import Point
from rest_framework import serializers

from api.consumers import notify_chat_message
from ..models import ActivityMessage
from .fields import LatitudeField, LongitudeField, avatar_url


class ActivityMessageSerializer(serializers.ModelSerializer):
    """Повідомлення чату: текст, точка на карті (kind=location) або системне."""
    author = serializers.SerializerMethodField()
    latitude = LatitudeField(write_only=True, required=False)
    longitude = LongitudeField(write_only=True, required=False)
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
            'avatar': avatar_url(obj.author),
        }

    def validate(self, attrs):
        kind = attrs.get('kind', ActivityMessage.Kind.TEXT)
        text = (attrs.get('text') or '').strip()
        attrs['text'] = text
        if kind == ActivityMessage.Kind.LOCATION:
            lat, lng = attrs.pop('latitude', None), attrs.pop('longitude', None)
            if lat is None or lng is None:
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
    notify_chat_message(activity.pk, ActivityMessageSerializer(message).data)
    return message
