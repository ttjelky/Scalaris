from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from ..notify import pending_count, pending_friend_requests, pending_invitations
from ..serializers import UserPublicSerializer


class NotificationsView(APIView):
    """GET /api/users/me/notifications/ — вхідні запити в друзі + запрошення
    на ще живі активності (без заблокованих). Для запрошень — категорія, місце,
    відстань від мене й хто ще йде, щоб вирішити, не відкриваючи карту."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.activities.models import Invitation, Location
        from apps.activities.services import distance_m

        my_location = Location.objects.filter(user=request.user).first()
        notifications = []

        for fr in pending_friend_requests(request.user).select_related('from_user'):
            notifications.append({
                'id': f'friend_request_{fr.id}',
                'type': 'friend_request',
                'from_user': UserPublicSerializer(fr.from_user, context={'request': request}).data,
                'created_at': fr.created_at.isoformat(),
                'activity': None,
            })

        invitations = (
            pending_invitations(request.user)
            .select_related('from_user', 'activity', 'activity__creator')
            .prefetch_related('activity__invitations__to_user')
        )
        for inv in invitations:
            activity = inv.activity
            going = [
                i.to_user.username for i in activity.invitations.all()
                if i.status in (Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED)
                and i.to_user_id != activity.creator_id
            ]
            notifications.append({
                'id': f'invitation_{inv.id}',
                'type': 'activity_invitation',
                'from_user': UserPublicSerializer(inv.from_user, context={'request': request}).data,
                'created_at': inv.created_at.isoformat(),
                'activity': {
                    'id': activity.id,
                    'title': activity.title,
                    'description': activity.description,
                    'category': activity.category,
                    'kind': activity.kind,
                    'started_at': activity.started_at.isoformat(),
                    'duration_seconds': activity.duration_seconds,
                    'latitude': activity.point.y,
                    'longitude': activity.point.x,
                    'distance_m': round(distance_m(my_location.point, activity.point)) if my_location else None,
                    'going': going,
                },
            })

        notifications.sort(key=lambda n: n['created_at'], reverse=True)
        return Response(notifications)


class NotificationsCountView(APIView):
    """GET /api/users/me/notifications/count/ — кількість непрочитаних сповіщень."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({'count': pending_count(request.user)})
