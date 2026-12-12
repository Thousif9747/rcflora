from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Article


class PolicyPublicationTests(TestCase):
    def test_policy_listing_and_detail_only_show_published_content(self):
        for slug, published_at in (
            ('published', timezone.now() - timedelta(days=1)),
            ('scheduled', timezone.now() + timedelta(days=1)),
            ('draft', None),
        ):
            Article.objects.create(
                kind=Article.Kind.POLICY, title=slug.title(), slug=slug, summary='Policy summary',
                body='Policy text', published_at=published_at,
            )

        client = APIClient()
        response = client.get('/api/content/articles/?kind=policy')
        self.assertEqual([row['slug'] for row in response.data['results']], ['published'])
        self.assertEqual(client.get('/api/content/articles/published/').status_code, 200)
        self.assertEqual(client.get('/api/content/articles/draft/').status_code, 404)
        self.assertEqual(client.get('/api/content/articles/scheduled/').status_code, 404)


from django.test import TestCase
from rest_framework.test import APIClient
from apps.accounts.models import User

class StoreLocationTests(TestCase):
    def test_only_admin_can_publish_store_location(self):
        client=APIClient()
        url='/api/content/store-location/'
        self.assertEqual(client.get(url).status_code,200)
        self.assertIn(client.patch(url, {'address':'test'}, format='json').status_code,[401,403])
        admin=User.objects.create_user(email='store@example.com',role='ADM')
        client.force_authenticate(admin)
        self.assertEqual(client.patch(url, {'address':'1 Nursery Road','maps_url':'https://maps.google.com/'}, format='json').status_code,200)
        client.force_authenticate(None)
        self.assertEqual(client.get(url).data['address'],'1 Nursery Road')
