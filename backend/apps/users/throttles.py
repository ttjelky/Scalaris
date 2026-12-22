"""
Обмеження частоти запитів.

Ліміти лежать у settings.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']. Лічильники — у
спільному кеші (Redis), тож працюють однаково на всіх процесах сервера.
"""
import logging

from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle

logger = logging.getLogger(__name__)


class FailOpenMixin:
    """Якщо кеш недоступний, пропускаємо запит: збій Redis не має класти весь API."""

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            logger.exception('Тротлінг недоступний (кеш не відповідає)')
            return True


class AnonThrottle(FailOpenMixin, AnonRateThrottle):
    scope = 'anon'


class UserThrottle(FailOpenMixin, UserRateThrottle):
    scope = 'user'


class IpThrottle(FailOpenMixin, SimpleRateThrottle):
    """За IP-адресою незалежно від того, чи є в запиті токен."""
    scope = 'login'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class LoginRateThrottle(IpThrottle):
    scope = 'login'


class RegisterRateThrottle(IpThrottle):
    scope = 'register'


class PasswordResetRateThrottle(IpThrottle):
    scope = 'password_reset'


class PasswordResetConfirmRateThrottle(IpThrottle):
    scope = 'password_reset_confirm'


class DiscordAuthRateThrottle(IpThrottle):
    scope = 'login'


class SensitiveActionThrottle(FailOpenMixin, UserRateThrottle):
    """Дії, де перевіряється пароль: зміна пароля й пошти, видалення акаунта."""
    scope = 'sensitive'


class ReportThrottle(FailOpenMixin, UserRateThrottle):
    scope = 'report'


class FriendRequestThrottle(FailOpenMixin, UserRateThrottle):
    scope = 'friend_request'


class WriteOnlyThrottle(FailOpenMixin, UserRateThrottle):
    """Рахує лише запити, що щось змінюють; читання — під загальним лімітом."""

    def allow_request(self, request, view):
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        return super().allow_request(request, view)


class ChatThrottle(WriteOnlyThrottle):
    scope = 'chat'


class ActivityCreateThrottle(WriteOnlyThrottle):
    scope = 'activity_create'


class InviteThrottle(WriteOnlyThrottle):
    scope = 'invite'
