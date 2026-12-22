from datetime import timedelta

from django.conf import settings
from django.contrib.gis.db import models
from django.utils import timezone


class Location(models.Model):
    """Поточна геопозиція користувача. Один запис на юзера — оновлюється при кожному пінгу."""
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='location'
    )
    point = models.PointField(geography=True)  # SRID 4326
    updated_at = models.DateTimeField(auto_now=True)

    def is_online(self, minutes=5):
        return timezone.now() - self.updated_at < timedelta(minutes=minutes)

    def __str__(self):
        return f"{self.user} @ {self.updated_at:%H:%M:%S}"


class Activity(models.Model):
    class Category(models.TextChoices):
        # «Збір» — зустрітися в одній точці. Колишні sport/walk/hangout злиті сюди
        # міграцією 0008: фронт ніколи не розрізняв їх.
        GATHERING = 'gathering', 'Збір'
        CROSS = 'cross', 'Крос'
        ZONE = 'zone', 'Ігрова зона'
        QUEST = 'quest', 'Квест'
        # «Полювання» — обійти місця в будь-якому порядку; хто перший знайшов усі
        HUNT = 'hunt', 'Полювання'

    class Kind(models.TextChoices):
        """Навіщо збираємось. Правила в усіх зборів однакові, тож це не категорія:
        від виду залежать лише назва, малюнок і які місця пропонувати."""
        COFFEE = 'coffee', 'Кава'
        FOOD = 'food', 'Поїсти'
        WALK = 'walk', 'Прогулянка'
        BALL = 'ball', 'М’яч'
        WORKOUT = 'workout', 'Тренування'
        GAMES = 'games', 'Настілки'
        CULTURE = 'culture', 'Культура'

    class LiveStatus(models.TextChoices):
        PENDING = 'pending', 'Очікує підтверджень'
        ACTIVE = 'active', 'Триває (live)'
        COMPLETED = 'completed', 'Завершено'
        CANCELLED = 'cancelled', 'Скасовано'

    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='activities'
    )
    title = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    point = models.PointField(geography=True)
    started_at = models.DateTimeField()
    category = models.CharField(max_length=20, choices=Category.choices)
    kind = models.CharField(
        max_length=20, choices=Kind.choices, blank=True, default='',
        help_text='Вид збору; порожньо — просто збір або інша категорія',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    live_status = models.CharField(
        max_length=20,
        choices=LiveStatus.choices,
        default=LiveStatus.PENDING,
    )
    geofence_radius_m = models.PositiveIntegerField(
        default=40,
        help_text='Радіус (м) навколо point, при вході в який учасник вважається arrived'
    )
    activated_at = models.DateTimeField(
        null=True, blank=True,
        help_text='Момент першого accept — коли сесія стала live'
    )
    completed_at = models.DateTimeField(null=True, blank=True)

    duration_seconds = models.PositiveIntegerField(
        null=True, blank=True,
        help_text='Тривалість кросу в секундах (для category=cross)'
    )

    is_friends_only = models.BooleanField(
        default=False,
        help_text='Якщо True — зона видна тільки друзям творця'
    )

    # ---------- Планування й місце ----------
    scheduled_at = models.DateTimeField(
        null=True, blank=True,
        help_text='Запланований старт. Порожньо — почалась одразу при створенні',
    )
    place_name = models.CharField(max_length=120, blank=True, help_text='Людська назва точки: «біля мосту»')
    reminder_sent = models.BooleanField(default=False, help_text='Нагадування за 15 хв уже надіслано')

    # ---------- Відкриті активності ----------
    is_open = models.BooleanField(default=False, help_text='Будь-хто поруч може приєднатися')
    requires_approval = models.BooleanField(default=False, help_text='Приєднання до відкритої — після схвалення автора')
    max_participants = models.PositiveSmallIntegerField(default=8)
    share_code = models.CharField(max_length=12, unique=True, null=True, blank=True,
                                  help_text='Код для посилання-запрошення /join/<код>')

    # ---------- Ігрова зона ----------
    schedule = models.CharField(max_length=120, blank=True, help_text='Коли тут грають: «щовечора о 19:00»')

    class Meta:
        ordering = ['-started_at']
        indexes = [
            models.Index(fields=['live_status']),
        ]

    def __str__(self):
        return f"{self.title} ({self.creator})"

    # Категорії з учасниками, які рухаються (позиція рахується в прогрес)
    TIMED_CATEGORIES = ('cross', 'quest', 'hunt')
    # Категорії, де проходять чекпоінти: крос — по черзі, полювання — у будь-якому порядку
    CHECKPOINT_CATEGORIES = ('cross', 'hunt')

    @property
    def ends_at(self):
        """Коли кросу/квесту закінчується час (None — без обмеження)."""
        if not self.duration_seconds:
            return None
        start = self.activated_at or self.started_at
        return start + timedelta(seconds=self.duration_seconds)

    def is_time_over(self, now=None):
        ends_at = self.ends_at
        return bool(ends_at and (now or timezone.now()) >= ends_at)

    @property
    def is_live(self):
        """Ще не завершена й не скасована (іде або чекає старту)."""
        return self.live_status in (self.LiveStatus.ACTIVE, self.LiveStatus.PENDING)

    def _finish(self, new_status, reason):
        """Перевести в кінцевий статус рівно один раз, навіть якщо двоє
        запитів завершують активність одночасно. True — якщо це зробили ми."""
        now = timezone.now()
        changed = Activity.objects.filter(
            pk=self.pk, live_status__in=[self.LiveStatus.ACTIVE, self.LiveStatus.PENDING],
        ).update(live_status=new_status, completed_at=now)
        if not changed:
            self.refresh_from_db(fields=['live_status', 'completed_at'])
            return False
        self.live_status = new_status
        self.completed_at = now
        from api.consumers import notify_activity_cancelled
        notify_activity_cancelled(self.pk, reason=reason)
        return True

    def complete(self):
        """Завершити live-активність (вичерпано час або всі на місці)."""
        return self._finish(self.LiveStatus.COMPLETED, 'completed')

    def is_participant(self, user):
        """Творець або запрошений, який не відхилив і не вийшов.
        Для ігрової зони — хто був у ній за останню добу (для чату зони)."""
        if self.creator_id == user.pk:
            return True
        if self.category == self.Category.ZONE:
            return self.presences.filter(
                user=user, last_seen_at__gte=timezone.now() - timedelta(hours=24),
            ).exists()
        return self.invitations.filter(
            to_user=user,
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
        ).exists()

    def activate_if_needed(self):
        """Викликати після першого accept запрошення. Запланована на майбутнє
        активність чекає свого часу — її запускає services.start_scheduled."""
        if self.scheduled_at and self.scheduled_at > timezone.now():
            return
        if self.live_status == self.LiveStatus.PENDING:
            self.live_status = self.LiveStatus.ACTIVE
            self.activated_at = timezone.now()
            self.save(update_fields=['live_status', 'activated_at'])

    def cancel(self):
        """
        Творець скасовує активність: ту, що вже йде, або заплановану.
        completed_at тут використовується як загальний "коли перестав бути
        live", незалежно від причини завершення.
        """
        return self._finish(self.LiveStatus.CANCELLED, 'cancelled')

    def maybe_complete(self):
        """
        Завершити, коли всі свою частину зробили:
          • збір — усі, хто прийняв запрошення, на місці (автор у списку
            запрошених не фігурує, тож враховуємо лише запрошених);
          • крос і полювання — усі учасники, разом з автором, пройшли всі чекпоінти.
        Квест завершується лише за часом: хто пройде більше.
        """
        if self.live_status != self.LiveStatus.ACTIVE:
            return
        running = self.invitations.filter(
            status__in=[Invitation.Status.ACCEPTED, Invitation.Status.ARRIVED],
        )
        if self.category == self.Category.GATHERING:
            running = running.exclude(to_user_id=self.creator_id)
            unfinished = running.filter(status=Invitation.Status.ACCEPTED)
        elif self.category in self.CHECKPOINT_CATEGORIES:
            unfinished = running.filter(finished_at__isnull=True)
        else:
            return
        if running.exists() and not unfinished.exists():
            self.complete()


class Checkpoint(models.Model):
    """Один чекпоїнт у кросі — позиція на карті + порядок проходження."""
    activity = models.ForeignKey(
        Activity,
        on_delete=models.CASCADE,
        related_name='checkpoints'
    )
    order = models.PositiveIntegerField(
        help_text='Порядок проходження (1, 2, 3 …)'
    )
    point = models.PointField(geography=True)
    name = models.CharField(max_length=120, blank=True, help_text='Назва місця на карті, якщо точка — це місце')
    radius_m = models.PositiveIntegerField(
        default=30,
        help_text='Радіус (м) навколо чекпоїнту для вважання його пройденим'
    )

    class Meta:
        ordering = ['order']
        constraints = [
            models.UniqueConstraint(
                fields=['activity', 'order'],
                name='unique_checkpoint_order_per_activity'
            )
        ]

    def __str__(self):
        return f"CP#{self.order} ({self.activity})"


class ParticipantCheckpoint(models.Model):
    """Фіксує момент проходження учасником конкретного чекпоїнту."""
    invitation = models.ForeignKey(
        'Invitation',
        on_delete=models.CASCADE,
        related_name='passed_checkpoints'
    )
    checkpoint = models.ForeignKey(
        Checkpoint,
        on_delete=models.CASCADE,
        related_name='passes'
    )
    passed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['invitation', 'checkpoint'],
                name='unique_invitation_checkpoint'
            )
        ]

    def __str__(self):
        return f"{self.invitation} passed {self.checkpoint}"


