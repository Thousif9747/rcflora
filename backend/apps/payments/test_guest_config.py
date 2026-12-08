from django.test import TestCase
from rest_framework.test import APIClient


class GuestPaymentConfigTests(TestCase):
    def test_guest_can_read_checkout_payment_method(self):
        response = APIClient().get('/api/payments/config/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['checkout_method'], 'cod')

    def test_guest_cannot_change_payment_settings(self):
        response = APIClient().patch('/api/payments/config/', {'upi_id': 'changed'}, format='json')
        self.assertIn(response.status_code, (401, 403))
