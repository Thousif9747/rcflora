from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError
from django.conf import settings
from django.core.management import call_command
from django.db.models import Q, Avg, Count, Exists, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.db.models.deletion import ProtectedError
from decimal import Decimal, InvalidOperation
import uuid
import json
from .models import Category, Product, ProductReview, ProductImage, AdBanner, Offer, ProductVariant, ProductArrangement
from .arrangement import HOME_SCOPES, arrangement_products, order_products
from .serializers import CategorySerializer, ProductSerializer, ProductReviewSerializer, AdBannerSerializer, OfferSerializer, ProductImageSerializer, ProductVariantSerializer


class UnpaginatedAllMixin:
    """Return the complete collection when catalog clients explicitly request it."""

    def paginate_queryset(self, queryset):
        if self.action == 'list' and self.request.query_params.get('all') in {'1', 'true', 'True'}:
            return None
        return super().paginate_queryset(queryset)


class CategoryViewSet(UnpaginatedAllMixin, viewsets.ModelViewSet):
    queryset = Category.objects.filter(is_active=True)
    serializer_class = CategorySerializer
    lookup_field = 'slug'
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy', 'remove_image'):
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        if self.action == 'list' and self.request.query_params.get('all') and self.request.user.is_staff:
            return Category.objects.all()
        if self.action in ('update', 'partial_update', 'destroy'):
            return Category.objects.all()
        return Category.objects.filter(is_active=True)

    @action(detail=True, methods=['post'])
    def remove_image(self, request, slug=None):
        category = self.get_object()
        if category.image:
            category.image = None
            category.save(update_fields=['image'])
        return Response(status=status.HTTP_204_NO_CONTENT)

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError as e:
            product_names = ", ".join(p.name for p in e.protected_objects)
            count = len(e.protected_objects)
            msg = f"Cannot delete '{category.name}' — it has {count} product(s) linked: {product_names}. Delete or reassign those products first."
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)


