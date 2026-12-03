from rest_framework.test import APITestCase
from apps.accounts.models import User
from .models import Announcement

class AnnouncementApiTest(APITestCase):
    def test_public_list_only_returns_active_in_order(self):
        Announcement.objects.create(text='Hidden', is_active=False)
        Announcement.objects.create(text='Second', display_order=2)
        Announcement.objects.create(text='First', display_order=1)
        response = self.client.get('/api/announcements/active/')
        self.assertEqual([item['text'] for item in response.data], ['First', 'Second'])

    def test_admin_can_create(self):
        admin = User.objects.create_superuser(email='admin-announcements@example.com', password='test-pass-123')
        self.client.force_authenticate(admin)
        response = self.client.post('/api/announcements/admin/', {'text': 'Seed sale today', 'is_active': True}, format='json')
        self.assertEqual(response.status_code, 201)
