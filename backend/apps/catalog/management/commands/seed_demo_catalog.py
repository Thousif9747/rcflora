from decimal import Decimal
from itertools import combinations
from pathlib import Path

from django.core.files import File

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from apps.announcements.models import Announcement
from apps.catalog.models import Category, Product, ProductVariant
from apps.content.models import Article
from apps.serviceability.models import ServiceablePostalCode


DEPARTMENTS = [
    ('Indoor Plants', 'indoor-plants'),
    ('Outdoor Plants', 'outdoor-plants'),
    ('Seeds, Fertilizers & Soil Mix', 'seeds'),
    ('Pots & Planters', 'pots-planters'),

    ('Gardening Tools', 'gardening-tools'),
    ('Plant Care', 'plant-care'),
    ('Gifting', 'gifting'),
    ('Plant Combos', 'combos'),
]

PLANTS = [
    ('Aglaonema Ruby', 'aglaonema-ruby', 'Colourful foliage for a sheltered indoor space.', 699),
    ('Monstera Deliciosa', 'monstera-deliciosa', 'Sculptural, split leaves for bright indirect light.', 1499),
    ('Peace Lily', 'peace-lily', 'Glossy green foliage with white blooms.', 899),
    ('Areca Palm', 'areca-palm', 'Feathery fronds for a tropical corner.', 1299),
    ('Snake Plant', 'snake-plant', 'Upright leaves in a compact footprint.', 799),
    ('Jade Plant', 'jade-plant', 'Rounded succulent leaves for a sunny spot.', 599),
]


DEMO_PRODUCTS = [
    ('indoor-plants', 'ZZ Plant', 'Glossy upright foliage for indoor spaces.', 1199, 'Nursery pot'),
    ('indoor-plants', 'Rubber Plant', 'Broad burgundy leaves with an upright habit.', 1099, 'Nursery pot'),
    ('indoor-plants', 'Spider Plant', 'Arching striped leaves for a bright shelf.', 449, 'Nursery pot'),
    ('outdoor-plants', 'Bougainvillea', 'A flowering climber for a sunny balcony.', 749, 'Nursery pot'),
    ('outdoor-plants', 'Hibiscus', 'Bright flowers for a sunny patio or garden.', 649, 'Nursery pot'),
    ('outdoor-plants', 'Jasmine', 'A fragrant flowering plant for outdoor containers.', 599, 'Nursery pot'),
    ('outdoor-plants', 'Dwarf Ixora', 'Clusters of flowers for a warm, bright spot.', 549, 'Nursery pot'),
    ('seeds', 'Basil Seeds', 'Grow fresh basil in a sunny container.', 99, 'Seed packet'),
    ('seeds', 'Marigold Seeds', 'Sow colourful blooms in garden beds or pots.', 89, 'Seed packet'),
    ('seeds', 'Cherry Tomato Seeds', 'Start a compact vegetable garden at home.', 129, 'Seed packet'),
    ('pots-planters', 'Ivory Ceramic Planter', 'A textured ivory finish and a drainage hole.', 699, '6-inch'),
    ('pots-planters', 'Forest Green Ribbed Pot', 'A ribbed planter with a deep green glaze.', 649, '6-inch'),
    ('pots-planters', 'Terracotta Pot with Saucer', 'Classic unglazed clay with a matching saucer.', 399, '6-inch'),
    ('seeds', 'Indoor Potting Mix', 'An airy potting blend for indoor containers.', 329, '2 kg'),
    ('seeds', 'Vermicompost', 'An organic amendment for garden soil and pots.', 249, '1 kg'),
    ('seeds', 'Coco Coir Brick', 'Compressed coir for potting mixes.', 179, '650 g'),
    ('gardening-tools', 'Bypass Pruning Shears', 'Hand pruners for trimming soft stems.', 499, 'Standard'),
    ('gardening-tools', 'Hand Trowel', 'A compact trowel for transplanting and repotting.', 299, 'Standard'),
    ('gardening-tools', 'Watering Can', 'A long spout for watering soil under leaves.', 449, '1 litre'),
    ('plant-care', 'Leaf Mister', 'A refillable bottle with a fine spray nozzle.', 299, '300 ml'),
    ('plant-care', 'Coir Climbing Pole', 'Textured support for climbing foliage plants.', 349, '60 cm'),
    ('plant-care', 'Plant Support Clips', 'Reusable clips for gently securing stems.', 129, 'Pack of 12'),
    ('gifting', 'Botanical Gift Wrap', 'Paper wrap and a gift tag for a potted plant.', 129, 'Single set'),
    ('gifting', 'Garden Gift Box', 'A boxed set of seed packets and garden labels.', 799, 'Gift box'),
    ('combos', 'Jade and Forest Planter', 'A jade plant in its nursery pot with a forest green ribbed planter.', 1099, 'Plant and planter'),
    ('combos', 'Snake Plant and Clay Planter', 'An upright snake plant with a terracotta planter and matching saucer.', 1099, 'Plant and planter'),
]


