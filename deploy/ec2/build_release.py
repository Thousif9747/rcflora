"""Package Django, a full Vite build, and catalog-only seed data for EC2."""

import json
import os
from itertools import chain
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from django.conf import settings
from django.core.serializers import serialize
from django.db.models import FileField
from django.utils import timezone

from apps.announcements.models import Announcement
from apps.catalog.models import AdBanner, Category, Offer, Product, ProductImage, ProductVariant
from apps.content.models import Article
from apps.serviceability.models import ServiceablePostalCode


root = Path.cwd()
deploy = root / 'deploy' / 'ec2'
frontend = root / os.environ.get('RC_FLORA_RELEASE_FRONTEND', '.test-tmp/ec2-storefront')
backend = root / 'backend'
output = root / 'RC-Flora-EC2-Release.zip'
pending = output.with_suffix('.tmp')
assert (frontend / 'index.html').is_file()
assert not (frontend / 'catalog-preview.json').exists(), 'Build the full application, not the Netlify demo.'

objects = list(chain.from_iterable((
    Category.objects.all(),
    Product.objects.all(),
    ProductVariant.objects.all(),
    ProductImage.objects.all(),
    AdBanner.objects.filter(is_active=True),
    Offer.objects.filter(is_active=True),
    Announcement.objects.filter(is_active=True),
    Article.objects.filter(published_at__lte=timezone.now()),
    ServiceablePostalCode.objects.filter(is_active=True),
)))
public_media = {}
media_root = Path(settings.MEDIA_ROOT).resolve()
for item in objects:
    for field in item._meta.fields:
        if not isinstance(field, FileField):
            continue
        file = getattr(item, field.name)
        if not file:
            continue
        origin = (media_root / file.name).resolve()
        if not origin.is_relative_to(media_root) or not origin.is_file():
            raise RuntimeError(f'Missing catalog image: {file.name}')
        public_media[file.name] = origin

with ZipFile(pending, 'w', ZIP_DEFLATED) as package:
    for name in ('Dockerfile', '.dockerignore', 'compose.yaml', 'Caddyfile', 'start.sh', 'env.example', 'README.md'):
        package.writestr(name, (deploy / name).read_bytes().replace(b'\r\n', b'\n'))
    for file in backend.rglob('*'):
        relative = file.relative_to(backend)
        if (
            file.is_file()
            and relative.parts[0] in ('apps', 'config', 'integrations', 'services', 'requirements.txt', 'manage.py')
            and not any(part.startswith('.') or part == '__pycache__' for part in relative.parts)
            and file.suffix in ('.py', '.txt', '.html')
        ):
            package.write(file, 'backend/' + relative.as_posix())
    for file in frontend.rglob('*'):
        if file.is_file():
            package.write(file, 'storefront/' + file.relative_to(frontend).as_posix())
    package.writestr('seed/catalog.json', serialize('json', objects, ensure_ascii=False))
    for name, origin in public_media.items():
        package.write(origin, 'seed/media/' + name)

with ZipFile(pending) as package:
    assert package.testzip() is None
    rows = json.loads(package.read('seed/catalog.json'))
    assert sum(row['model'] == 'catalog.product' for row in rows) == Product.objects.count()
    assert all(row['model'].split('.')[0] not in ('accounts', 'orders', 'payments', 'refunds') for row in rows)
    assert {'backend/manage.py', 'storefront/index.html', 'compose.yaml', 'seed/catalog.json'} <= set(package.namelist())

pending.replace(output)
print(f'{output.name}: {Product.objects.count()} products, {len(public_media)} public media files')
