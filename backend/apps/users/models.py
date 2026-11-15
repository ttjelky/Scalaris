from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from django.core.exceptions import ValidationError


class User(AbstractUser):
    class PhoneVisibility(models.TextChoices):
        EVERYONE = 'everyone', 'Усім'
        FRIENDS = 'friends', 'Лише друзям'
        NOBODY = 'nobody', 'Нікому'

    class LocationPrecision(models.TextChoices):
        EXACT = 'exact', 'Точна'
        APPROXIMATE = 'approximate', 'Приблизна для не-друзів'

    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)
    bio = models.CharField(max_length=280, blank=True)
    phone = models.CharField(max_length=32, blank=True, default='')
    is_visible_on_map = models.BooleanField(default=True)
    # Приватність: телефон за замовчуванням бачать лише друзі, а незнайомці
    # бачать позицію з точністю ~200 м
    phone_visibility = models.CharField(
        max_length=10, choices=PhoneVisibility.choices, default=PhoneVisibility.FRIENDS,
    )
    location_precision = models.CharField(
        max_length=12, choices=LocationPrecision.choices, default=LocationPrecision.APPROXIMATE,
    )
    # «Сховатися на час»: до цього моменту користувача немає на карті
    hidden_until = models.DateTimeField(null=True, blank=True)
    # push «Друг почав активність поруч» — лише за згодою
    notify_friends_nearby = models.BooleanField(default=False)
    # модерація: прихований з карти до перевірки скарг
    moderation_hidden = models.BooleanField(default=False)
    discord_id = models.CharField(max_length=32, unique=True, blank=True, null=True)
    discord_username = models.CharField(max_length=64, blank=True)

    friends = models.ManyToManyField('self', blank=True, symmetrical=True)

    def __str__(self):
        return self.username

    @property
    def is_hidden_now(self):
        if not self.is_visible_on_map or self.moderation_hidden:
            return True
        return bool(self.hidden_until and self.hidden_until > timezone.now())


class PushSubscription(models.Model):
    """Web Push-підписка браузера (одна на пристрій)."""
    user = models.ForeignKey(User, related_name='push_subscriptions', on_delete=models.CASCADE)
    endpoint = models.URLField(max_length=500, unique=True)
    p256dh = models.CharField(max_length=200)
    auth = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.user} push'


class Block(models.Model):
    """blocker перестає бачити blocked на карті, і навпаки (взаємно)."""

    blocker = models.ForeignKey(User, related_name='blocking', on_delete=models.CASCADE)
    blocked = models.ForeignKey(User, related_name='blocked_by', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('blocker', 'blocked')

    def __str__(self):
        return f'{self.blocker} blocked {self.blocked}'


class Report(models.Model):
    class Reason(models.TextChoices):
        SPAM = 'spam', 'Спам'
        HARASSMENT = 'harassment', 'Переслідування або образи'
        FAKE = 'fake', 'Фейковий акаунт'
        INAPPROPRIATE = 'inappropriate', 'Неприйнятний контент'
        OTHER = 'other', 'Інше'

    reporter = models.ForeignKey(User, related_name='reports_made', on_delete=models.CASCADE)
    reported = models.ForeignKey(User, related_name='reports_received', on_delete=models.CASCADE)
    class Status(models.TextChoices):
        OPEN = 'open', 'Нова'
        WARNED = 'warned', 'Попереджено'
        BANNED = 'banned', 'Заблоковано'
        DISMISSED = 'dismissed', 'Відхилено'

    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.reporter} reported {self.reported} ({self.reason})'


class FriendRequest(models.Model):
    """Модель для відстеження надісланих та отриманих запитів у друзі."""
    from_user = models.ForeignKey(User, related_name='sent_friend_requests', on_delete=models.CASCADE)
    to_user = models.ForeignKey(User, related_name='received_friend_requests', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('from_user', 'to_user')

    def clean(self):
        if self.from_user == self.to_user:
            raise ValidationError("Не можна надіслати запит у друзі самому собі.")

    def __str__(self):
        return f'{self.from_user} -> {self.to_user}'
