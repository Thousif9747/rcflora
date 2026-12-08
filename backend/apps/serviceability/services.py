import csv
from functools import lru_cache
from pathlib import Path
import re
import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.core.cache import cache

from .models import ServiceablePostalCode

NOMINATIM_URL = 'https://nominatim.openstreetmap.org'


def normalize_postal_code(value):
    return re.sub(r'\D', '', str(value or '')).strip()

def _is_karnataka(address):
    return (
        str(address.get('state', '')).strip().casefold() in {'karnataka', 'ಕರ್ನಾಟಕ'}
        or str(address.get('ISO3166-2-lvl4', '')).upper() == 'IN-KA'
    )


@lru_cache(maxsize=1)
def _karnataka_pins():
    with Path(__file__).with_name('karnataka_pins.csv').open(encoding='utf-8', newline='') as source:
        return {row['postal_code']: row for row in csv.DictReader(source)}


def _nominatim_request(path, params):
    query = urlencode({**params, 'format': 'jsonv2', 'addressdetails': 1})
    request = Request(
        f'{NOMINATIM_URL}{path}?{query}',
        headers={
            'User-Agent': 'RCFlora/1.0 (+https://rcflora.vercel.app/contact)',
            'Accept': 'application/json',
            'Accept-Language': 'en',
        },
    )
    with urlopen(request, timeout=6) as response:
        return json.loads(response.read().decode('utf-8'))


def reverse_geocode(latitude, longitude):
    cache_key = f'serviceability:reverse:{float(latitude):.4f}:{float(longitude):.4f}'
    cached = cache.get(cache_key)
    if cached:
        return cached
    try:
        payload = _nominatim_request('/reverse', {'lat': latitude, 'lon': longitude, 'zoom': 18})
    except Exception:
        return None
    result = {'display_name': payload.get('display_name', ''), 'address': payload.get('address') or {}}
    cache.set(cache_key, result, 60 * 60 * 24)
    return result


def geocode_postal_code(postal_code):
    normalized = normalize_postal_code(postal_code)
    cache_key = f'serviceability:postal:{normalized}'
    cached = cache.get(cache_key)
    if cached:
        return cached
    try:
        payload = _nominatim_request('/search', {
            'postalcode': normalized,
            'country': 'India',
            'countrycodes': 'in',
            'limit': 1,
        })
    except Exception:
        return None
    if not payload:
        return None
    result = {'display_name': payload[0].get('display_name', ''), 'address': payload[0].get('address') or {}}
    cache.set(cache_key, result, 60 * 60 * 24 * 7)
    return result


def _address_payload(geocoded):
    address = (geocoded or {}).get('address') or {}
    return {
        'street': address.get('road') or address.get('pedestrian') or address.get('suburb') or address.get('village') or '',
        'city': address.get('city') or address.get('town') or address.get('municipality') or address.get('village') or '',
        'district': address.get('state_district') or address.get('county') or '',
        'state': address.get('state') or ('Karnataka' if _is_karnataka(address) else ''),
        'postal_code': normalize_postal_code(address.get('postcode')),
        'country': address.get('country') or 'India',
        'display_name': (geocoded or {}).get('display_name', ''),
    }


def check_postal_code_serviceability(postal_code, geocode_if_unknown=True, *, geocoded=None):
    normalized = normalize_postal_code(postal_code)
    if len(normalized) != 6:
        return {
            'serviceable': False,
            'postal_code': normalized,
            'code': 'INVALID_POSTAL_CODE',
            'message': 'Enter a valid 6-digit PIN code.',
            'area': None,
        }

    area = ServiceablePostalCode.objects.filter(
        postal_code=normalized,
    ).first()

    if not area:
        directory_entry = _karnataka_pins().get(normalized)
        if directory_entry:
            geocoded = {'address': {
                'town': directory_entry['area'],
                'state_district': directory_entry['district'],
                'state': 'Karnataka',
                'postcode': normalized,
                'country': 'India',
            }}
        if geocoded is None and geocode_if_unknown:
            geocoded = geocode_postal_code(normalized)
        if geocoded and _is_karnataka(geocoded.get('address') or {}):
            address = _address_payload(geocoded)
            return {
                'serviceable': True,
                'postal_code': normalized,
                'code': 'SERVICEABLE',
                'message': f"Delivery is available in {address['city'] or address['district'] or 'Karnataka'}.",
                'area': {
                    'name': address['city'] or address['district'] or 'Karnataka',
                    'district': address['district'],
                    'state': address['state'],
                    'estimated_delivery_days': None,
                    'delivery_fee': None,
                },
                'address': address,
            }
        return {
            'serviceable': False,
            'postal_code': normalized,
            'code': 'NON_SERVICEABLE_AREA',
            'message': 'Sorry, RC Flora does not currently deliver to this location.',
            'area': None,
            'address': _address_payload(geocoded) if geocoded else None,
        }

    if not area.is_active or not _is_karnataka({'state': area.state}):
        return {
            'serviceable': False,
            'postal_code': normalized,
            'code': 'NON_SERVICEABLE_AREA',
            'message': 'Delivery is unavailable for this PIN code.',
            'area': None,
        }

    return {
        'serviceable': True,
        'postal_code': normalized,
        'code': 'SERVICEABLE',
        'message': f'Delivery is available in {area.area_name}.',
        'area': {
            'name': area.area_name,
            'district': area.district,
            'state': area.state,
            'estimated_delivery_days': area.estimated_delivery_days,
            'delivery_fee': str(area.delivery_fee) if area.delivery_fee is not None else None,
        },
        'address': {
            'street': '',
            'city': area.area_name,
            'district': area.district,
            'state': area.state,
            'postal_code': normalized,
            'country': 'India',
            'display_name': f'{area.area_name}, {area.district}, {area.state} {normalized}',
        },
    }


def check_coordinate_serviceability(latitude, longitude):
    geocoded = reverse_geocode(latitude, longitude)
    if not geocoded:
        return {
            'serviceable': False,
            'postal_code': '',
            'code': 'LOCATION_LOOKUP_FAILED',
            'message': 'We could not identify this location. Enter your delivery PIN code manually.',
            'area': None,
            'address': None,
        }
    address = _address_payload(geocoded)
    if not address['postal_code']:
        return {
            'serviceable': False,
            'postal_code': '',
            'code': 'LOCATION_LOOKUP_FAILED',
            'message': 'Enter your delivery PIN code to confirm availability.',
            'area': None,
            'address': address,
        }
    result = check_postal_code_serviceability(address['postal_code'], geocode_if_unknown=False, geocoded=geocoded)
    result['address'] = address
    return result
