from django.conf import settings
from .models import Payment

def available_payment_methods():
    config = Payment.objects.filter(order__isnull=True).first()
    mode = config.checkout_mode if config and config.checkout_mode else settings.CHECKOUT_PAYMENT_METHOD
    methods = ['cod'] if mode in ('cod', 'both') else []
    if mode in ('online', 'both') and config and (config.upi_id or config.qr_code_image):
        methods.append('online')
    return methods