class HiddenActivity(models.Model):
    """Запис про те, що користувач приховав певну ігрову зону з мапи."""
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='hidden_activities'
    )
    activity = models.ForeignKey(
        Activity,
        on_delete=models.CASCADE,
        related_name='hidden_by'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'activity'],
                name='unique_hidden_activity_per_user'
            )
        ]

    def __str__(self):
        return f"{self.user} hidden {self.activity}"


class Invitation(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Очікує'
        ACCEPTED = 'accepted', 'Прийнято'
        DECLINED = 'declined', 'Відхилено'
        ARRIVED = 'arrived', 'На місці'
        LEFT = 'left', 'Вийшов(ла)'
        # хоче приєднатися до відкритої активності, чекає схвалення автора
        REQUESTED = 'requested', 'Хоче приєднатися'
        # не відповів на запрошення протягом 2 годин
        EXPIRED = 'expired', 'Не відповів(ла)'

    from_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_invitations'
    )
    to_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='received_invitations'
    )
    activity = models.ForeignKey(
        Activity,
        on_delete=models.CASCADE,
        related_name='invitations'
    )
    status = models.CharField(
        max_length=12,
        choices=Status.choices,
        default=Status.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)

    responded_at = models.DateTimeField(
        null=True, blank=True,
        help_text='Коли to_user прийняв/відхилив запрошення'
    )
    arrived_at = models.DateTimeField(null=True, blank=True)
    # Квест: скільки метрів учасник пройшов, поки активність була live
    distance_m = models.FloatField(default=0)
    # Крос і квест: пройдений шлях [[lat, lng], …] для екрана фінішу. Бачить лише сам учасник
    track = models.JSONField(default=list, blank=True)
    # Крос: коли пройдено останній чекпоінт (фініш)
    finished_at = models.DateTimeField(null=True, blank=True)
    # «Запізнююсь на N хв» і коли про це повідомив
    late_minutes = models.PositiveSmallIntegerField(null=True, blank=True)
    late_reported_at = models.DateTimeField(null=True, blank=True)
    # Античит: рухався швидше, ніж пішки/бігом (транспорт)
    suspicious = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['from_user', 'to_user', 'activity'],
                name='unique_invitation_per_activity'
            )
        ]
        indexes = [
            models.Index(fields=['activity', 'status']),
        ]

    def __str__(self):
        return f"{self.from_user} → {self.to_user} ({self.activity})"

    def accept(self):
        self.status = self.Status.ACCEPTED
        self.responded_at = timezone.now()
        self.save(update_fields=['status', 'responded_at'])
        self.activity.activate_if_needed()

    def decline(self):
        self.status = self.Status.DECLINED
        self.responded_at = timezone.now()
        self.save(update_fields=['status', 'responded_at'])

    def mark_arrived(self):
        self.status = self.Status.ARRIVED
        self.arrived_at = timezone.now()
        self.save(update_fields=['status', 'arrived_at'])
        self._notify_participants()
        self.activity.maybe_complete()

    def leave(self):
        self.status = self.Status.LEFT
        self.save(update_fields=['status'])
        self._notify_participants()
        # решта вже могла дійти — чекали лише на того, хто вийшов
        self.activity.maybe_complete()

    def _notify_participants(self):
        """Broadcast participant status change to all WebSocket subscribers."""
        from api.consumers import notify_activity_participants
        notify_activity_participants(self.activity_id, participant_payload(self), self.activity.live_status)


