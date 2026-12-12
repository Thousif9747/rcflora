import io
import tempfile
from unittest.mock import patch
from PIL import Image
from django.test import override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient
from apps.payments.models import Payment
from apps.accounts.models import User
from . import tests as order_tests

class GuestQrPaymentTests(order_tests.GuestCheckoutTests):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        super().setUp()
        Payment.objects.create(expected_amount=0, qr_reference='CONFIG-TEST', expires_at=timezone.now(), checkout_mode='both', upi_id='test@upi')
        self.payload['payment_method'] = 'online'

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_guest_qr_proof_is_private_and_requires_review_before_processing(self, serviceability):
        serviceability.return_value = {'serviceable': True, 'message': 'Available'}
        result = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        order_id = result.data['id']
        data = self.client.get(self.url).data
        self.assertEqual(data['payment_details']['upi_id'], 'test@upi')
        self.assertEqual(data['payment_details']['expected_amount'], data['total_amount'])
        proof_url = self.url + 'payment-proof/'
        self.assertEqual(self.client.post('/api/orders/guest/27a645ae-3185-43a7-b412-535bc42547dc/payment-proof/').status_code, 404)
        image = io.BytesIO()
        Image.new('RGB', (20,20)).save(image, format='PNG')
        with tempfile.TemporaryDirectory() as folder, override_settings(PRIVATE_MEDIA_ROOT=folder):
            response = self.client.post(proof_url, {'file': SimpleUploadedFile('proof.png', image.getvalue(), content_type='image/png')}, format='multipart')
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data['current_status'], 'PROOF_UPLOADED')
            self.assertEqual(self.client.get(self.url).data['current_status'], 'PAYMENT_UPLOADED')
            admin = User.objects.create_user(email='reviewer@example.com', role='ADM')
            self.client.force_authenticate(admin)
            response = self.client.patch(f'/api/orders/{order_id}/update_status/', {'status':'PROCESSING'}, format='json')
            self.assertEqual(response.status_code,400)
            with patch('apps.payments.views.FPDF') as pdf:
                pdf.return_value.get_y.return_value = 10
                pdf.return_value.output.return_value = bytearray(b'test receipt')
                response = self.client.post(f"/api/payments/{data['payment_details']['id']}/review/", {'decision':'APPROVED'}, format='json')
            self.assertEqual(response.status_code,200,response.data)
            response = self.client.patch(f'/api/orders/{order_id}/update_status/', {'status':'PROCESSING'}, format='json')
            self.assertEqual(response.status_code,200,response.data)

    def test_both_methods_are_exposed_and_unconfigured_online_is_disabled(self):
        self.assertEqual(self.client.get('/api/payments/config/').data['available_methods'], ['cod','online'])
        Payment.objects.filter(order__isnull=True).update(upi_id='')
        self.assertEqual(self.client.get('/api/payments/config/').data['available_methods'], ['cod'])
