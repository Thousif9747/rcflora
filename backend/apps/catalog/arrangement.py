from django.db.models import Case, IntegerField, Q, Value, When
from rest_framework.exceptions import ValidationError

from .models import Category, Product, ProductArrangement


HOME_SCOPES = (
    ('home:featured', 'Homepage · Handpicked plants'),
    ('home:nursery', 'Homepage · Nursery collection'),
    ('home:new', 'Homepage · New arrivals'),
    ('home:indoor', 'Homepage · Indoor plants'),
    ('home:outdoor', 'Homepage · Outdoor plants'),
    ('home:gifts', 'Homepage · Gifts'),
    ('home:combos', 'Homepage · Plant bundles'),
)
HOME_CATEGORIES = {'home:indoor': 'indoor-plants', 'home:outdoor': 'outdoor-plants',
                   'home:gifts': 'gifting', 'home:combos': 'combos'}


def arrangement_products(scope):
    products = Product.objects.select_related('category')
    if scope == 'all' or scope == 'home:new':
        return products
    if scope == 'home:featured':
        return products.filter(is_featured=True)
    if scope == 'home:nursery':
        return products.filter(slug__startswith='client-').exclude(slug__startswith='client-supply-')
    category_slug = HOME_CATEGORIES.get(scope)
    if scope.startswith('category:') or scope.startswith('home:category:'):
        category_slug = scope.rsplit(':', 1)[1]
    if not category_slug or not Category.objects.filter(slug=category_slug).exists():
        raise ValidationError({'scope': 'Choose an existing category or homepage section.'})
    return products.filter(Q(category__slug=category_slug) |
                           Q(additional_categories__slug=category_slug)).distinct()


def order_products(products, scope):
    arrangement = ProductArrangement.objects.filter(scope=scope).first()
    if not arrangement or not arrangement.product_ids:
        return products.order_by('-created_at', 'pk')
    rank = Case(
        *(When(pk=identifier, then=Value(index)) for index, identifier in enumerate(arrangement.product_ids)),
        default=Value(len(arrangement.product_ids)), output_field=IntegerField(),
    )
    return products.order_by(rank, '-created_at', 'pk')
