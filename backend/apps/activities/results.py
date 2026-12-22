"""Підсумок активності: місця, час, чекпоінти, kudos — для екрана результатів."""
from .models import Activity, Invitation, Kudos

DONE = (Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED, Invitation.Status.LEFT)


def build_results(activity, viewer):
    start = activity.activated_at or activity.started_at
    invitations = list(
        activity.invitations.filter(status__in=DONE)
        .select_related('to_user')
        .prefetch_related('passed_checkpoints__checkpoint')
    )
    checkpoints = list(activity.checkpoints.order_by('order'))
    kudos = list(Kudos.objects.filter(activity=activity).values_list('from_user_id', 'to_user_id'))
    given_by_me = {to for frm, to in kudos if frm == viewer.pk}

    rows = []
    for inv in invitations:
        user = inv.to_user
        passes = {pc.checkpoint_id: pc.passed_at for pc in inv.passed_checkpoints.all()}
        splits = [
            {
                'order': cp.order,
                'seconds': round((passes[cp.pk] - start).total_seconds()) if cp.pk in passes and start else None,
            }
            for cp in checkpoints
        ]
        finish_seconds = round((inv.finished_at - start).total_seconds()) if inv.finished_at and start else None
        arrived_seconds = round((inv.arrived_at - start).total_seconds()) if inv.arrived_at and start else None
        rows.append({
            'id': user.pk,
            'username': user.username,
            'avatar': user.avatar.url if user.avatar else None,
            'is_creator': user.pk == activity.creator_id,
            'status': inv.status,
            'distance_km': round(inv.distance_m / 1000, 2),
            'checkpoints_passed': len(passes),
            'finish_seconds': finish_seconds,
            'arrived_seconds': arrived_seconds,
            'splits': splits,
            'suspicious': inv.suspicious,
            'kudos': sum(1 for _, to in kudos if to == user.pk),
            'kudos_given': user.pk in given_by_me,
        })

    if activity.category == Activity.Category.QUEST:
        rows.sort(key=lambda r: (r['suspicious'], -r['distance_km']))
    elif activity.category in Activity.CHECKPOINT_CATEGORIES:
        # фінішували — за часом; решта — за кількістю чекпоінтів
        rows.sort(key=lambda r: (
            r['suspicious'],
            r['finish_seconds'] is None,
            r['finish_seconds'] or 0,
            -r['checkpoints_passed'],
        ))
    else:
        rows.sort(key=lambda r: (r['arrived_seconds'] is None, r['arrived_seconds'] or 0))

    for place, row in enumerate(rows, 1):
        row['place'] = place

    return {
        'id': activity.pk,
        'title': activity.title,
        'category': activity.category,
        'kind': activity.kind,
        'live_status': activity.live_status,
        'started_at': start.isoformat() if start else None,
        'completed_at': activity.completed_at.isoformat() if activity.completed_at else None,
        'duration_seconds': activity.duration_seconds,
        'checkpoints': [
            {'id': cp.pk, 'order': cp.order, 'name': cp.name, 'latitude': cp.point.y, 'longitude': cp.point.x}
            for cp in checkpoints
        ],
        'point': {'latitude': activity.point.y, 'longitude': activity.point.x},
        # шлях — лише свій: де ходили інші, їхня справа
        'my_track': next((inv.track for inv in invitations if inv.to_user_id == viewer.pk), []),
        'participants': rows,
    }