def participant_payload(invitation, with_distance=True):
    """Повний опис учасника — однаковий у REST і WebSocket, щоб фронт
    не втрачав аватар чи прогрес, коли приходить оновлення з сокета.
    with_distance=False — для сторонніх: де зараз учасник, їх не стосується."""
    user = invitation.to_user
    return {
        'id': user.pk,
        'username': user.username,
        'avatar': user.avatar.url if user.avatar else None,
        'status': invitation.status,
        'is_creator': invitation.activity.creator_id == user.pk,
        'passed_checkpoints': sorted(
            passed.checkpoint_id for passed in invitation.passed_checkpoints.all()
        ),
        'distance_km': round(invitation.distance_m / 1000, 2),
        'finished_at': invitation.finished_at.isoformat() if invitation.finished_at else None,
        'late_minutes': invitation.late_minutes,
        'suspicious': invitation.suspicious,
        # відстань до точки збору (для «буде за ~N хв»): лише зі свіжої позиції
        'distance_to_point_m': _distance_to_point(user, invitation.activity) if with_distance else None,
    }


def _distance_to_point(user, activity):
    if activity.category not in (Activity.Category.GATHERING,):
        return None
    location = getattr(user, 'location', None)
    if location is None or not location.is_online(minutes=15):
        return None
    from .services import distance_m
    return round(distance_m(location.point, activity.point))


