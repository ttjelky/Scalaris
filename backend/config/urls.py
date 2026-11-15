from django.contrib import admin
from django.urls import path, include

from apps.activities.views import safety_view
from django.conf import settings

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/users/', include('apps.users.urls')),
    path('api/activities/', include('apps.activities.urls')),
    path('api/safety/<str:token>/', safety_view, name='safety'),
]

if settings.SERVE_MEDIA:
    # static() працює лише при DEBUG, тож у продакшені підключаємо serve напряму
    from django.urls import re_path
    from django.views.static import serve

    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    ]