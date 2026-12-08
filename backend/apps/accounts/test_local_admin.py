from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory

from .views import LocalAdminLoginView
from .models import User


class LocalAdminLoginTests(TestCase):
    def request(self, remote='127.0.0.1', origin='http://localhost:5188'):
        return APIRequestFactory().post(
            '/api/auth/local-admin/', {}, format='json', REMOTE_ADDR=remote,
            HTTP_HOST='localhost:8000', HTTP_ORIGIN=origin,
        )

    @override_settings(DEBUG=True, LOCAL_ADMIN_LOGIN=True)
    def test_local_development_login(self):
        response = LocalAdminLoginView.as_view()(self.request())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['role'], 'ADM')
        self.assertTrue(response.data['access'])
        self.assertFalse(User.objects.get(email='local-admin@staff.rcflora.invalid').has_usable_password())

    @override_settings(DEBUG=False, LOCAL_ADMIN_LOGIN=True)
    def test_disabled_in_production(self):
        self.assertEqual(LocalAdminLoginView.as_view()(self.request()).status_code, 404)
        self.assertFalse(User.objects.exists())

    @override_settings(DEBUG=True, LOCAL_ADMIN_LOGIN=False)
    def test_requires_development_setting(self):
        self.assertEqual(LocalAdminLoginView.as_view()(self.request()).status_code, 404)

    @override_settings(DEBUG=True, LOCAL_ADMIN_LOGIN=True)
    def test_remote_and_cross_site_requests_are_rejected(self):
        for request in (self.request(remote='192.0.2.1'), self.request(origin='https://example.com')):
            self.assertEqual(LocalAdminLoginView.as_view()(request).status_code, 404)
        self.assertFalse(User.objects.exists())
