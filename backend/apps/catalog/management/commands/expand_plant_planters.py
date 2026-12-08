from decimal import Decimal
import re

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q

from apps.catalog.models import Product, ProductVariant
from .configure_plant_options import NON_SINGLE_PLANT


# Local merchandising defaults. Existing options and their prices are preserved.
PLANTERS = (
    ('Classic Round', '80', '120'),
    ('Terracotta', '120', '180'),
    ('Ribbed Ceramic', '300', '500'),
    ('Fluted Ceramic', '320', '520'),
    ('Footed Planter', '350', '550'),
    ('Geometric Ceramic', '380', '580'),
    ('Tabletop Bowl', '400', '600'),
    ('Self-Watering', '450', '650'),
)
COLOURS = (('Ivory', '#e9dfc7'), ('Forest Green', '#24462d'), ('Terracotta', '#c86d45'))


class Command(BaseCommand):
    help = 'Expand individual plant listings with a complete planter selection.'

    @transaction.atomic
    def handle(self, *args, **options):
        created = 0
        plants = Product.objects.filter(is_active=True).filter(
            ~Q(plant_placement='') |
            Q(category__slug__in=('indoor-plants', 'outdoor-plants', 'cactus-succulents',
                                 'cactus-succulent', 'cactus-and-succulent', 'flowers', 'lucky-plants'))
        )
        for product in plants.prefetch_related('variants'):
            if NON_SINGLE_PLANT.search(product.name.replace('-', ' ')):
                continue
            if re.search(r'\b(?:soil|fertili[sz]er|compost|potting mix)\b', product.name, re.IGNORECASE):
                continue
            existing = list(product.variants.all())
            if any(option.bundle_plants for option in existing):
                continue
            for size in ('Small', 'Medium'):
                baseline = next((option for option in existing
                                 if option.plant_size == size and option.planter_style == 'Nursery Pot'), None)
                price = baseline.price if baseline else product.base_price
                stock = min(baseline.stock, product.stock) if baseline else product.stock
                ProductVariant.objects.get_or_create(
                    product=product, name=f'{size} / Nursery Pot',
                    defaults={'plant_size': size, 'planter_style': 'Nursery Pot',
                              'price': price, 'stock': stock, 'sort_order': 0},
                )
                for index, (style, small, medium) in enumerate(PLANTERS, start=1):
                    for colour, hex_value in COLOURS:
                        _, added = ProductVariant.objects.get_or_create(
                            product=product, plant_size=size, planter_style=style, colour_name=colour,
                            defaults={
                                'name': f'{size} / {style} / {colour}', 'colour_hex': hex_value,
                                'price': price + Decimal(small if size == 'Small' else medium),
                                'stock': stock, 'sort_order': index * 10,
                                'height_cm': baseline.height_cm if baseline else None,
                            },
                        )
                        created += int(added)
        self.stdout.write(self.style.SUCCESS(f'Added {created} planter options.'))
