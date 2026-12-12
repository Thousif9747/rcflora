from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [('payments', '0002_alter_paymentproof_file_alter_receipt_file')]
    operations = [migrations.AddField(model_name='payment', name='checkout_mode', field=models.CharField(blank=True, choices=[('cod', 'COD'), ('online', 'QR payment'), ('both', 'COD and QR payment')], default='', max_length=10))]
