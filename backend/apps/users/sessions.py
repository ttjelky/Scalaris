"""Керування сесіями: відкликання refresh-токенів після зміни чи скидання пароля."""
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken


def revoke_all_sessions(user):
    """Усі refresh-токени користувача стають недійсними: інші пристрої вийдуть
    з акаунта, щойно спливе їхній короткий access-токен (15 хв)."""
    tokens = OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True)
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=token) for token in tokens], ignore_conflicts=True,
    )
