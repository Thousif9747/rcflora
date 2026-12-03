from django.test import TestCase
from django.utils import timezone
from datetime import timedelta
from unittest.mock import patch
from django.core.cache import cache
from rest_framework.test import APITestCase
from apps.accounts.models import User, UserProfile, EmailOTP


class UserModelTest(TestCase):
    def test_create_customer(self):
        user = User.objects.create_user(
            email='test@example.com',
            password='testpass123'
        )
        self.assertEqual(user.role, 'CUS')
        self.assertTrue(user.is_active)

    def test_create_admin(self):
        admin = User.objects.create_superuser(
            email='admin@example.com',
            password='adminpass123'
        )
        self.assertEqual(admin.role, 'ADM')
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)

    def test_profile_auto_created(self):
        user = User.objects.create_user(email='p@example.com', password='pass123')
        profile = UserProfile.objects.get(user=user)
        profile.full_name = 'Test User'
        profile.save(update_fields=['full_name'])
        user.refresh_from_db()
        self.assertEqual(user.profile.full_name, 'Test User')


class LoginApiTest(APITestCase):
    url = '/api/auth/login/'

    def setUp(self):
        self.user = User.objects.create_user(
            email='farmer@example.com', password='crop-secret', phone='+919876543210'
        )

    def login(self, **data):
        return self.client.post(self.url, data, format='json')

    def test_email_login(self):
        self.assertEqual(self.login(email='farmer@example.com', password='crop-secret').status_code, 200)

    def test_email_login_is_case_insensitive(self):
        self.assertEqual(self.login(email='FARMER@EXAMPLE.COM', password='crop-secret').status_code, 200)

    def test_phone_login_accepts_common_formats(self):
        for value in ('+919876543210', '+91 (98765) 43210', '09876543210', '91-98765-43210'):
            with self.subTest(value=value):
                cache.clear()
                self.assertEqual(self.login(phone=value, password='crop-secret').status_code, 200)

    def test_invalid_credentials(self):
        self.assertEqual(self.login(email='farmer@example.com', password='wrong').status_code, 400)

    def test_invalid_phone_format(self):
        response = self.login(phone='12345', password='crop-secret')
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', response.data)

    def test_inactive_user(self):
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        response = self.login(email='farmer@example.com', password='crop-secret')
        self.assertEqual(response.status_code, 400)
        self.assertIn('inactive', str(response.data).lower())

    def test_missing_identifier(self):
        self.assertEqual(self.login(password='crop-secret').status_code, 400)

    def test_ambiguous_compatible_phone_values_are_rejected(self):
        User.objects.create_user(email='other@example.com', password='crop-secret', phone='9876543210')
        response = self.login(phone='+919876543210', password='crop-secret')
        self.assertEqual(response.status_code, 400)
        self.assertIn('invalid phone', str(response.data).lower())


class PhoneRegistrationApiTest(APITestCase):
    register_url = '/api/auth/register/'
    complete_url = '/api/auth/complete-registration/'

    def setUp(self):
        cache.clear()

    def payload(self, **changes):
        data = {
            'full_name': 'Ravi Farmer', 'email': 'ravi@example.com',
            'phone': '09876 543210', 'password': 'strong-pass-123',
            'confirm_password': 'strong-pass-123', 'accepted_terms': True,
            'channel': 'phone',
        }
        data.update(changes)
        return data

    @patch('apps.accounts.utils.send_otp_sms')
    @patch('apps.accounts.utils.settings.TEST_OTP_ENABLED', True)
    def test_test_mode_skips_sms_and_returns_generated_otp(self, send_sms):
        response = self.client.post(self.register_url, self.payload(), format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['test_otp'], EmailOTP.objects.get().otp)
        send_sms.assert_not_called()

    @patch('apps.accounts.utils.send_otp_sms')
    @patch('apps.accounts.views.settings.TEST_OTP_ENABLED', False)
    def test_normal_mode_does_not_expose_test_otp(self, _send_sms):
        response = self.client.post(self.register_url, self.payload(), format='json')
        self.assertNotIn('test_otp', response.data)

    @patch('apps.accounts.utils.send_otp_sms')
    def test_request_normalizes_phone_sends_otp_and_creates_no_user(self, send_sms):
        response = self.client.post(self.register_url, self.payload(), format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['phone'], '+919876543210')
        self.assertEqual(User.objects.count(), 0)
        otp = EmailOTP.objects.get()
        self.assertEqual(otp.phone, '+919876543210')
        send_sms.assert_called_once()

    @patch('apps.accounts.utils.send_otp_sms')
    def test_valid_otp_creates_one_phone_verified_user_and_cannot_replay(self, _):
        self.client.post(self.register_url, self.payload(), format='json')
        otp = EmailOTP.objects.get()
        data = {'phone': '91-98765-43210', 'otp': otp.otp}
        response = self.client.post(self.complete_url, data, format='json')
        self.assertEqual(response.status_code, 201)
        user = User.objects.get()
        self.assertTrue(user.phone_verified)
        self.assertFalse(user.email_verified)
        self.assertEqual(user.phone, '+919876543210')
        cache.clear()
        self.assertEqual(self.client.post(self.complete_url, data, format='json').status_code, 400)
        self.assertEqual(User.objects.count(), 1)

    @patch('apps.accounts.utils.send_otp_sms')
    def test_invalid_and_expired_otp_are_rejected(self, _):
        self.client.post(self.register_url, self.payload(), format='json')
        otp = EmailOTP.objects.get()
        self.assertEqual(self.client.post(self.complete_url, {'phone': otp.phone, 'otp': '000000'}, format='json').status_code, 400)
        EmailOTP.objects.filter(pk=otp.pk).update(created_at=timezone.now() - timedelta(minutes=11))
        self.assertEqual(self.client.post(self.complete_url, {'phone': otp.phone, 'otp': otp.otp}, format='json').status_code, 400)
        self.assertEqual(User.objects.count(), 0)

    @patch('apps.accounts.utils.send_otp_sms')
    def test_resend_preserves_metadata_and_invalidates_old_code(self, _):
        payload = self.payload()
        self.client.post(self.register_url, payload, format='json')
        old = EmailOTP.objects.get()
        self.client.post(self.register_url, payload, format='json')
        old.refresh_from_db()
        new = EmailOTP.objects.filter(is_used=False).get()
        self.assertTrue(old.is_used)
        self.assertEqual(new.metadata['email'], payload['email'])
        self.assertEqual(new.metadata['full_name'], payload['full_name'])
        self.assertEqual(self.client.post(self.complete_url, {'phone': new.phone, 'otp': old.otp}, format='json').status_code, 400)

    def test_duplicate_compatible_phone_is_rejected(self):
        User.objects.create_user(email='existing@example.com', password='pass-12345', phone='9876543210')
        response = self.client.post(self.register_url, self.payload(), format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', response.data)
