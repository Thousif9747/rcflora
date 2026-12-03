import json
from decimal import Decimal
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Category, Product, ProductVariant


CATALOG = Path(__file__).resolve().parents[2] / 'client_catalog'
COLLECTIONS = {
    'pots': ('pots-planters', 'Pots & Planters', 'round-black'),
    'cactus-and-succulent': ('cactus-and-succulent', 'Cactus & Succulents', 'succulent-rosette'),
    'flowers': ('flowers', 'Flowers', 'flowering-ball-cactus'),
    'lucky-plants': ('lucky-plants', 'Lucky Plants', 'lucky-bamboo-2-layer'),
    'garden-balcony-stand': ('garden-balcony-stand', 'Garden & Balcony Stands', '3-step-metal-stand'),
    'gardening-tools-accessories': ('gardening-tools', 'Gardening Tools & Accessories', 'gardening-tools-medium'),
    'plant-care-fertilizer': ('seeds', 'Seeds, Fertilizers & Soil Mix', 'neem-cake-1kg'),
    'soil-mix': ('seeds', 'Seeds, Fertilizers & Soil Mix', 'indoor-soil-mix-8-kg-pack'),
}


def illustration_key(handle, source):
    if (CATALOG / 'supply_images' / f'{handle}.webp').is_file():
        return handle
    if handle.startswith('succulent-c-'):
        samples = ('succulent-rosette', 'succulent-haworthia', 'succulent-jade', 'succulent-aloe')
        return samples[int(handle.rsplit('-', 1)[-1]) % len(samples)]
    if source != 'pots':
        return handle
    for token, key in (
        ('bottom-plate', 'round-saucer'), ('thulasi', 'tulsi-planter'), ('bonsai', 'bonsai-planter'),
        ('window-planter', 'window-planter-tray'), ('rectangular', 'rectangular-planter'), ('square', 'square-planter'),
        ('hanging', 'hanging-planter'), ('colorful', 'colourful-planters'), ('colourful', 'colourful-planters'),
        ('-round-red', 'round-red'), ('offer', 'assorted-nursery-pots'), ('design', 'moulded-planter'), ('brown', 'round-brown'),
    ):
        if token in handle:
            return key
    return 'round-black'


def describe(name, source, handle):
    if 'soil-mix' in handle or source == 'soil-mix':
        return f'{name} for container gardening. See the product name and options for the pack size.'
    if source == 'pots':
        if 'sprayer' in handle:
            return 'A two-litre hand sprayer for everyday garden use.'
        return f'{name} for container gardening. Select the listed size, finish, or pack count where options are available.'
    if source == 'cactus-and-succulent':
        return f'{name}. Place in bright light and use a fast-draining mix. Let the mix dry between waterings.'
    if source == 'lucky-plants':
        return f'{name}, a decorative lucky bamboo arrangement for a bright location with filtered light.'
    if source == 'garden-balcony-stand':
        return f'{name} for displaying containers on a balcony or patio. Check the fit of your pots before ordering.'
    if source == 'gardening-tools-accessories':
        return f'{name} for garden and container maintenance. See the options for any listed size or pack count.'
    return f'{name} for plant care. Follow the directions and precautions on the original packaging.'


def attach_image(record, key):
    asset = CATALOG / 'supply_images' / f'{key}.webp'
    if record.image or not asset.is_file():
        return False
    with asset.open('rb') as file:
        record.image.save(f'rc-flora-supply-{asset.name}', File(file), save=False)
    return True


class Command(BaseCommand):
    help = 'Import the eight additional client collection feeds and link shared listings.'

    @transaction.atomic
    def handle(self, **options):
        rows = json.loads((CATALOG / 'additional-products.json').read_text(encoding='utf-8'))
        categories = {}
        for source, (slug, name, image) in COLLECTIONS.items():
            category, _ = Category.objects.get_or_create(slug=slug, defaults={'name': name, 'display_order': 20})
            if source == 'flowers' and not category.image:
                flower = Product.objects.filter(slug='client-canna-lilly-pink-colour').first()
                if flower and flower.image:
                    category.image = flower.image.name
                    category.save(update_fields=['image'])
            elif attach_image(category, image):
                category.save(update_fields=['image'])
            categories[source] = category

        created_count = 0
        images_count = 0
        for row in rows:
            handle = row['handle']
            source = row['collections'][0]
            name = ' '.join(row['title'].split()).strip(' |')
            if name.isupper():
                name = name.title()
            if handle == '3-layer-medium-size':
                name = 'Lucky Bamboo (3 Layer, Medium)'
            product = Product.objects.filter(slug=f'client-{handle}').first()
            if product is None:
                product, created = Product.objects.get_or_create(slug=f'client-supply-{handle}', defaults={
                    'name': name, 'category': categories[source], 'description': describe(name, source, handle),
                    'base_price': min(Decimal(variant['price']) for variant in row['variants']),
                })
                if created:
                    ProductVariant.objects.bulk_create([
                        ProductVariant(product=product, name='Standard' if variant['title'] == 'Default Title' else variant['title'],
                                       sku=f'CLIENT-{variant["id"]}', price=Decimal(variant['price']), sort_order=variant['position'])
                        for variant in row['variants']
                    ])
                    created_count += 1
            product.additional_categories.add(*(categories[key] for key in row['collections'] if categories[key].pk != product.category_id))
            if attach_image(product, illustration_key(handle, source)):
                product.description += '\n\nRC Flora illustration. Refer to the selected option for the exact size, colour, or pack count.'
                product.save(update_fields=['image', 'description'])
                images_count += 1
        self.stdout.write(self.style.SUCCESS(
            f'Checked {len(rows)} distinct listings, created {created_count}, attached {images_count} product illustrations.'
        ))
