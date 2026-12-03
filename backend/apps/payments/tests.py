from io import BytesIO
from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.orders.models import Order
from .models import Payment, PaymentProof, Receipt
from django.utils import timezone


class ManualPaymentTests(TestCase):
    def test_owner_uploads_private_proof_and_admin_approves(self):
        owner = User.objects.create_user(email='payment-owner@example.com')
        other = User.objects.create_user(email='payment-other@example.com')
        admin = User.objects.create_user(email='payment-admin@example.com', role='ADM')
        order = Order.objects.create(user=owner, order_number='RCF-PROOF-TEST', subtotal=299, total_amount=299)
        payment = Payment.objects.create(order=order, expected_amount=299, qr_reference='TEST-PROOF', expires_at=timezone.now())
        client = APIClient()
        image = BytesIO()
        Image.new('RGB', (20, 20)).save(image, format='PNG')
        upload = SimpleUploadedFile('proof.png', image.getvalue(), content_type='image/png')

        with TemporaryDirectory() as directory, override_settings(PRIVATE_MEDIA_ROOT=directory):
            client.force_authenticate(owner)
            result = client.post(f'/api/payments/{payment.pk}/upload_proof/', {'file': upload}, format='multipart')
            self.assertEqual(result.status_code, 200, result.data)
            proof = PaymentProof.objects.get(payment=payment)
            download_url = f'/api/payments/proofs/{proof.pk}/download/'
            self.assertIn(download_url, result.data['proofs'][0]['file_url'])

            client.force_authenticate(other)
            self.assertEqual(client.get(download_url).status_code, 404)

            client.force_authenticate(admin)
            response = client.get(download_url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response['Cache-Control'], 'private, no-store')
            response.close()
            review = client.post(f'/api/payments/{payment.pk}/review/', {'decision': 'APPROVED'}, format='json')
            self.assertEqual(review.status_code, 200, review.data)
            self.assertTrue(Receipt.objects.filter(order=order).exists())