#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if [[ ! -f .env ]]; then
    printf 'Create .env from env.example before starting RC Flora.\n' >&2
    exit 1
fi

docker compose config --quiet
docker compose build backend
docker compose up -d --wait postgres redis
docker compose run --rm backend python manage.py migrate --noinput
docker compose run --rm backend python manage.py collectstatic --noinput
chmod a+r seed/catalog.json
docker compose run --rm backend sh -c 'cp -rn /seed/media/. /data/media/'
docker compose run --rm backend python manage.py shell -c '
from django.core.management import call_command
from apps.catalog.models import Product
if not Product.objects.exists():
    call_command("loaddata", "/seed/catalog.json")
'
docker compose up -d backend proxy