class ProductViewSet(UnpaginatedAllMixin, viewsets.ModelViewSet):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    def get_permissions(self):
        if self.action == 'arrangement':
            return [permissions.IsAdminUser()]
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return [permissions.IsAdminUser()]

    lookup_field = 'slug'
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        queryset = Product.objects.select_related('category').prefetch_related('images', 'additional_categories').annotate(
            average_rating=Avg('reviews__rating', filter=Q(reviews__is_approved=True)),
            review_count=Count('reviews', filter=Q(reviews__is_approved=True)),
        )
        params = self.request.query_params
        variants = ProductVariant.objects.filter(product_id=OuterRef('pk'), is_active=True)
        queryset = queryset.annotate(
            catalog_price=Coalesce(Subquery(variants.order_by('price', 'pk').values('price')[:1]), 'base_price'),
        )
        if params.get('in_stock') == 'true':
            queryset = queryset.filter(is_available=True).filter(
                Exists(variants.filter(stock__gt=0)) | (~Exists(variants) & Q(stock__gt=0)),
            )

        if self.action in {'update', 'partial_update', 'destroy'}:
            return queryset

        can_access_inactive = self.request.user.is_staff and (
            self.action == 'retrieve' or params.get('all') in {'1', 'true', 'True'}
            or params.get('admin_catalog') == 'true'
        )
        if not can_access_inactive:
            queryset = queryset.filter(is_active=True, category__is_active=True)

        if params.get('homepage_banner') in {'1', 'true', 'True'}:
            queryset = queryset.filter(images__is_homepage_banner=True).distinct()

        if params.get('collection') == 'nursery':
            queryset = queryset.filter(slug__startswith='client-').exclude(slug__startswith='client-supply-')

        category = params.get('category')
        if category:
            category = category.strip()
            category_filters = Q(category__slug=category)
            additional_filters = Q(additional_categories__slug=category)
            try:
                category_uuid = uuid.UUID(category)
            except (ValueError, TypeError):
                category_uuid = None
            if category_uuid:
                category_filters |= Q(category__id=category_uuid)
                additional_filters |= Q(additional_categories__id=category_uuid)
            additional_products = Product.objects.filter(additional_filters, additional_categories__is_active=True)
            queryset = queryset.filter(category_filters | Q(pk__in=additional_products.values('pk')))

        search = params.get('search')
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(description__icontains=search)
            )

        if params.get('plant_finder') == 'true':
            queryset = queryset.exclude(plant_placement='', plant_light='', plant_watering='')
            for field in ('plant_placement', 'plant_light', 'plant_watering'):
                if params.get(field):
                    queryset = queryset.filter(**{field: params[field]})

        featured = params.get('is_featured')
        if featured in {'1', 'true', 'True'}:
            queryset = queryset.filter(is_featured=True)

        available = params.get('is_available')
        if available in {'0', 'false', 'False'}:
            queryset = queryset.filter(is_available=False)
        elif available in {'1', 'true', 'True'}:
            queryset = queryset.filter(is_available=True)

        active = params.get('is_active')
        if active in {'0', 'false', 'False'}:
            queryset = queryset.filter(is_active=False)
        elif active in {'1', 'true', 'True'}:
            queryset = queryset.filter(is_active=True)

        try:
            if params.get('min_price') not in (None, ''):
                queryset = queryset.filter(catalog_price__gte=Decimal(params['min_price']))
            if params.get('max_price') not in (None, ''):
                queryset = queryset.filter(catalog_price__lte=Decimal(params['max_price']))
            if params.get('min_rating') not in (None, ''):
                queryset = queryset.filter(average_rating__gte=Decimal(params['min_rating']))
        except (InvalidOperation, TypeError, ValueError):
            pass

        ordering = params.get('ordering')
        allowed_ordering = {
            'created_at',
            '-created_at',
            'base_price',
            '-base_price',
            'name',
            '-name',
            'stock',
            '-stock',
            '-average_rating',
        }
        if ordering in allowed_ordering:
            if ordering.lstrip('-') == 'base_price':
                ordering = ordering.replace('base_price', 'catalog_price')
            queryset = queryset.order_by(ordering, 'pk')
        else:
            scope = params.get('display_order') or 'all'
            if scope == 'all' and category:
                category_record = Category.objects.filter(pk=category_uuid).first() if category_uuid else Category.objects.filter(slug=category).first()
                if category_record:
                    scope = f'category:{category_record.slug}'
            queryset = order_products(queryset, scope)

        return queryset

    @action(detail=False, methods=['get', 'post'])
    def arrangement(self, request):
        scope = request.query_params.get('scope', 'all')
        pool = arrangement_products(scope)
        if request.method == 'POST':
            identifiers = request.data.get('product_ids')
            if not isinstance(identifiers, list) or len(identifiers) > 10000:
                raise ValidationError({'product_ids': 'Provide the ordered product list.'})
            try:
                identifiers = [str(uuid.UUID(str(value))) for value in identifiers]
            except (TypeError, ValueError, AttributeError):
                raise ValidationError({'product_ids': 'Invalid product identifier.'})
            if len(set(identifiers)) != len(identifiers):
                raise ValidationError({'product_ids': 'A product can appear only once.'})
            eligible = {str(identifier) for identifier in pool.values_list('pk', flat=True)}
            if not set(identifiers).issubset(eligible):
                raise ValidationError({'product_ids': 'Some products no longer belong to this list. Reload and try again.'})
            with transaction.atomic():
                ProductArrangement.objects.get_or_create(scope=scope)
                saved = ProductArrangement.objects.select_for_update().get(scope=scope)
                if request.data.get('revision') != saved.revision:
                    return Response({'detail': 'This arrangement changed in another session. Reload before saving.'}, status=409)
                saved.product_ids = identifiers
                saved.revision += 1
                saved.save(update_fields=['product_ids', 'revision'])
        saved = ProductArrangement.objects.filter(scope=scope).first()
        scopes = [{'value': 'all', 'label': 'All Products'}]
        scopes.extend({'value': value, 'label': label} for value, label in HOME_SCOPES)
        for category_record in Category.objects.all():
            scopes.append({'value': f'category:{category_record.slug}', 'label': f'Category · {category_record.name}'})
            if category_record.slug in {'pots-planters', 'cactus-and-succulent', 'flowers',
                                        'lucky-plants', 'garden-balcony-stand', 'gardening-tools', 'seeds'}:
                scopes.append({'value': f'home:category:{category_record.slug}', 'label': f'Homepage category · {category_record.name}'})
        products = []
        for product in order_products(pool, scope).prefetch_related('images'):
            products.append({
                'id': str(product.id), 'name': product.name, 'slug': product.slug,
                'is_active': product.is_active,
                'image_url': self.get_serializer(product).get_image_url(product),
            })
        return Response({'scope': scope, 'revision': saved.revision if saved else 0,
                         'scopes': scopes, 'products': products})

    @transaction.atomic
    def perform_create(self, serializer):
        self.save_catalog_record(serializer)

    @transaction.atomic
    def perform_update(self, serializer):
        self.save_catalog_record(serializer)

    def save_catalog_record(self, serializer):
        raw_options = self.request.data.get('variant_changes', '[]')
        try:
            options = json.loads(raw_options)
        except (TypeError, ValueError):
            raise ValidationError({'variant_changes': 'Invalid product options.'})
        if not isinstance(options, list) or any(not isinstance(row, dict) for row in options):
            raise ValidationError({'variant_changes': 'Expected a list of product options.'})

        image_field = ProductImageSerializer().fields['image']
        for photo in self.request.FILES.getlist('images'):
            try:
                image_field.run_validation(photo)
            except (DjangoValidationError, ValidationError) as error:
                raise ValidationError({'images': f'{photo.name} is not a valid image.'}) from error

        if serializer.instance and options:
            Product.objects.select_for_update().get(pk=serializer.instance.pk)
        product = serializer.save()
        category_changes = self.request.data.get('additional_category_changes')
        if category_changes is not None:
            try:
                category_ids = json.loads(category_changes)
                if not isinstance(category_ids, list):
                    raise ValueError
                category_ids = {uuid.UUID(item) for item in category_ids}
            except (TypeError, ValueError, AttributeError):
                raise ValidationError({'additional_category_changes': 'Invalid additional categories.'})
            categories = Category.objects.filter(pk__in=category_ids)
            if categories.count() != len(category_ids):
                raise ValidationError({'additional_category_changes': 'An additional category no longer exists.'})
            product.additional_categories.set(categories.exclude(pk=product.category_id))
        existing = {str(row.id): row for row in product.variants.all()}
        for index, changes in enumerate(options):
            identifier = changes.get('id')
            variant = existing.get(str(identifier)) if identifier else None
            if identifier and variant is None:
                raise ValidationError({'variant_changes': 'This option does not belong to the product.'})
            payload = {**changes, 'product': product.pk}
            payload.pop('id', None)
            image = self.request.FILES.get(f'variant_image_{index}')
            if image:
                payload['image'] = image
            option = ProductVariantSerializer(variant, data=payload, partial=variant is not None, context=self.get_serializer_context())
            option.is_valid(raise_exception=True)
            option.save()
        product._prefetched_objects_cache = {}

    @action(detail=True, methods=['get'], url_path='variants')
    def list_variants(self, request, slug=None):
        product = self.get_object()
        variants = product.variants.filter(is_active=True)
        serializer = ProductVariantSerializer(variants, many=True, context=self.get_serializer_context())
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='import-demo', permission_classes=[permissions.IsAdminUser])
    def import_demo(self, request):
        if not settings.DEBUG:
            return Response({'detail': 'Demo imports are available in development.'}, status=status.HTTP_403_FORBIDDEN)
        call_command('seed_demo_catalog')
        return Response({'detail': 'RC Flora demo catalog checked and missing sample records added.'})


