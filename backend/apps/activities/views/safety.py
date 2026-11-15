from django.shortcuts import get_object_or_404
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from ..models import Location, SafetyShare


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def safety_view(request, token):
    """Публічна сторінка для довіреної людини: де користувач зараз.
    Працює лише поки активність триває і посилання не відкликане."""
    share = get_object_or_404(SafetyShare.objects.select_related('user', 'activity'), token=token)
    if not share.is_active():
        return Response({'active': False, 'username': share.user.username})

    location = Location.objects.filter(user=share.user).first()
    activity = share.activity
    return Response({
        'active': True,
        'username': share.user.username,
        'expires_at': share.expires_at.isoformat(),
        'location': {
            'latitude': location.point.y,
            'longitude': location.point.x,
            'updated_at': location.updated_at.isoformat(),
        } if location else None,
        'activity': {
            'title': activity.title,
            'category': activity.category,
            'place_name': activity.place_name,
            'latitude': activity.point.y,
            'longitude': activity.point.x,
            'live_status': activity.live_status,
        } if activity else None,
    })