DEMO_PLANT_PREFERENCES = {
    'aglaonema-ruby': ('indoor', 'indirect', 'moderate'),
    'monstera-deliciosa': ('indoor', 'indirect', 'moderate'),
    'peace-lily': ('indoor', 'indirect', 'moderate'),
    'areca-palm': ('indoor', 'indirect', 'moderate'),
    'snake-plant': ('indoor', 'low', 'occasional'),
    'jade-plant': ('indoor', 'indirect', 'occasional'),
    'zz-plant': ('indoor', 'low', 'occasional'),
    'rubber-plant': ('indoor', 'indirect', 'moderate'),
    'spider-plant': ('indoor', 'indirect', 'moderate'),
    'bougainvillea': ('balcony', 'direct', 'moderate'),
    'hibiscus': ('outdoor', 'direct', 'frequent'),
    'jasmine': ('balcony', 'direct', 'moderate'),
    'dwarf-ixora': ('outdoor', 'direct', 'frequent'),
}


def add_demo_image(record, kind, slug=None):
    if record.image:
        return
    source = Path(__file__).resolve().parents[2] / 'demo_images' / f'{kind}-{slug or record.slug}.webp'
    if source.exists():
        with source.open('rb') as image:
            record.image.save(source.name, File(image), save=False)
        record.save(update_fields=['image'])


def seed_configurations():
    for slug in ('peace-lily', 'jade-plant'):
        nursery = ProductVariant.objects.filter(product__slug=slug, sku=f'DEMO-{slug.upper()}').first()
        if not nursery:
            continue
        ProductVariant.objects.filter(pk=nursery.pk, plant_size='', planter_style='').update(
            plant_size='Small', planter_style='Nursery Pot',
        )
        for size, premium, height in (('Small', 300, nursery.height_cm), ('Medium', 500, (nursery.height_cm or 25) + 10)):
            for colour, hex_value in (('Forest Green', '#24462d'), ('Ivory', '#e9dfc7')):
                finish = 'forest' if colour == 'Forest Green' else 'ivory'
                asset = f'{slug}-{size.lower()}-{finish}'
                variant, _ = ProductVariant.objects.get_or_create(
                    product=nursery.product, name=f'{size} / Ribbed Ceramic / {colour}',
                    defaults={
                        'sku': f'DEMO-{asset.upper()}', 'plant_size': size, 'planter_style': 'Ribbed Ceramic',
                        'colour_name': colour, 'colour_hex': hex_value, 'price': nursery.price + premium,
                        'height_cm': height, 'pot_diameter_cm': 15, 'stock': 8, 'sort_order': 10,
                    },
                )
                add_demo_image(variant, 'variant', asset)


