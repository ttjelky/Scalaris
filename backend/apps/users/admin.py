from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin

from .models import Block, Report, User


@admin.register(User)
class ScalarisUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'is_active', 'moderation_hidden', 'date_joined')
    list_filter = UserAdmin.list_filter + ('moderation_hidden',)
    fieldsets = UserAdmin.fieldsets + (
        ('Scalaris', {'fields': ('bio', 'phone', 'phone_visibility', 'location_precision',
                                 'is_visible_on_map', 'hidden_until', 'moderation_hidden')}),
    )
    actions = ['restore_visibility']

    @admin.action(description='Повернути на карту (зняти приховування модерацією)')
    def restore_visibility(self, request, queryset):
        updated = queryset.update(moderation_hidden=False)
        self.message_user(request, f'Повернуто на карту: {updated}')


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    """Черга скарг: нові — зверху; дії «попередити», «заблокувати», «відхилити»."""
    list_display = ('created_at', 'reported', 'reason', 'reporter', 'status', 'reports_on_user')
    list_filter = ('status', 'reason')
    search_fields = ('reported__username', 'reporter__username', 'details')
    ordering = ('status', '-created_at')
    readonly_fields = ('reporter', 'reported', 'reason', 'details', 'created_at')
    actions = ['warn', 'ban', 'dismiss']

    @admin.display(description='Скарг на людину')
    def reports_on_user(self, obj):
        return Report.objects.filter(reported=obj.reported).count()

    def _resolve(self, request, queryset, status, user_update=None, note=''):
        for report in queryset.select_related('reported'):
            Report.objects.filter(reported=report.reported, status=Report.Status.OPEN).update(status=status)
            if user_update:
                User.objects.filter(pk=report.reported_id).update(**user_update)
        self.message_user(request, note, messages.SUCCESS)

    @admin.action(description='Попередити (скарги закрито, людина лишається)')
    def warn(self, request, queryset):
        self._resolve(request, queryset, Report.Status.WARNED, {'moderation_hidden': False}, 'Попереджено')

    @admin.action(description='Заблокувати акаунт')
    def ban(self, request, queryset):
        self._resolve(request, queryset, Report.Status.BANNED, {'is_active': False, 'moderation_hidden': True},
                      'Акаунти заблоковано')

    @admin.action(description='Відхилити скарги (порушень немає)')
    def dismiss(self, request, queryset):
        self._resolve(request, queryset, Report.Status.DISMISSED, {'moderation_hidden': False}, 'Скарги відхилено')


admin.site.register(Block)
