from math import isfinite

from rest_framework import serializers


class CoordinateField(serializers.FloatField):
    """Число в межах [-limit, limit]. Звичайний FloatField пропускає 'nan' та 'inf'."""

    def __init__(self, limit, name, **kwargs):
        self.limit, self.name = limit, name
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not isfinite(value) or abs(value) > self.limit:
            raise serializers.ValidationError(
                f'{self.name} повинна бути в діапазоні від -{self.limit} до {self.limit}.'
            )
        return value


class LatitudeField(CoordinateField):
    def __init__(self, **kwargs):
        super().__init__(90, 'Широта', **kwargs)


class LongitudeField(CoordinateField):
    def __init__(self, **kwargs):
        super().__init__(180, 'Довгота', **kwargs)


def avatar_url(user):
    return user.avatar.url if user.avatar else None