def seed_pick_four(category):
    eligible = list(Product.objects.filter(slug__in=[slug for _, slug, _, _ in PLANTS]).order_by('slug'))
    if len(eligible) < 4:
        return
    product, _ = Product.objects.get_or_create(slug='build-your-own-plant-bundle', defaults={
        'name': 'Build Your Own Plant Bundle', 'category': category, 'base_price': Decimal('1999'),
        'description': 'Choose four different plants from this collection. Each comes in its nursery pot.',
        'unit_label': 'Pick any 4',
    })
    if product.image.name == 'products/product-jade-and-forest-planter.webp':
        product.image = ''
    add_demo_image(product, 'product')
    for index, group in enumerate(combinations(eligible, 4), start=1):
        ProductVariant.objects.get_or_create(product=product, name=', '.join(plant.name for plant in group), defaults={
            'sku': f'DEMO-PICK-FOUR-{index}', 'bundle_plants': [plant.slug for plant in group],
            'price': product.base_price, 'stock': 4,
        })


class Command(BaseCommand):
    help = 'Create illustrative RC Flora catalog data for a local development database.'

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError('Demo data requires development settings.')

        categories = {}
        for position, (name, slug) in enumerate(DEPARTMENTS):
            categories[slug], _ = Category.objects.get_or_create(
                slug=slug,
                defaults={'name': name, 'display_order': position},
            )

        for category in categories.values():
            add_demo_image(category, 'category')

        for name, slug, description, price in PLANTS:
            product, created = Product.objects.get_or_create(
                slug=slug,
                defaults={
                    'name': name,
                    'category': categories['indoor-plants'],
                    'description': description,
                    'base_price': Decimal(price),
                    'stock': 12,
                    'is_featured': True,
                },
            )
            if created:
                ProductVariant.objects.create(
                    product=product, name='Nursery pot', sku=f'DEMO-{slug.upper()}',
                    price=Decimal(price), stock=12,
                )

            if product.variants.filter(sku=f'DEMO-{slug.upper()}').exists():
                add_demo_image(product, 'product')

        for category, name, description, price, option in DEMO_PRODUCTS:
            slug = slugify(name)
            product, created = Product.objects.get_or_create(
                slug=slug,
                defaults={
                    'name': name,
                    'category': categories[category],
                    'description': description,
                    'unit_label': option,
                    'base_price': Decimal(price),
                    'stock': 12,
                },
            )
            if created:
                ProductVariant.objects.create(
                    product=product, name=option, sku=f'DEMO-{slug.upper()}',
                    price=Decimal(price), stock=12,
                )

            if product.variants.filter(sku=f'DEMO-{slug.upper()}').exists():
                add_demo_image(product, 'product')

        for slug, (placement, light, watering) in DEMO_PLANT_PREFERENCES.items():
            Product.objects.filter(
                slug=slug, variants__sku=f'DEMO-{slug.upper()}',
                plant_placement='', plant_light='', plant_watering='',
            ).update(plant_placement=placement, plant_light=light, plant_watering=watering)

        demo_heights = {
            'AGLAONEMA-RUBY': 30, 'MONSTERA-DELICIOSA': 50, 'PEACE-LILY': 35,
            'ARECA-PALM': 55, 'SNAKE-PLANT': 40, 'JADE-PLANT': 22,
            'ZZ-PLANT': 35, 'RUBBER-PLANT': 45, 'SPIDER-PLANT': 30,
            'BOUGAINVILLEA': 45, 'HIBISCUS': 40, 'JASMINE': 35, 'DWARF-IXORA': 30,
        }
        for sku, height in demo_heights.items():
            ProductVariant.objects.filter(sku=f'DEMO-{sku}', height_cm__isnull=True).update(height_cm=height)

        ProductVariant.objects.filter(sku__in=[f'DEMO-{sku}' for sku in demo_heights], pot_diameter_cm__isnull=True).update(pot_diameter_cm=12)
        ProductVariant.objects.filter(
            sku__in=['DEMO-IVORY-CERAMIC-PLANTER', 'DEMO-FOREST-GREEN-RIBBED-POT', 'DEMO-TERRACOTTA-POT-WITH-SAUCER'],
            pot_diameter_cm__isnull=True,
        ).update(pot_diameter_cm=15)

        green_pot = ProductVariant.objects.filter(sku='DEMO-FOREST-GREEN-RIBBED-POT').first()
        if green_pot:
            if not green_pot.colour_name:
                green_pot.colour_name = 'Forest Green'
                green_pot.colour_hex = '#24462d'
                green_pot.save(update_fields=['colour_name', 'colour_hex'])
            add_demo_image(green_pot, 'variant', 'ribbed-forest')
            for finish, colour, hex_value in (
                ('ivory', 'Ivory', '#e9dfc7'),
                ('terracotta', 'Terracotta', '#aa593c'),
            ):
                variant, _ = ProductVariant.objects.get_or_create(
                    sku=f'DEMO-RIBBED-POT-{finish.upper()}',
                    defaults={
                        'product': green_pot.product, 'name': f'6-inch · {colour}',
                        'colour_name': colour, 'colour_hex': hex_value,
                        'price': Decimal('649'), 'stock': 12, 'pot_diameter_cm': 15,
                    },
                )
                add_demo_image(variant, 'variant', f'ribbed-{finish}')

        seed_configurations()
        seed_pick_four(categories['combos'])

        if not Announcement.objects.exists():
            for order, message in enumerate((
                'Cash on Delivery is available',
                'Check delivery across Karnataka',
                'Find a plant for your space',
            )):
                Announcement.objects.create(text=message, display_order=order)

        ServiceablePostalCode.objects.get_or_create(
            postal_code='560034',
            defaults={
                'area_name': 'Koramangala',
                'district': 'Bengaluru Urban',
                'state': 'Karnataka',
                'delivery_fee': Decimal('99.00'),
                'estimated_delivery_days': 3,
            },
        )
        Article.objects.get_or_create(
            slug='monstera-care-guide',
            defaults={
                'kind': Article.Kind.CARE,
                'title': 'Monstera Care Guide',
                'summary': 'Light, watering and growth tips for Monstera deliciosa.',
                'body': (
                    'Place your Monstera in bright, indirect light. Rotate the pot occasionally so it grows evenly.\n\n'
                    'Check the top few centimetres of potting mix before watering. Water thoroughly when that layer feels dry and let excess water drain away.\n\n'
                    'Use an airy mix and a pot with drainage holes. Give climbing stems a support as your plant grows.'
                ),
                'published_at': timezone.now(),
            },
        )
        guides = (
            ('watering-houseplants', 'When to Water Your Houseplants', 'Check the potting mix before reaching for the watering can.',
             'Check the potting mix with your finger. Let the top layer dry between waterings for many common houseplants, and let drought-tolerant plants dry further.\n\nWater evenly until excess drains, then empty the saucer. Check more often in warm weather rather than watering on a fixed calendar.', 'peace-lily'),
            ('finding-the-right-light', 'Find the Right Light for Your Plant', 'Work out whether your window gets direct or indirect light.',
             'Direct light casts a sharp shadow. Bright indirect light illuminates a room without strong beams hitting the leaves. Watch the spot at different times of day.\n\nMove plants gradually into brighter light and watch for scorch or pale patches.', 'areca-palm'),
            ('repotting-houseplants', 'How to Repot a Houseplant', 'Choose a pot with drainage and leave room for new roots.',
             'If roots are circling densely or growing out of drainage holes, check whether the plant needs a bigger pot. Choose a pot only slightly larger than the root ball.\n\nUse a suitable fresh mix, keep the stem at its original depth, and let water drain away after watering.', 'jade-plant'),
            ('snake-plant-care', 'Snake Plant Care Guide', 'Let the potting mix dry between waterings.',
             'Snake plants tolerate lower light but generally grow better in brighter indirect light. Check that the mix has dried before watering again.\n\nUse a pot with drainage and avoid leaving it standing in water.', 'snake-plant'),
        )
        for slug, title, summary, body, product_slug in guides:
            product = Product.objects.filter(slug=product_slug).first()
            Article.objects.get_or_create(slug=slug, defaults={
                'kind': Article.Kind.CARE, 'title': title, 'summary': summary,
                'body': body, 'published_at': timezone.now(),
                'cover': product.image.name if product and product.image else '',
                'cover_alt': product.name if product and product.image else '',
            })
        self.stdout.write(self.style.SUCCESS('Local RC Flora demo catalog and care guide are ready.'))
