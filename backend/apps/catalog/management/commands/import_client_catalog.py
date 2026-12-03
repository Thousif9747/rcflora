import json
from decimal import Decimal
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.models import Category, Product, ProductVariant


FOLIAGE = {
    'aglaonema': 'An evergreen foliage plant for a bright spot with filtered light. Let the surface of the mix dry before watering.',
    'anthurium': 'An ornamental plant with glossy leaves and waxy, long-lasting spathes. Give it filtered light and a free-draining mix.',
    'palm': 'A palm with arching green foliage. Keep the root ball evenly moist and use a container that drains well.',
    'fern': 'A foliage plant for filtered light. Water before the growing mix dries out completely.',
    'calath': 'A patterned foliage plant for a sheltered spot with filtered light and evenly moist soil.',
    'dieffenbachia': 'Broad, variegated foliage for a bright room away from direct sun. Keep the plant out of reach of children and pets.',
    'pothos': 'A trailing foliage plant for a shelf or hanging container. Give it filtered light and let the surface of the mix dry between waterings.',
    'rubber': 'A ficus grown for its broad leaves. Place it near a bright window with filtered light and water once the top of the mix has dried.',
    'syngonium': 'An arrowhead foliage plant that can trail or climb. Give it bright filtered light to bring out the leaf pattern.',
    'peperomia': 'A compact foliage plant for a shelf or tabletop. Let the growing mix partly dry between waterings.',
    'snake-plant': 'An upright foliage plant with stiff leaves. Use a mix that drains quickly and let it dry between waterings.',
    'zz-': 'A glossy-leaved plant that stores water in underground rhizomes. Allow the potting mix to dry between waterings.',
    'jade-plant': 'A succulent with rounded, fleshy leaves. Give it a bright spot and let the growing mix dry between waterings.',
    'peace-lily': 'Dark leaves and white spathes suit a bright room with filtered light. Water as the surface of the potting mix begins to dry.',
    'monstera': 'A climbing foliage plant that develops split leaves as it matures. Give it filtered light and a support to climb.',
    'bonsai': 'A small trained ficus for a bright location. Check the soil regularly, as shallow pots can dry quickly.',
    'adenium': 'A flowering succulent with a swollen base. Grow it in bright light and let the soil drain freely.',
    'ixora': 'A flowering shrub that produces clusters of small blooms. Choose a bright location and water when the soil surface begins to dry.',
    'orchid': 'An orchid grown for its blooms. Give it bright filtered light and a growing medium that allows air around the roots.',
    'croton': 'An ornamental foliage plant with colourful leaves. Grow it in a warm, bright spot sheltered from harsh afternoon sun.',
    'spider-plant': 'A clump-forming foliage plant with arching leaves. Give it filtered light and let the surface of the soil dry before watering.',
}

OUTDOOR_WORDS = ('ixora', 'rainlilly', 'spider-lilly', 'alamanda', 'canna-', 'dahlia', 'geranium', 'malligai', 'jasmin', 'adenium', 'hibiscus')
COMBO_WORDS = ('combo', 'bundle')
DISPLAY_NAMES = {
    'aglaonema-snow-white': 'Aglaonema Snow White',
    'diffenbatchia-white-green': 'Dieffenbachia White and Green',
    'butterfly-aglonema-big-size': 'Butterfly Aglaonema',
    'butterfly-aglonema-medium-size': 'Butterfly Aglaonema (Medium)',
    'calathiea-round-leaf': 'Calathea (Round Leaf)',
    'calathiea-round-pink': 'Calathea (Round Pink)',
    'calathira-narrow-leaf': 'Calathea (Narrow Leaf)',
    'peace-lily-plant': 'Peace Lily Plant',
    'jade-plant': 'Jade Plant',
}


def category_for(handle, product_type):
    if 'hair-oil' in handle:
        return 'botanical-personal-care'
    if product_type == 'Combo Plant' or any(word in handle for word in COMBO_WORDS):
        return 'combos'
    if 'seeds' in handle:
        return 'seeds'
    if 'bulb' in handle or any(word in handle for word in OUTDOOR_WORDS):
        return 'outdoor-plants'
    if product_type in ('Flower', 'Flowers') and not handle.startswith(('anthurium', 'fishbone')):
        return 'outdoor-plants'
    return 'indoor-plants'


def describe(handle, name, category):
    if category == 'botanical-personal-care':
        return 'Rosemary hair oil supplied in a 200 ml bottle.'
    if category == 'seeds':
        return 'Sunflower seeds for sowing in a sunny garden bed or a container with good drainage.'
    if category == 'combos':
        summary = name.rstrip(' .|,')
        return f'{summary}. This listing is for the set shown in the product name.'
    if 'bulb' in handle:
        return f'{name}. Plant the bulbs in freely draining soil and water after planting.'
    key = handle.replace('aglonema', 'aglaonema').replace('agloenema', 'aglaonema').replace('diffenbatchia', 'dieffenbachia').replace('pepromia', 'peperomia')
    for keyword, text in FOLIAGE.items():
        if keyword in key:
            return text
    if category == 'outdoor-plants':
        return f'{name} for an outdoor garden or patio. Choose a container or planting spot with good drainage.'
    return f'{name}, an ornamental plant for a sheltered location. Check the growing mix before watering and allow excess water to drain.'


class Command(BaseCommand):
    help = 'Import the 122 client collection listings from a saved public catalog feed.'

    def add_arguments(self, parser):
        parser.add_argument('feed', type=Path)
        parser.add_argument('--images', type=Path)

    @transaction.atomic
    def handle(self, *args, **options):
        rows = json.loads(options['feed'].read_text(encoding='utf-8-sig'))['products']
        if len(rows) != 122 or len({row['handle'] for row in rows}) != 122:
            raise CommandError('Expected exactly 122 distinct listings.')

        categories = Category.objects.in_bulk(field_name='slug')
        created_count = 0
        images_count = 0
        for row in rows:
            handle = row['handle']
            category = category_for(handle, row['product_type'])
            name = DISPLAY_NAMES.get(handle, ' '.join(row['title'].split()).strip(' |'))
            if name.isupper():
                name = name.title()
            offers = row['variants']
            product, created = Product.objects.get_or_create(slug=f'client-{handle}', defaults={
                'name': name, 'category': categories['seeds' if category == 'botanical-personal-care' else category], 'description': describe(handle, name, category),
                'base_price': min(Decimal(offer['price']) for offer in offers),
            })
            if created:
                for offer in offers:
                    label = offer['title']
                    if label == 'Default Title':
                        label = 'Standard'
                    elif label.isdecimal():
                        label = f'{label} ' + ('plant' if label == '1' else 'plants')
                    ProductVariant.objects.create(product=product, name=label,
                        sku=f'CLIENT-{offer["id"]}', price=Decimal(offer['price']), sort_order=offer['position'])
                created_count += 1
            if options['images'] and not product.image:
                path = options['images'] / f'{handle}.webp'
                if path.is_file():
                    with path.open('rb') as image:
                        product.image.save(f'illustration-{path.name}', File(image), save=False)
                    product.description += '\n\nImage is an original illustration. Actual plants can vary.'
                    product.save(update_fields=['image', 'description'])
                    images_count += 1
        self.stdout.write(self.style.SUCCESS(f'Checked {len(rows)} listings, created {created_count}, added {images_count} illustrations.'))
