from django.db import transaction
from rest_framework.decorators import action
from apps.accounts.models import User
from apps.catalog.models import Product, ProductVariant
from rest_framework import serializers, viewsets, permissions, status
from rest_framework.response import Response
from .models import CartItem, WishlistItem
from .serializers import CartItemSerializer, WishlistItemSerializer


class SyncCartLine(serializers.Serializer):
    product = serializers.UUIDField()
    variant = serializers.UUIDField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=0, max_value=10000)


class CartItemViewSet(viewsets.ModelViewSet):
    queryset = CartItem.objects.all()
    serializer_class = CartItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return CartItem.objects.filter(user=self.request.user).select_related('product', 'product__category', 'variant').order_by('created_at', 'pk')

    @action(detail=False, methods=['get', 'post'])
    @transaction.atomic
    def sync(self, request):
        queryset = self.get_queryset()
        if request.method == 'POST':
            User.objects.select_for_update().get(pk=request.user.pk)
            operation = request.data.get('operation')
            if operation not in ('merge', 'set'):
                raise serializers.ValidationError({'detail': 'Invalid cart operation.'})
            payload = SyncCartLine(data=request.data.get('items'), many=True, max_length=100)
            payload.is_valid(raise_exception=True)

            for line in payload.validated_data:
                variant_id = line.get('variant')
                match = queryset.filter(product_id=line['product'], variant_id=variant_id)
                if operation == 'set' and line['quantity'] == 0:
                    match.delete()
                    continue
                product = Product.objects.select_related('category').filter(pk=line['product']).first()
                variant = ProductVariant.objects.filter(pk=variant_id, product=product, is_active=True).first() if variant_id else None
                available = product and product.is_active and product.is_available and product.category.is_active
                stock = (variant.stock if variant else product.stock) if available else 0
                if variant_id and not variant:
                    stock = 0
                item = match.first()
                quantity = line['quantity']
                if operation == 'merge':
                    quantity = max(min(quantity, stock), item.quantity if item else 0)
                elif quantity > stock:
                    raise serializers.ValidationError({'detail': 'The selected quantity is no longer in stock.'})
                if item and item.quantity != quantity:
                    item.quantity = quantity
                    item.save(update_fields=['quantity', 'updated_at'])
                elif not item and quantity:
                    CartItem.objects.create(user=request.user, product=product, variant=variant, quantity=quantity)

        return Response(self.get_serializer(queryset, many=True).data)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            self.perform_create(serializer)
            headers = self.get_success_headers(serializer.data)
            return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)
        except serializers.ValidationError as e:
            if '__QTY_UPDATED__' in str(e):
                product_id = request.data.get('product')
                item = CartItem.objects.get(user=request.user, product_id=product_id)
                reserializer = self.get_serializer(item)
                return Response(reserializer.data, status=status.HTTP_200_OK)
            raise


class WishlistItemViewSet(viewsets.ModelViewSet):
    queryset = WishlistItem.objects.all()
    serializer_class = WishlistItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return WishlistItem.objects.filter(user=self.request.user)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.validated_data['product']
        if not (product.is_active and product.category.is_active):
            raise serializers.ValidationError({'product': 'This product is unavailable.'})
        item, created = WishlistItem.objects.get_or_create(user=request.user, product=product)
        return Response(
            self.get_serializer(item).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )