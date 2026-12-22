from django.contrib.gis.geos import Point
from django.db import transaction
from rest_framework import serializers

from ..models import Location
from ..services import process_location
from .fields import LatitudeField, LongitudeField


class LocationSerializer(serializers.ModelSerializer):
    """
    Приймає latitude/longitude окремо (як шле мобільний клієнт),
    зберігає як Point. При кожному запиті — upsert позиції поточного юзера.
    """
    latitude = LatitudeField(write_only=True)
    longitude = LongitudeField(write_only=True)
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = Location
        fields = ['id', 'latitude', 'longitude', 'updated_at', 'is_online']
        read_only_fields = ['id', 'updated_at']

    def get_is_online(self, obj):
        return obj.is_online()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['latitude'] = instance.point.y
        data['longitude'] = instance.point.x
        return data

    def create(self, validated_data):
        # X=longitude, Y=latitude
        point = Point(validated_data['longitude'], validated_data['latitude'], srid=4326)
        user = self.context['request'].user
        with transaction.atomic():
            # блокування рядка: два одночасні пінги не порахують той самий крок двічі
            previous = Location.objects.select_for_update().filter(user=user).first()
            previous_point = previous.point if previous else None
            previous_at = previous.updated_at if previous else None
            location, _ = Location.objects.update_or_create(user=user, defaults={'point': point})
        # прибуття на збір, чекпоінти кросу, кілометри квесту — рахує сервер
        process_location(user, point, previous_point, previous_at)
        return location
