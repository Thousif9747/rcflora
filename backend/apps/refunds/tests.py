from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.orders.models import Order


class ClaimWorkflowTests(TestCase):
    def test_customer_submits_one_private_claim_and_staff_resolves_it(self):
        owner = User.objects.create_user(email='claims-owner@example.com')
        other = User.objects.create_user(email='claims-other@example.com')
        staff = User.objects.create_user(email='claims-staff@example.com', role='ADM')
        order = Order.objects.create(user=owner, order_number='RCF-CLAIM', subtotal=299, total_amount=299)
        payload = {'order': order.pk, 'claim_type': 'replacement', 'reason': 'The pot arrived broken.'}
        client = APIClient()
        endpoint = '/api/refunds/'

        client.force_authenticate(owner)
        self.assertEqual(client.post(endpoint, payload, format='json').status_code, 400)
        order.current_status = 'DELIVERED'
        order.save(update_fields=['current_status'])

        client.force_authenticate(other)
        self.assertEqual(client.post(endpoint, payload, format='json').status_code, 400)
        client.force_authenticate(owner)
        submitted = client.post(endpoint, payload, format='json')
        self.assertEqual(submitted.status_code, 201, submitted.data)
        self.assertEqual(submitted.data['refund_amount'], '0.00')
        self.assertEqual(client.post(endpoint, payload, format='json').status_code, 400)
        self.assertEqual(client.get(f'{endpoint}?order={order.pk}').data['count'], 1)
        claim_endpoint = f"{endpoint}{submitted.data['id']}/"
        self.assertEqual(client.post(f'{claim_endpoint}review/', {'decision': 'APPROVED'}, format='json').status_code, 403)

        client.force_authenticate(staff)
        reviewed = client.post(f'{claim_endpoint}review/', {'decision': 'APPROVED'}, format='json')
        self.assertEqual(reviewed.status_code, 200, reviewed.data)
        result = client.post(f'{claim_endpoint}complete/', {}, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data['current_status'], 'COMPLETED')
        self.assertEqual(len(result.data['status_history']), 2)

    def test_photo_is_validated_and_download_requires_claim_access(self):
        from io import BytesIO
        from tempfile import TemporaryDirectory

        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from PIL import Image

        owner = User.objects.create_user(email='photo-owner@example.com')
        other = User.objects.create_user(email='photo-other@example.com')
        staff = User.objects.create_user(email='photo-staff@example.com', role='ADM')
        order = Order.objects.create(
            user=owner, order_number='RCF-CLAIM-PHOTO', current_status='DELIVERED',
            subtotal=299, total_amount=299,
        )
        client = APIClient()
        client.force_authenticate(owner)
        payload = {'order': str(order.pk), 'claim_type': 'replacement', 'reason': 'The pot arrived broken.'}
        bogus = SimpleUploadedFile('photo.png', b'not an image', content_type='image/png')
        self.assertEqual(client.post('/api/refunds/', {**payload, 'photo': bogus}, format='multipart').status_code, 400)

        photo_bytes = BytesIO()
        Image.new('RGB', (16, 16)).save(photo_bytes, format='PNG')
        upload = SimpleUploadedFile('photo.png', photo_bytes.getvalue(), content_type='image/png')
        with TemporaryDirectory() as directory, override_settings(PRIVATE_MEDIA_ROOT=directory):
            result = client.post('/api/refunds/', {**payload, 'photo': upload}, format='multipart')
            self.assertEqual(result.status_code, 201, result.data)
            self.assertTrue(result.data['has_photo'])
            self.assertNotIn('photo', result.data)
            url = f"/api/refunds/{result.data['id']}/photo/"
            client.force_authenticate(other)
            self.assertEqual(client.get(url).status_code, 404)
            for user in (owner, staff):
                client.force_authenticate(user)
                response = client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response['Cache-Control'], 'private, no-store')
                self.assertEqual(b''.join(response.streaming_content), photo_bytes.getvalue())
                response.close()
