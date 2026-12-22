"""Сесії, тротлінг, push-адреси, аватари, правила імен і пошти."""
from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from PIL import Image

from ..background import run_in_background
from ..models import User
from ..push import is_push_endpoint
from ..views import PasswordResetToken, _password_fingerprint
from .base import BaseAPITestCase

REFRESH = '/api/users/login/refresh/'
NEW = {'password': 'NewStrongPass1!', 'password_confirm': 'NewStrongPass1!'}


class SessionTests(BaseAPITestCase):
    def setUp(self):
        super().setUp()
        self.user = self.create_user('alice')
        self.login('alice')

    def _other_device(self):
        device = self.client_class()
        response = device.post('/api/users/login/', {'username': 'alice', 'password': 'TestPass123!'})
        self.assertEqual(response.status_code, 200)
        # токен ротується — відкликати треба і той, що видано при оновленні
        self.assertEqual(device.post(REFRESH).status_code, 200)
        return device

    def test_password_change_logs_out_other_devices_only(self):
        other = self._other_device()
        response = self.client.post('/api/users/me/password/', {'current_password': 'TestPass123!', **NEW})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(other.post(REFRESH).status_code, 401)
        self.assertEqual(self.client.post(REFRESH).status_code, 200)

    def test_password_reset_logs_out_everywhere(self):
        other = self._other_device()
        token = PasswordResetToken.for_user(self.user)
        token['pwd_fp'] = _password_fingerprint(self.user)
        response = self.client.post('/api/users/password-reset-confirm/', {'token': str(token), **NEW})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(other.post(REFRESH).status_code, 401)
        self.assertEqual(self.client.post(REFRESH).status_code, 401)

    def test_banned_and_deleted_users_cannot_refresh(self):
        other = self._other_device()
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.client.post(REFRESH).status_code, 401)
        self.user.delete()
        self.assertEqual(other.post(REFRESH).status_code, 401)

    def test_login_username_ignores_case(self):
        response = self.client_class().post('/api/users/login/', {'username': 'Alice', 'password': 'TestPass123!'})
        self.assertEqual(response.status_code, 200)


class PasswordResetFailureTests(BaseAPITestCase):
    def test_smtp_failure_does_not_reveal_account(self):
        self.create_user('alice')
        with patch('apps.users.views.password_reset.send_mail', side_effect=OSError('smtp down')), \
                self.assertLogs('apps.users.background', 'ERROR'):
            known = self.client.post('/api/users/password-reset/', {'email': 'alice@example.com'})
        unknown = self.client.post('/api/users/password-reset/', {'email': 'nobody@example.com'})
        self.assertEqual((known.status_code, known.data), (unknown.status_code, unknown.data))


class ThrottleTests(BaseAPITestCase):
    def test_login_is_limited_even_with_a_token(self):
        self.create_user('alice')
        self.login('alice')
        codes = [self.client.post('/api/users/login/', {'username': 'alice', 'password': 'no'}).status_code
                 for _ in range(12)]
        self.assertEqual(codes[-1], 429)

    def test_password_check_is_limited(self):
        self.client.force_authenticate(self.create_user('alice'))
        codes = [self.client.post('/api/users/me/delete/', {'password': 'no'}).status_code for _ in range(12)]
        self.assertEqual(codes[-1], 429)

    def test_broken_cache_does_not_break_api(self):
        self.client.force_authenticate(self.create_user('alice'))
        with patch('rest_framework.throttling.SimpleRateThrottle.cache') as cache, \
                self.assertLogs('apps.users.throttles', 'ERROR'):
            cache.get.side_effect = ConnectionError('redis down')
            self.assertEqual(self.client.get('/api/users/me/').status_code, 200)


class RegistrationRulesTests(BaseAPITestCase):
    def _register(self, **extra):
        return self.client.post('/api/users/register/', {'username': 'newbie', 'email': 'n@example.com', **NEW, **extra})

    def test_email_is_required(self):
        response = self.client.post('/api/users/register/', {'username': 'newbie', **NEW})
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)
        self.assertEqual(self._register(email='').status_code, 400)

    def test_username_cannot_look_like_email_or_be_too_short(self):
        self.assertEqual(self._register(username='victim@example.com').status_code, 400)
        self.assertEqual(self._register(username='ab').status_code, 400)

    def test_rename_respects_case_insensitive_uniqueness(self):
        self.create_user('alice')
        self.client.force_authenticate(self.create_user('bob'))
        self.assertEqual(self.client.patch('/api/users/me/', {'username': 'ALICE'}).status_code, 400)
        self.assertEqual(self.client.patch('/api/users/me/', {'username': 'Bob'}).status_code, 200)


