from django.db import migrations, models

def seed_store(apps, schema_editor):
    apps.get_model('content', 'StoreLocation').objects.get_or_create(pk=1, defaults={'name': 'RC Flora', 'address': 'RP9W+6W6, RC Flora, Adigondanahalli, Muthanallur Post, Attibele Hobli, Anekal Taluk, Attibele, Karnataka 560099', 'maps_url': 'https://www.google.com/maps/search/?api=1&query=RP9W%2B6W6%2C+RC+Flora%2C+Adigondanahalli%2C+Muthanallur+Post%2C+Attibele+Hobli%2C+Anekal+Taluk%2C+Attibele%2C+Karnataka+560099', 'phone': '6303997066'})

class Migration(migrations.Migration):
    dependencies = [('content', '0003_alter_article_kind')]
    operations = [migrations.CreateModel(name='StoreLocation', fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('name', models.CharField(default='RC Flora', max_length=120)), ('address', models.TextField(blank=True)), ('maps_url', models.URLField(blank=True)), ('opening_hours', models.CharField(blank=True, max_length=200)), ('phone', models.CharField(blank=True, max_length=25))]), migrations.RunPython(seed_store, migrations.RunPython.noop)]
