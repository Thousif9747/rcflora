from django.urls import reverse
from rest_framework.test import APITestCase
from unittest.mock import patch

from .models import ServiceablePostalCode
from .services import check_postal_code_serviceability


class ServiceabilityServiceTests(APITestCase):
    def setUp(self):
        self.area = ServiceablePostalCode.objects.create(
            postal_code='560001',
            area_name='Bengaluru GPO',
            district='Bengaluru Urban',
            estimated_delivery_days=2,
        )

    def test_active_postal_code_is_serviceable(self):
        result = check_postal_code_serviceability('560001')
        self.assertTrue(result['serviceable'])
        self.assertEqual(result['area']['district'], 'Bengaluru Urban')

    def test_inactive_postal_code_is_not_serviceable(self):
        self.area.is_active = False
        self.area.save()
        result = check_postal_code_serviceability('560001')
        self.assertFalse(result['serviceable'])
        self.assertEqual(result['code'], 'NON_SERVICEABLE_AREA')

    @patch('apps.serviceability.services.geocode_postal_code', return_value=None)
    def test_unknown_postal_code_is_not_serviceable(self, _mock_geocode):
        result = check_postal_code_serviceability('599999')
        self.assertFalse(result['serviceable'])
        self.assertEqual(result['code'], 'NON_SERVICEABLE_AREA')

    def test_invalid_postal_code_is_rejected_by_service(self):
        result = check_postal_code_serviceability('abc')
        self.assertFalse(result['serviceable'])
        self.assertEqual(result['code'], 'INVALID_POSTAL_CODE')

    def test_public_check_endpoint(self):
        response = self.client.post(
            reverse('serviceability-check'),
            {'postal_code': '560001'},
            format='json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['serviceable'])

    def test_endpoint_validates_postal_code(self):
        response = self.client.post(
            reverse('serviceability-check'),
            {'postal_code': '123'},
            format='json',
        )
        self.assertEqual(response.status_code, 400)

    @patch('apps.serviceability.services.reverse_geocode')
    def test_coordinate_endpoint_returns_confirmable_address(self, mock_reverse):
        mock_reverse.return_value = {
            'display_name': 'Malur, Kolar, Karnataka 563130, India',
            'address': {
                'town': 'Malur',
                'state_district': 'Kolar',
                'state': 'Karnataka',
                'postcode': '563130',
                'country': 'India',
            },
        }

        response = self.client.post(
            reverse('serviceability-check'),
            {'latitude': '13.0035', 'longitude': '77.9380'},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['serviceable'])
        self.assertEqual(response.data['address']['postal_code'], '563130')

    @patch('apps.serviceability.services.geocode_postal_code', return_value=None)
    def test_statewide_delivery_works_without_the_geocoder(self, lookup):
        for postal_code in ('570001', '575001', '590001'):
            with self.subTest(postal_code=postal_code):
                result = check_postal_code_serviceability(postal_code)
                self.assertTrue(result['serviceable'])
                self.assertEqual(result['area']['state'], 'Karnataka')
        lookup.assert_not_called()
        self.assertFalse(check_postal_code_serviceability('600001')['serviceable'])

    @patch('apps.serviceability.services.reverse_geocode')
    def test_coordinate_lookup_respects_disabled_pin(self, lookup):
        self.area.is_active = False
        self.area.save(update_fields=['is_active'])
        lookup.return_value = {'address': {'state': 'Karnataka', 'postcode': self.area.postal_code}}
        response = self.client.post(reverse('serviceability-check'), {'latitude': '13', 'longitude': '77'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data['serviceable'])
