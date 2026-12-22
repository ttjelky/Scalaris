from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve

from apps.activities.views import safety_view

from .health import health

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', health, name='health'),
    path('api/users/', include('apps.users.urls')),
    path('api/activities/', include('apps.activities.urls')),
    path('api/safety/<str:token>/', safety_view, name='safety'),
]

if settings.SERVE_MEDIA:
    # static() працює лише при DEBUG, тож підключаємо serve напряму
    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    ]