class ActivityMessage(models.Model):
    """Повідомлення в чаті учасників активності (або ігрової зони)."""

    class Kind(models.TextChoices):
        TEXT = 'text', 'Текст'
        LOCATION = 'location', 'Точка на карті'
        SYSTEM = 'system', 'Системне'

    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name='messages')
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='activity_messages')
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.TEXT)
    text = models.CharField(max_length=1000, blank=True)
    point = models.PointField(geography=True, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        indexes = [models.Index(fields=['activity', 'created_at'])]

    def __str__(self):
        return f'{self.author}: {self.text[:30]}'


class Kudos(models.Model):
    """«Дякую» учаснику після активності."""
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name='kudos')
    from_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='kudos_given')
    to_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='kudos_received')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['activity', 'from_user', 'to_user'], name='unique_kudos'),
        ]


class ZonePresence(models.Model):
    """Хто зараз (або нещодавно) був усередині ігрової зони."""
    zone = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name='presences')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='zone_presences')
    entered_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    LIVE_WINDOW = timedelta(minutes=10)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['zone', 'user'], name='unique_zone_presence'),
        ]
        indexes = [models.Index(fields=['zone', 'last_seen_at'])]


class SafetyShare(models.Model):
    """Посилання для довіреної людини: де я зараз, поки триває активність."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='safety_shares')
    activity = models.ForeignKey(Activity, on_delete=models.CASCADE, related_name='safety_shares', null=True, blank=True)
    token = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked = models.BooleanField(default=False)

    def is_active(self, now=None):
        now = now or timezone.now()
        if self.revoked or now >= self.expires_at:
            return False
        if self.activity_id and self.activity.live_status not in (
            Activity.LiveStatus.ACTIVE, Activity.LiveStatus.PENDING,
        ):
            return False
        return True
