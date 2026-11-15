from django.contrib import admin

from .models import Activity, ActivityMessage, Invitation, Kudos, SafetyShare, ZonePresence


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'creator', 'live_status', 'is_open', 'started_at')
    list_filter = ('category', 'live_status', 'is_open')
    search_fields = ('title', 'creator__username')


@admin.register(Invitation)
class InvitationAdmin(admin.ModelAdmin):
    list_display = ('activity', 'to_user', 'status', 'suspicious', 'created_at')
    list_filter = ('status', 'suspicious')


admin.site.register(ActivityMessage)
admin.site.register(Kudos)
admin.site.register(ZonePresence)
admin.site.register(SafetyShare)