class ProductVariantViewSet(viewsets.ModelViewSet):
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = ProductVariant.objects.all() if self.request.user.is_staff else ProductVariant.objects.filter(is_active=True)
        product_slug = self.request.query_params.get('product_slug') or self.kwargs.get('product_slug')
        if product_slug:
            qs = qs.filter(product__slug=product_slug)
        product_id = self.request.query_params.get('product')
        if product_id:
            qs = qs.filter(product_id=product_id)
        return qs

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]


class OfferViewSet(viewsets.ModelViewSet):
    queryset = Offer.objects.all()
    serializer_class = OfferSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = Offer.objects.all()
        if self.action == 'list':
            is_homepage = self.request.query_params.get('is_homepage_banner')
            if is_homepage:
                qs = qs.filter(is_homepage_banner=True, is_active=True).exclude(image='')
                return qs
            if self.request.query_params.get('all') and self.request.user.is_staff:
                return qs
        if self.action in ('create', 'update', 'partial_update', 'destroy') or (self.action == 'retrieve' and self.request.user.is_staff):
            return qs
        return qs.filter(is_active=True)


class ProductImageViewSet(viewsets.ModelViewSet):
    queryset = ProductImage.objects.all()
    serializer_class = ProductImageSerializer
    permission_classes = [permissions.IsAdminUser]
    lookup_field = 'id'
    http_method_names = ['delete', 'head', 'options']

    @transaction.atomic
    def perform_destroy(self, instance):
        product = Product.objects.select_for_update().get(pk=instance.product_id)
        cover = product.image and product.image.name == instance.image.name
        instance.delete()
        if cover:
            replacement = product.images.order_by('sort_order', 'created_at').first()
            product.image = replacement.image if replacement else None
            product.save(update_fields=['image'])


class ProductReviewViewSet(viewsets.ModelViewSet):
    queryset = ProductReview.objects.select_related('user__profile')
    serializer_class = ProductReviewSerializer

    def get_queryset(self):
        qs = ProductReview.objects.filter(is_approved=True, product__is_active=True, product__category__is_active=True).select_related('user__profile')
        product = self.request.query_params.get('product')
        if product:
            qs = qs.filter(product_id=product)
        return qs

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def perform_create(self, serializer):
        serializer.save(user=self.request.user, is_approved=False)

    def perform_update(self, serializer):
        if serializer.instance.user != self.request.user and self.request.user.role != 'ADM':
            raise PermissionDenied('You can only edit your own reviews.')
        serializer.save()

    def perform_destroy(self, instance):
        if instance.user != self.request.user and self.request.user.role != 'ADM':
            raise PermissionDenied('You can only delete your own reviews.')
        instance.delete()


class AdBannerViewSet(viewsets.ModelViewSet):
    queryset = AdBanner.objects.all()
    serializer_class = AdBannerSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    lookup_field = 'id'

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy', 'remove_image'):
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        if self.action in ('update', 'partial_update', 'destroy', 'remove_image'):
            return AdBanner.objects.all()
        if self.action == 'list' and self.request.query_params.get('all') and self.request.user.is_staff:
            return AdBanner.objects.all()
        return AdBanner.objects.filter(is_active=True)

    @action(detail=True, methods=['post'])
    def remove_image(self, request, id=None):
        banner = self.get_object()
        if banner.image:
            banner.image.delete(save=False)
            banner.image = None
            banner.save(update_fields=['image'])
        return Response(status=status.HTTP_204_NO_CONTENT)

