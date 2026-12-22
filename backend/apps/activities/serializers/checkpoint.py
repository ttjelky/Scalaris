from rest_framework import serializers

from ..models import Checkpoint
from .fields import LatitudeField, LongitudeField


class CheckpointWriteSerializer(serializers.Serializer):
    """Один чекпоїнт при створенні кросу чи полювання."""
    latitude = LatitudeField()
    longitude = LongitudeField()
    order = serializers.IntegerField(min_value=1)
    radius_m = serializers.IntegerField(min_value=5, max_value=200, default=30)
    name = serializers.CharField(required=False, allow_blank=True, max_length=120, default='')


class CheckpointReadSerializer(serializers.ModelSerializer):
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()

    class Meta:
        model = Checkpoint
        fields = ['id', 'order', 'latitude', 'longitude', 'radius_m', 'name']

    def get_latitude(self, obj):
        return obj.point.y

    def get_longitude(self, obj):
        return obj.point.x
