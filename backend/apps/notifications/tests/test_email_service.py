from datetime import datetime
from decimal import Decimal
from unittest.mock import Mock, patch

from django.core import mail
from django.test import TestCase

from apps.notifications.email_service import (
    STATUS_LABELS, _build_email_body, _build_order_items_text, _money,
    _payment_summary, send_order_email,
)


def mock_order(email='customer@example.com'):
    item = Mock(
        product_name='Neem Oil', variant_name='1 litre',
        unit_price=Decimal('499.00'), quantity=2, line_total=Decimal('998.00'),
    )
    order = Mock(
        order_number='RJ-001', user=Mock(email=email), created_at=datetime(2026, 7, 27),
        subtotal=Decimal('998.00'), discount_amount=Decimal('50.00'),
        cgst_amount=Decimal('24.00'), sgst_amount=Decimal('24.00'),
        total_amount=Decimal('948.00'), shipping_full_name='Ravi Farmer',
        shipping_phone='+919876543210', shipping_address_line1='12 Market Road',
        shipping_address_line2='', shipping_city='Mysuru', shipping_state='Karnataka',
        shipping_postal_code='570001', shipping_country='India',
    )
    order.items.all.return_value = [item]
    del order.payment
    return order


class EmailContentTests(TestCase):
    def test_money_accepts_decimal_numeric_string_and_none(self):
        self.assertEqual(_money(Decimal('10.5')), '₹10.50')
        self.assertEqual(_money('1000.00'), '₹1,000.00')
        self.assertEqual(_money(None), '₹0.00')

    def test_items_include_variant_quantity_and_totals(self):
        text = _build_order_items_text(mock_order())
        self.assertIn('Neem Oil (1 litre)', text)
        self.assertIn('2 × ₹499.00', text)
        self.assertIn('₹998.00', text)

    def test_body_has_rj_brand_order_tax_shipping_and_support(self):
        body = _build_email_body(mock_order(), 'PENDING')
        for text in ('RC Flora', 'RC Flora', 'RJ-001', '27 July 2026',
                     'CGST included', 'SGST included', 'Ravi Farmer',
                     '12 Market Road', 'support@example.invalid'):
            self.assertIn(text, body)
        self.assertNotIn('Grow Nest', body)

    def test_payment_summary_supports_free_form_payment_method(self):
        order = mock_order()
        order.payment = Mock(
            chosen_method='upi',
            get_current_status_display=Mock(return_value='Approved'),
        )
        self.assertEqual(_payment_summary(order), 'UPI / Approved')
        self.assertIn('Payment: UPI / Approved', _build_email_body(order, 'PENDING'))

    def test_all_meaningful_statuses_send_text_and_html(self):
        for status, (label, _) in STATUS_LABELS.items():
            mail.outbox.clear()
            self.assertTrue(send_order_email(mock_order(), status))
            self.assertEqual(len(mail.outbox), 1)
            self.assertIn(label, mail.outbox[0].subject)
            self.assertEqual(mail.outbox[0].to, ['customer@example.com'])
            self.assertEqual(mail.outbox[0].alternatives[0][1], 'text/html')

    @patch('django.core.mail.message.EmailMessage.send', side_effect=ConnectionError('SMTP down'))
    def test_smtp_failure_is_contained(self, _):
        self.assertFalse(send_order_email(mock_order(), 'PENDING'))


class SignalTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from django.contrib.auth import get_user_model
        from apps.orders.models import Order
        user = get_user_model().objects.create_user(email='buyer@example.com', password='pass12345')
        cls.order = Order.objects.create(
            user=user, order_number='RJ-SIGNAL', subtotal=100, total_amount=100,
            shipping_full_name='Buyer', shipping_phone='9876543210',
        )
        cls.user = user

    @patch('apps.notifications.signals.send_order_email')
    @patch('apps.notifications.signals.create_notification')
    def test_created_history_emails_after_commit(self, _, send_email):
        from apps.orders.models import OrderStatusHistory
        with self.captureOnCommitCallbacks(execute=True):
            OrderStatusHistory.objects.create(
                order=self.order, from_status='PENDING', to_status='SHIPPED',
                changed_by=self.user,
            )
        send_email.assert_called_once_with(self.order, 'SHIPPED')

    @patch('apps.notifications.signals.send_order_email')
    def test_non_created_signal_does_not_email(self, send_email):
        from django.db.models.signals import post_save
        from apps.orders.models import OrderStatusHistory
        history = OrderStatusHistory(order=self.order, to_status='PENDING')
        post_save.send(OrderStatusHistory, instance=history, created=False)
        send_email.assert_not_called()