class DiscordAccountTests(BaseAPITestCase):
    def _login(self, **profile):
        with override_settings(DISCORD_CLIENT_ID='x', DISCORD_CLIENT_SECRET='y',
                               DISCORD_REDIRECT_URI='https://localhost:5174/oauth/discord/callback'), \
                patch('apps.users.views.DiscordOAuthMixin._exchange_code', return_value={'access_token': 't'}), \
                patch('apps.users.views.DiscordOAuthMixin._fetch_profile', return_value=profile):
            return self.client.post('/api/users/auth/discord/', {'code': 'c'})

    def test_only_verified_email_is_stored(self):
        self._login(id='1', username='one', email='one@example.com', verified=False)
        self._login(id='2', username='two', email='two@example.com', verified=True)
        self.assertEqual(User.objects.get(discord_id='1').email, '')
        self.assertEqual(User.objects.get(discord_id='2').email, 'two@example.com')

    def test_banned_user_is_refused(self):
        user = self.create_user('alice')
        User.objects.filter(pk=user.pk).update(discord_id='7', is_active=False)
        self.assertEqual(self._login(id='7', username='alice').status_code, 403)


class PushEndpointTests(SimpleTestCase):
    def test_only_real_push_services_are_accepted(self):
        for url in ('https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/x',
                    'https://wns2-by3p.notify.windows.com/w/?token=1',
                    'https://updates.push.services.mozilla.com/wpush/v2/x'):
            self.assertTrue(is_push_endpoint(url), url)
        for url in ('http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://redis:6379/',
                    'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x',
                    'https://evilnotify.windows.com/x', 'https://a@fcm.googleapis.com/x', 'https://[bad/'):
            self.assertFalse(is_push_endpoint(url), url)


class AvatarTests(BaseAPITestCase):
    def setUp(self):
        super().setUp()
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        media = override_settings(MEDIA_ROOT=folder.name)
        media.enable()
        self.addCleanup(media.disable)
        self.user = self.create_user('alice')
        self.client.force_authenticate(self.user)

    def _upload(self, content, name='IMG_home.jpg'):
        return self.client.patch('/api/users/me/', {'avatar': SimpleUploadedFile(name, content, 'image/jpeg')},
                                 format='multipart')

    def _jpeg_with_gps(self):
        image = Image.new('RGB', (1600, 1200), 'orange')
        exif = Image.Exif()
        exif.get_ifd(0x8825)[1] = 'N'  # GPSInfo
        exif[0x010F] = 'PhoneMaker'
        buffer = BytesIO()
        image.save(buffer, 'JPEG', exif=exif)
        return buffer.getvalue()

    def test_metadata_is_stripped_and_image_resized(self):
        response = self._upload(self._jpeg_with_gps())
        self.assertEqual(response.status_code, 200, response.data)
        self.user.refresh_from_db()
        self.assertNotIn('IMG_home', self.user.avatar.name)
        with Image.open(self.user.avatar.path) as saved:
            self.assertEqual(saved.format, 'WEBP')
            self.assertLessEqual(max(saved.size), 512)
            self.assertEqual(len(saved.getexif()), 0)

    def test_old_file_is_deleted(self):
        self._upload(self._jpeg_with_gps())
        self.user.refresh_from_db()
        storage, old = self.user.avatar.storage, self.user.avatar.name
        with self.captureOnCommitCallbacks(execute=True):
            self._upload(self._jpeg_with_gps())
        self.assertFalse(storage.exists(old))

    def test_other_formats_are_rejected(self):
        buffer = BytesIO()
        Image.new('RGB', (10, 10)).save(buffer, 'TIFF')
        self.assertEqual(self._upload(buffer.getvalue(), 'a.tiff').status_code, 400)


class BackgroundTests(SimpleTestCase):
    def test_failure_is_logged_not_raised(self):
        def boom():
            raise RuntimeError('x')
        with self.assertLogs('apps.users.background', 'ERROR'):
            run_in_background(boom)


class HealthTests(BaseAPITestCase):
    def test_health(self):
        response = self.client.get('/api/health/')
        self.assertEqual((response.status_code, response.json()['database']), (200, 'ok'))
