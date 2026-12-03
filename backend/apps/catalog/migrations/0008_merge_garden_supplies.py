from django.db import migrations


def merge_garden_supplies(apps, schema_editor):
    Category = apps.get_model('catalog', 'Category')
    Product = apps.get_model('catalog', 'Product')
    sources = Category.objects.filter(slug__in=(
        'soil-fertilisers', 'plant-care-fertilizer', 'soil-mix', 'botanical-personal-care',
    ))
    target = Category.objects.filter(slug='seeds').first()
    if target is None:
        if not sources.exists():
            return
        target = Category.objects.create(slug='seeds', name='Seeds, Fertilizers & Soil Mix')
    else:
        target.name = 'Seeds, Fertilizers & Soil Mix'
        target.save(update_fields=['name'])
    Product.objects.filter(category__in=sources).update(category=target)
    for product in Product.objects.filter(additional_categories__in=sources).distinct():
        if product.category_id != target.pk:
            product.additional_categories.add(target)
        product.additional_categories.remove(*sources)
    sources.update(is_active=False)


class Migration(migrations.Migration):
    dependencies = [('catalog', '0007_product_additional_categories')]
    operations = [migrations.RunPython(merge_garden_supplies, reverse_code=migrations.RunPython.noop)]
