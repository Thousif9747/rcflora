from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Enquiry


class EnquiryTests(TestCase):
    def test_contact_form_stores_a_private_new_enquiry(self):
        cache.clear()
        client = APIClient()
        response = client.post('/api/enquiries/', {
            'name': 'Demo customer', 'email': 'customer@example.com',
            'topic': 'gifting', 'message': 'Can you help with a corporate plant order?',
        }, format='json')

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(set(response.data), {'detail'})
        self.assertTrue(Enquiry.objects.filter(topic='gifting', status='new').exists())
        self.assertEqual(client.get('/api/enquiries/').status_code, 405)
