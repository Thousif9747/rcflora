from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import Category, Product
from apps.payments.models import Payment
from .models import Order


class GstInclusiveOrderCreationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email='inclusive-gst@example.com',
            password='test-password',
            phone='9999999999',
        )
        category = Category.objects.create(name='Threads', slug='threads')
        self.product = Product.objects.create(
            category=category,
            name='Silk Thread',
            slug='silk-thread',
            base_price=Decimal('320.00'),
            stock=5,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_inclusive_price_is_order_and_payment_total(self, serviceability):
        serviceability.return_value = {
            'serviceable': True,
            'code': 'SERVICEABLE',
            'message': 'Delivery is available.',
        }

        response = self.client.post(
            '/api/orders/',
            {
                'payment_method': 'cod',
                'items': [{'product': str(self.product.id), 'quantity': 1}],
                'shipping_full_name': 'Test Customer',
                'shipping_phone': '9999999999',
                'shipping_address': '1 Market Road',
                'shipping_city': 'Bengaluru',
                'shipping_state': 'Karnataka',
                'shipping_postal_code': '560001',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 201, response.data)
        order = Order.objects.get(id=response.data['id'])
        self.assertEqual(order.subtotal, Decimal('320.00'))
        self.assertEqual(order.total_amount, Decimal('320.00'))
        self.assertEqual(order.cgst_amount, Decimal('24.41'))
        self.assertEqual(order.sgst_amount, Decimal('24.41'))
        self.assertEqual(
            Payment.objects.get(order=order).expected_amount,
            Decimal('320.00'),
        )

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_checkout_checks_combined_stock_for_duplicate_lines(self, serviceability):
        serviceability.return_value = {'serviceable': True, 'code': 'SERVICEABLE', 'message': 'Available'}
        line = {'product': str(self.product.id), 'quantity': 3}

        response = self.client.post('/api/orders/', {'items': [line, line]}, format='json')

        self.assertEqual(response.status_code, 400, response.data)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 5)
        self.assertFalse(Order.objects.exists())

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_assignment_and_delivery_do_not_charge_stock_twice(self, serviceability):
        serviceability.return_value = {'serviceable': True, 'code': 'SERVICEABLE', 'message': 'Available'}
        response = self.client.post('/api/orders/', {
            'payment_method': 'cod',
            'items': [{'product': str(self.product.id), 'quantity': 2}],
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        order_path = f"/api/orders/{response.data['id']}/"

        response = self.client.patch(f'{order_path}update_status/', {'status': 'PROCESSING'}, format='json')
        self.assertEqual(response.status_code, 403)

        admin = User.objects.create_user(email='fulfilment@example.com', role='ADM')
        driver = User.objects.create_user(email='delivery@example.com', role='DLV')
        self.client.force_authenticate(admin)
        response = self.client.post(f'{order_path}assign_delivery/', {'delivery_person_id': str(driver.pk)}, format='json')
        self.assertEqual(response.status_code, 200, response.data)

        self.client.force_authenticate(driver)
        for status in ('SHIPPED', 'DELIVERED'):
            response = self.client.patch(f'{order_path}update_status/', {'status': status}, format='json')
            self.assertEqual(response.status_code, 200, response.data)

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)

    def test_checkout_uses_configured_delivery_fee_for_the_signed_in_cart(self):
        from apps.commerce.models import CartItem
        from apps.serviceability.models import ServiceablePostalCode

        CartItem.objects.create(user=self.user, product=self.product, quantity=1)
        ServiceablePostalCode.objects.create(
            postal_code='560001', area_name='Bengaluru', district='Bengaluru', delivery_fee=Decimal('79.00'),
        )

        response = self.client.post('/api/orders/', {
            'shipping_postal_code': '560001',
            'shipping_fee': '1.00',
            'gift_note': '  Enjoy your new plant!  ',
        }, format='json')

        self.assertEqual(response.status_code, 201, response.data)
        order = Order.objects.get(pk=response.data['id'])
        self.assertEqual(order.shipping_fee, Decimal('79.00'))
        self.assertEqual(order.gift_note, 'Enjoy your new plant!')
        self.assertEqual(order.total_amount, Decimal('399.00'))
        self.assertEqual(order.payment.expected_amount, order.total_amount)
        self.assertEqual(order.payment.current_status, 'COD')
        self.assertEqual(order.payment.chosen_method, 'cod')
        self.assertFalse(CartItem.objects.filter(user=self.user).exists())

    def test_cod_only_checkout_rejects_online_payment(self):
        response = self.client.post('/api/orders/', {'payment_method': 'online'}, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn('payment_method', response.data)
        self.assertFalse(Order.objects.exists())

    def test_checkout_exposes_cod_without_saved_online_payment_settings(self):
        response = self.client.get('/api/payments/config/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['checkout_method'], 'cod')
        self.assertFalse(response.data['upi_id'])

class GuestCheckoutTests(TestCase):
    def setUp(self):
        GstInclusiveOrderCreationTests.setUp(self)
        self.client = APIClient()
        self.key = '87804ca5-99b7-4594-9383-0b01b0e634a1'
        self.url = f'/api/orders/guest/{self.key}/'
        self.payload = {
            'payment_method': 'cod',
            'items': [{'product': str(self.product.id), 'quantity': 1}],
            'shipping_full_name': 'Guest Customer',
            'shipping_phone': '9999999999',
            'shipping_address': '1 Market Road',
            'shipping_city': 'Bengaluru',
            'shipping_state': 'Karnataka',
            'shipping_postal_code': '560001',
        }

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_guest_order_retry_reserves_stock_once_and_requires_secret_to_read(self, serviceability):
        serviceability.return_value = {'serviceable': True, 'message': 'Available'}
        first = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(first.status_code, 201, first.data)
        second = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(first.data['id'], second.data['id'])
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 4)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertEqual(self.client.get('/api/orders/guest/27a645ae-3185-43a7-b412-535bc42547dc/').status_code, 404)
        self.assertIn(self.client.get(f"/api/orders/{first.data['id']}/").status_code, [401, 403])

    @patch('apps.orders.views.check_postal_code_serviceability')
    def test_unserviceable_guest_order_creates_no_order_or_guest_identity(self, serviceability):
        serviceability.return_value = {'serviceable': False, 'code': 'OUTSIDE_AREA', 'message': 'Unavailable'}
        count = User.objects.count()
        result = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(result.status_code, 400)
        self.assertFalse(Order.objects.exists())
        self.assertEqual(User.objects.count(), count)
