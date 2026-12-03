import logging
from html import escape
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

logger = logging.getLogger(__name__)

STATUS_LABELS = {
    'PENDING': ('Order placed', 'We have received your order and will keep you updated.'),
    'PAYMENT_UPLOADED': ('Payment received for review', 'Your payment proof is being verified.'),
    'PAYMENT_APPROVED': ('Payment approved', 'Your payment is confirmed and we will prepare your order.'),
    'PAYMENT_REJECTED': ('Payment needs attention', 'Please log in and upload a clear payment receipt.'),
    'PROCESSING': ('Order processing', 'Your items are being prepared.'),
    'SHIPPED': ('Order shipped', 'Your order is on its way.'),
    'DELIVERED': ('Order delivered', 'Your order has been delivered. Thank you for shopping with us.'),
    'CANCELLED': ('Order cancelled', 'Please contact us if you need help with this cancellation.'),
}
STATUS_EMAIL_SUBJECTS = {
    key: f'{label} - {{order_number}}' for key, (label, _) in STATUS_LABELS.items()
}
STATUS_MESSAGES = {key: message for key, (_, message) in STATUS_LABELS.items()}


def _money(value):
    try:
        amount = Decimal(str(value or 0))
    except (InvalidOperation, TypeError, ValueError):
        amount = Decimal('0')
    return f'₹{amount:,.2f}'


def _order_date(order):
    created_at = getattr(order, 'created_at', None)
    return created_at.strftime('%d %B %Y') if created_at else 'Not available'


def _payment(order):
    try:
        return order.payment
    except Exception:
        return None


def _build_order_items_text(order):
    lines = []
    for item in order.items.all():
        variant_name = getattr(item, 'variant_name', '') or ''
        variant = f' ({variant_name})' if variant_name else ''
        lines.append(
            f'{item.product_name}{variant} — {item.quantity} × {_money(item.unit_price)} '
            f'= {_money(item.line_total)}'
        )
    return '\n'.join(lines)


def _address(order):
    locality = ', '.join(filter(None, [
        order.shipping_city, order.shipping_state, order.shipping_postal_code,
    ]))
    return ', '.join(filter(None, [
        order.shipping_address_line1, order.shipping_address_line2, locality,
        order.shipping_country,
    ]))


def _payment_summary(order):
    payment = _payment(order)
    if not payment:
        return 'Not available'
    method = (payment.chosen_method or 'Not selected').replace('_', ' ').strip()
    method = method.upper() if method.upper() in {'COD', 'UPI'} else method.title()
    return f'{method} / {payment.get_current_status_display()}'


def _build_email_body(order, status):
    label, explanation = STATUS_LABELS.get(status, ('Order updated', 'Your order status has changed.'))
    return f"""Hello {order.shipping_full_name or 'Customer'},

{label}
{explanation}

Order number: {order.order_number}
Order date: {_order_date(order)}
Current status: {label}

Items
{_build_order_items_text(order)}

Subtotal: {_money(order.subtotal)}
Discount: -{_money(order.discount_amount)}
CGST included: {_money(order.cgst_amount)}
SGST included: {_money(order.sgst_amount)}
Delivery fee: {_money(getattr(order, 'shipping_fee', 0))}
Total: {_money(order.total_amount)}
Payment: {_payment_summary(order)}

Deliver to: {order.shipping_full_name}
Phone: {order.shipping_phone}
Address: {_address(order)}

Log in to RC Flora to track your order.
Support: support@example.invalid

RC Flora
"""


def _build_html(order, status):
    label, explanation = STATUS_LABELS.get(status, ('Order updated', 'Your order status has changed.'))
    rows = ''.join(
        f'<tr><td>{escape(item.product_name)}'
        f'{" — " + escape(item.variant_name) if item.variant_name else ""}</td>'
        f'<td>{item.quantity}</td><td>{_money(item.unit_price)}</td>'
        f'<td>{_money(item.line_total)}</td></tr>'
        for item in order.items.all()
    )
    return f"""<!doctype html><html><body style="margin:0;background:#f4f6f1;font-family:Arial,sans-serif;color:#173524">
<div style="max-width:680px;margin:auto;background:white">
<div style="background:#173524;color:white;padding:28px"><b style="font-size:24px">RC Flora</b></div>
<div style="padding:28px"><h1 style="color:#137a3e">{escape(label)}</h1><p>{escape(explanation)}</p>
<p><b>Order:</b> {escape(order.order_number)}<br><b>Date:</b> {_order_date(order)}</p>
<table style="width:100%;border-collapse:collapse" cellpadding="8"><tr style="background:#edf4ed"><th align="left">Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>{rows}</table>
<p style="line-height:1.8"><b>Subtotal:</b> {_money(order.subtotal)}<br><b>Discount:</b> -{_money(order.discount_amount)}<br>
<b>CGST included:</b> {_money(order.cgst_amount)}<br><b>SGST included:</b> {_money(order.sgst_amount)}<br>
<b>Delivery fee:</b> {_money(getattr(order, 'shipping_fee', 0))}<br><b>Total:</b> {_money(order.total_amount)}<br><b>Payment:</b> {escape(_payment_summary(order))}</p>
<h3>Delivery address</h3><p>{escape(order.shipping_full_name)} · {escape(order.shipping_phone)}<br>{escape(_address(order))}</p>
<p>Log in to RC Flora to track your order.</p><p>Need help? <a href="mailto:support@example.invalid">support@example.invalid</a></p>
</div></div></body></html>"""


def send_order_email(order, status, recipient_email=None):
    recipient = recipient_email or getattr(order.user, 'email', None)
    if not recipient:
        logger.warning('No recipient email for order %s', order.order_number)
        return False
    label = STATUS_LABELS.get(status, ('Order updated', ''))[0]
    try:
        email = EmailMultiAlternatives(
            f'RC Flora — {label} — {order.order_number}',
            _build_email_body(order, status),
            settings.DEFAULT_FROM_EMAIL,
            [recipient],
        )
        email.attach_alternative(_build_html(order, status), 'text/html')
        email.send(fail_silently=False)
        return True
    except Exception:
        logger.exception('Order email failed for order %s', order.order_number)
        return False
