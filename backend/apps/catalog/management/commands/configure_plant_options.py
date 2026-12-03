import re

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Product, ProductVariant


SIZES = ('Small', 'Medium')
CERAMIC_FINISHES = (('Forest Green', '#24462d'), ('Ivory', '#e9dfc7'))
NON_SINGLE_PLANT = re.compile(r'\b(?:bulb|bulbs|seeds|saplings|set of|pack of)\b', re.IGNORECASE)


class Command(BaseCommand):
    help = 'Add size, planter, and colour choices to single-plant listings.'

    @transaction.atomic
    def handle(self, *args, **options):
        plants = Product.objects.filter(category__slug__in=('indoor-plants', 'outdoor-plants')).prefetch_related('variants')
        configured = 0
        for plant in plants:
            if NON_SINGLE_PLANT.search(plant.name.replace('-', ' ')):
                continue
            variants = list(plant.variants.all())
            if any(variant.sku.startswith(f'SIZE-{plant.pk.hex}-') for variant in variants):
                for variant in variants:
                    if variant.planter_style == 'Nursery Pot' and variant.name in ('Standard', 'Nursery pot'):
                        variant.name = f'{variant.plant_size} / Nursery Pot'
                        variant.save(update_fields=['name'])
                continue
            if len(variants) != 1 or variants[0].plant_size or variants[0].planter_style:
                continue
            original = variants[0]
            listed_size = 'Medium' if re.search(r'\bmedium\b', plant.name, re.IGNORECASE) else 'Small'
            original.plant_size = listed_size
            original.planter_style = 'Nursery Pot'
            original.name = f'{listed_size} / Nursery Pot'
            original.save(update_fields=['plant_size', 'planter_style', 'name'])
            for size in SIZES:
                if size != listed_size:
                    ProductVariant.objects.create(
                        product=plant, name=f'{size} / Nursery Pot', plant_size=size,
                        planter_style='Nursery Pot', price=original.price, sort_order=10,
                        sku=f'SIZE-{plant.pk.hex}-{size.upper()}',
                    )
                premium = 300 if size == 'Small' else 500
                for index, (colour, hex_value) in enumerate(CERAMIC_FINISHES):
                    ProductVariant.objects.create(
                        product=plant, name=f'{size} / Ribbed Ceramic / {colour}', plant_size=size,
                        planter_style='Ribbed Ceramic', colour_name=colour, colour_hex=hex_value,
                        price=original.price + premium, sort_order=20 + index,
                        sku=f'CERAMIC-{plant.pk.hex}-{size.upper()}-{index + 1}',
                    )
            configured += 1
        self.stdout.write(self.style.SUCCESS(f'Added plant options to {configured} listings.'))
