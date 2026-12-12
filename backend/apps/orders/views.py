from django.conf import settings
from collections import Counter
import json
import uuid
from django.utils import timezone
from django.utils.dateparse import parse_date
from decimal import Decimal
from django.db import transaction
from django.db.models import F, Exists, OuterRef, Count, Sum, Q
from django.db.models.functions import TruncMonth
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import mixins, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as RestValidationError
from rest_framework.response import Response
from .models import Order, OrderItem, OrderStatusHistory, DeliveryAssignment
from .serializers import OrderSerializer
from apps.accounts.serializers import AdminUserSerializer
from apps.commerce.models import CartItem
from apps.commerce.utils import get_best_offer
from apps.payments.models import Payment
from apps.catalog.models import Product, ProductVariant
from apps.accounts.models import User
from apps.serviceability.services import check_postal_code_serviceability
from rest_framework.views import APIView
from django.utils.crypto import salted_hmac
from apps.accounts.serializers import normalize_indian_phone


class GuestOrderView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'login'

    def guest_email(self, key):
        digest = salted_hmac('guest-checkout', str(key)).hexdigest()
        return f'{digest}@guest.rcflora.invalid'

    def get(self, request, key):
        order = Order.objects.filter(user__email=self.guest_email(key)).first()
        if order is None:
            return Response({'detail': 'Order not found.'}, status=404)
        data = OrderSerializer(order, context={'request': request}).data
        from apps.payments.serializers import PaymentSerializer
        data['payment_details'] = PaymentSerializer(order.payment, context={'request': request}).data
        return Response(data)

    @transaction.atomic
    def post(self, request, key):
        required = ['shipping_full_name', 'shipping_address', 'shipping_city', 'shipping_state', 'shipping_postal_code']
        if any(not isinstance(request.data.get(field), str) or not request.data[field].strip()
               or len(request.data[field]) > 255 for field in required):
            raise RestValidationError({'detail': 'Complete all delivery address fields.'})
        phone = normalize_indian_phone(request.data.get('shipping_phone', ''))
        if not phone:
            raise RestValidationError({'detail': 'Enter a valid Indian mobile number.'})
        user, _ = User.objects.get_or_create(
            email=self.guest_email(key), defaults={'is_active': False, 'phone': phone},
        )
        User.objects.select_for_update().get(pk=user.pk)
        existing = Order.objects.filter(user=user).first()
        if existing:
            return Response(OrderSerializer(existing, context={'request': request}).data)
        request.user = user
        view = OrderViewSet()
        view.request = request
        view.format_kwarg = None
        response = view.create(request)
        if response.status_code != 201:
            transaction.set_rollback(True)
        return response


class GuestPaymentProofView(GuestOrderView):
    http_method_names = ['post', 'options']
    def post(self, request, key):
        order = Order.objects.filter(user__email=self.guest_email(key)).first()
        if order is None:
            return Response({'detail': 'Order not found.'}, status=404)
        from apps.payments.views import PaymentViewSet
        request.user = order.user
        view = PaymentViewSet()
        view.request = request
        view.format_kwarg = None
        view.get_object = lambda: order.payment
        return view.upload_proof(request, pk=order.payment.pk)


def generate_order_number():
    date_part = timezone.localdate().strftime('%Y%m%d')
    unique_part = str(uuid.uuid4().hex[:6].upper())
    return f'RCF-{date_part}-{unique_part}'


class OrderViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Order.objects.all()
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        prefetch = ['items', 'status_history', 'delivery_assignments__assigned_to__profile']
        qs = Order.objects.all().prefetch_related(*prefetch)

        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(current_status=status_filter)

        date_from = self.request.query_params.get('date_from')
        if date_from:
            qs = qs.filter(created_at__gte=date_from)
        date_to = self.request.query_params.get('date_to')
        if date_to:
            qs = qs.filter(created_at__lte=date_to)

        if self.request.user.role == 'ADM':
            customer = self.request.query_params.get('customer')
            if customer:
                qs = qs.filter(user__email__icontains=customer)
            return qs

        if self.request.user.role == 'DLV':
            assigned = DeliveryAssignment.objects.filter(
                order_id=OuterRef('id'),
                assigned_to=self.request.user,
            )
            return qs.filter(Exists(assigned))

        return qs.filter(user=self.request.user)

    def _resolve_shipping_address(self, request):
        address_id = request.data.get('address_id')
        if address_id:
            profile = request.user.profile
            for a in profile.addresses:
                if a.get('id') == address_id:
                    return {
                        'shipping_address_line1': a.get('address', ''),
                        'shipping_city': a.get('city', ''),
                        'shipping_state': a.get('state', ''),
                        'shipping_postal_code': a.get('postal_code', ''),
                        'shipping_country': a.get('country', 'India'),
                    }
        return {
            'shipping_address_line1': request.data.get('shipping_address', ''),
            'shipping_city': request.data.get('shipping_city', ''),
            'shipping_state': request.data.get('shipping_state', ''),
            'shipping_postal_code': request.data.get('shipping_postal_code', ''),
            'shipping_country': request.data.get('shipping_country', 'India'),
        }

    @transaction.atomic
    def _build_order_items_from_cart(self, cart_items):
        """Build order_items_data from cart items (existing flow)."""
        subtotal = Decimal('0')
        total_discount = Decimal('0')
        order_items_data = []

        for cart_item in cart_items:
            base_price = cart_item.variant.price if cart_item.variant else cart_item.product.base_price
            variant_name = cart_item.variant.name if cart_item.variant else ''
            subtotal += base_price * cart_item.quantity
            offer, per_unit_discount = get_best_offer(cart_item.product)
            per_unit_discount = Decimal(str(per_unit_discount))
            discounted_unit = base_price - per_unit_discount
            if discounted_unit < 0:
                discounted_unit = Decimal('0')
            item_discount = (per_unit_discount * cart_item.quantity).quantize(Decimal('0.01'))
            total_discount += item_discount
            order_items_data.append({
                'cart_item': cart_item,
                'offer': offer,
                'unit_price': discounted_unit.quantize(Decimal('0.01')),
                'line_total': (discounted_unit * cart_item.quantity).quantize(Decimal('0.01')),
                'discount_amount': item_discount,
                'variant_name': variant_name,
            })

        return subtotal, total_discount, order_items_data

    def _build_order_items_from_request(self, request):
        """Build order_items_data from request data (direct / Buy Now checkout)."""
        raw_items = request.data.getlist('items') if hasattr(request.data, 'getlist') else request.data.get('items', [])
        if isinstance(raw_items, str):
            raw_items = [raw_items]

        subtotal = Decimal('0')
        total_discount = Decimal('0')
        order_items_data = []

        for raw in raw_items:
            if isinstance(raw, str):
                try:
                    data = json.loads(raw)
                except json.JSONDecodeError:
                    continue
            else:
                data = raw

            if not isinstance(data, dict):
                raise RestValidationError({'detail': 'Invalid cart item.'})
            product_id = data.get('product')
            product_slug = data.get('product_slug')
            try:
                quantity = int(data.get('quantity', 1))
            except (TypeError, ValueError):
                raise RestValidationError({'detail': 'Enter a valid item quantity.'})
            variant_id = data.get('variant')
            if (not product_id and not product_slug) or quantity < 1:
                continue

            product = None
            if product_id:
                try:
                    product = Product.objects.select_related('category').filter(id=product_id).first()
                except (DjangoValidationError, ValueError, TypeError):
                    # Local/demo catalog entries use numeric IDs. Their slug is
                    # stable and maps to the imported backend product.
                    product = None
            if product is None and product_slug:
                product = Product.objects.select_related('category').filter(slug=product_slug).first()
            if product is None or not (product.is_active and product.is_available and product.category.is_active):
                raise RestValidationError({
                    'detail': f'The product "{product_slug or product_id}" is not available. Please refresh your cart.'
                })

            # Resolve variant pricing
            variant = None
            variant_name = ''
            base_price = product.base_price
            if variant_id:
                try:
                    variant = ProductVariant.objects.filter(
                        id=variant_id,
                        product=product,
                        is_active=True,
                    ).first()
                except (DjangoValidationError, ValueError, TypeError):
                    # Display-only option IDs are not persisted variants.
                    variant = None
                if variant is None:
                    raise RestValidationError({'detail': 'The selected option is unavailable. Please refresh your cart.'})
                base_price = variant.price
                variant_name = variant.name

            subtotal += base_price * quantity

            offer, per_unit_discount = get_best_offer(product)
            per_unit_discount = Decimal(str(per_unit_discount))
            discounted_unit = base_price - per_unit_discount
            if discounted_unit < 0:
                discounted_unit = Decimal('0')
            item_discount = (per_unit_discount * quantity).quantize(Decimal('0.01'))
            total_discount += item_discount

            # Build a lightweight cart-item-like object
            class DirectItem:
                pass
            cart_item = DirectItem()
            cart_item.product = product
            cart_item.product_id = product.id
            cart_item.quantity = quantity
            cart_item.variant = variant

            order_items_data.append({
                'cart_item': cart_item,
                'offer': offer,
                'unit_price': discounted_unit.quantize(Decimal('0.01')),
                'line_total': (discounted_unit * quantity).quantize(Decimal('0.01')),
                'discount_amount': item_discount,
                'variant_name': variant_name,
            })

        return subtotal, total_discount, order_items_data

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        User.objects.select_for_update().get(pk=request.user.pk)
        payment_method = request.data.get('payment_method', settings.CHECKOUT_PAYMENT_METHOD)
        from apps.payments.configuration import available_payment_methods
        if payment_method not in available_payment_methods():
            raise RestValidationError({'payment_method': 'This payment method is currently unavailable. Refresh checkout and try again.'})

        gift_note = request.data.get('gift_note', '')
        if not isinstance(gift_note, str) or len(gift_note.strip()) > 220:
            raise RestValidationError({'gift_note': 'Gift notes must be text and up to 220 characters.'})

        customer_gst = getattr(request.user.profile, 'gst_number', '') if hasattr(request.user, 'profile') else ''
        admin_user = User.objects.filter(
            role='ADM',
            is_active=True,
            profile__gst_number__gt=''
        ).select_related('profile').first()
        admin_gst = admin_user.profile.gst_number if admin_user else ''

        cart_items = CartItem.objects.filter(user=request.user).select_related('product', 'variant')
        request_items = request.data.getlist('items') if hasattr(request.data, 'getlist') else request.data.get('items', [])
        has_request_items = bool(request_items)

        if cart_items.exists() and not has_request_items:
            subtotal, total_discount, order_items_data = self._build_order_items_from_cart(cart_items)
        else:
            subtotal, total_discount, order_items_data = self._build_order_items_from_request(request)
            if not order_items_data:
                return Response({'detail': 'Cart is empty'}, status=status.HTTP_400_BAD_REQUEST)

        net_items_total = subtotal - total_discount
        if net_items_total < 0:
            net_items_total = Decimal('0')

        # Product and offer prices include 18% GST. These fields disclose the
        # included 9% components; they must not increase the payable amount.
        cgst = (net_items_total * Decimal('9') / Decimal('118')).quantize(Decimal('0.01'))
        sgst = (net_items_total * Decimal('9') / Decimal('118')).quantize(Decimal('0.01'))


        # Recheck the final delivery address before reserving stock or creating
        # an order. Browser-side location checks are informative only.
        addr = self._resolve_shipping_address(request)
        serviceability = check_postal_code_serviceability(
            addr.get('shipping_postal_code', '')
        )
        if not serviceability['serviceable']:
            return Response(
                {
                    'detail': serviceability['message'],
                    'code': serviceability['code'],
                    'serviceability': serviceability,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        shipping_fee = Decimal((serviceability.get('area') or {}).get('delivery_fee') or '0')
        total_amount = (net_items_total + shipping_fee).quantize(Decimal('0.01'))

        product_quantities = Counter()
        variant_quantities = Counter()
        for data in order_items_data:
            item = data['cart_item']
            if not (item.product.is_active and item.product.is_available and item.product.category.is_active):
                raise RestValidationError({'detail': 'An item is no longer available.'})
            if item.variant:
                variant_quantities[item.variant.pk] += item.quantity
            else:
                product_quantities[item.product_id] += item.quantity

        for model, quantities in ((Product, product_quantities), (ProductVariant, variant_quantities)):
            records = model.objects.select_for_update().filter(pk__in=quantities).order_by('pk')
            if len(records) != len(quantities) or any(
                not record.is_active or record.stock < quantities[record.pk] for record in records
            ):
                raise RestValidationError({'detail': 'An item is out of stock. Please update your cart.'})
            for record in records:
                record.stock -= quantities[record.pk]
                record.save(update_fields=['stock'])
        order_number = generate_order_number()
        profile = getattr(request.user, 'profile', None)
        order = Order.objects.create(
            user=request.user,
            order_number=order_number,
            current_status='PENDING',
            subtotal=subtotal,
            discount_amount=total_discount,
            cgst_amount=cgst,
            sgst_amount=sgst,
            customer_gst_number=customer_gst,
            admin_gst_number=admin_gst,
            gift_note=gift_note.strip(),
            shipping_fee=shipping_fee,
            total_amount=total_amount,
            shipping_full_name=request.data.get('shipping_full_name', profile.full_name if profile else ''),
            shipping_phone=request.data.get('shipping_phone', request.user.phone),
            shipping_address_line1=addr.get('shipping_address_line1', ''),
            shipping_address_line2=addr.get('shipping_address_line2', ''),
            shipping_city=addr.get('shipping_city', ''),
            shipping_state=addr.get('shipping_state', ''),
            shipping_postal_code=addr.get('shipping_postal_code', ''),
            shipping_country=addr.get('shipping_country', 'India'),
        )

        for data in order_items_data:
            OrderItem.objects.create(
                order=order,
                variant_id=getattr(data['cart_item'].variant, 'pk', None),
                product_id=data['cart_item'].product_id,
                product_name=data['cart_item'].product.name,
                product_slug=data['cart_item'].product.slug,
                unit_price=data['unit_price'],
                quantity=data['cart_item'].quantity,
                line_total=data['line_total'],
                applied_offer_id=data['offer'].id if data['offer'] else None,
                applied_offer_name=data['offer'].name if data['offer'] else '',
                discount_amount=data['discount_amount'],
                variant_name=data.get('variant_name', ''),
            )

        OrderStatusHistory.objects.create(
            order=order,
            to_status='PENDING',
            changed_by=request.user,
            remarks='Order placed',
        )

        if payment_method == 'cod':
            payment = Payment.objects.create(
                order=order,
                expected_amount=total_amount,
                current_status='COD',
                chosen_method='cod',
                qr_reference=f'COD-{uuid.uuid4().hex[:8].upper()}',
                expires_at=timezone.now(),
            )
        else:
            payment = Payment.objects.create(
                order=order,
                expected_amount=total_amount,
                chosen_method='online',
                qr_reference=f'QR-{uuid.uuid4().hex[:8].upper()}',
                expires_at=timezone.now(),
            )

            config_payment = Payment.objects.filter(order__isnull=True).first()
            if config_payment:
                payment.qr_code_image = config_payment.qr_code_image
                payment.upi_id = config_payment.upi_id
                payment.payment_details = config_payment.payment_details
                payment.save()

        cart_items.delete()

        serializer = self.get_serializer(order)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def reorder(self, request, pk=None):
        order = self.get_object()

        if order.user != request.user:
            return Response({'detail': 'Not your order'}, status=status.HTTP_403_FORBIDDEN)

        if order.current_status != 'DELIVERED':
            return Response({'detail': 'Only delivered orders can be reordered'}, status=status.HTTP_400_BAD_REQUEST)

        CartItem.objects.filter(user=request.user).delete()

        added = []
        skipped = []

        for item in order.items.all():
            product = Product.objects.filter(id=item.product_id).first()

            if not product or not product.is_active or not product.is_available or product.stock < 1:
                skipped.append({'product_name': item.product_name, 'reason': 'No longer available'})
                continue

            qty = item.quantity
            if product.stock < qty:
                skipped.append({'product_name': product.name, 'reason': f'Only {product.stock} in stock (ordered {qty})'})
                qty = product.stock

            cart_item, created = CartItem.objects.get_or_create(
                user=request.user,
                product=product,
                defaults={'quantity': qty},
            )
            if not created:
                cart_item.quantity += qty
                cart_item.save()

            added.append({'product_name': product.name, 'quantity': cart_item.quantity})

        cart_count = CartItem.objects.filter(user=request.user).count()

        return Response({
            'added': added,
            'skipped': skipped,
            'cart_count': cart_count,
        })

    def _is_cod_order(self, order):
        try:
            return order.payment.chosen_method == 'cod'
        except Exception:
            return False

    def _update_delivery_assignment(self, order, status, user):
        """Update the active DeliveryAssignment based on status transition."""
        active = order.delivery_assignments.filter(completed_at__isnull=True).first()
        if not active:
            return
        now = timezone.now()
        if status == 'SHIPPED':
            if not active.started_at:
                active.started_at = now
                active.save(update_fields=['started_at'])
        elif status == 'DELIVERED':
            active.completed_at = now
            if not active.started_at:
                active.started_at = now
            active.save(update_fields=['completed_at', 'started_at'])

    @action(detail=True, methods=['patch'])
    @transaction.atomic
    def update_status(self, request, pk=None):
        if request.user.role not in {'ADM', 'DLV'}:
            return Response({'detail': 'Only staff and assigned delivery partners can update orders.'}, status=status.HTTP_403_FORBIDDEN)
        order = Order.objects.select_for_update().get(pk=self.get_object().pk)
        new_status = request.data.get('status')
        if new_status not in dict(Order.STATUS_CHOICES):
            return Response({'detail': 'Invalid status'}, status=status.HTTP_400_BAD_REQUEST)

        old_status = order.current_status
        user_role = request.user.role

        if user_role == 'DLV':
            active = order.delivery_assignments.filter(assigned_to=request.user, completed_at__isnull=True)
            if not active.exists():
                return Response({'detail': 'This order is not assigned to you'}, status=status.HTTP_403_FORBIDDEN)
            allowed_dlv = [('PROCESSING', 'SHIPPED'), ('SHIPPED', 'DELIVERED')]
            if (old_status, new_status) not in allowed_dlv:
                return Response({'detail': f'You can only transition {", ".join(f"{a}→{b}" for a,b in allowed_dlv)}'}, status=status.HTTP_400_BAD_REQUEST)

        is_cod = self._is_cod_order(order)

        if is_cod:
            allowed_cod_transitions = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']
            if new_status not in allowed_cod_transitions:
                return Response({'detail': 'Invalid status transition for COD order'}, status=status.HTTP_400_BAD_REQUEST)

        if new_status == old_status:
            return Response(self.get_serializer(order).data)
        order.current_status = new_status

        transitions = {
            'PENDING': {'CANCELLED', 'PROCESSING'} if is_cod else {'CANCELLED'},
            'PAYMENT_UPLOADED': {'CANCELLED'},
            'PAYMENT_APPROVED': {'PROCESSING'},
            'PAYMENT_REJECTED': {'CANCELLED'},
            'PROCESSING': {'SHIPPED', 'CANCELLED'} if is_cod else {'SHIPPED'},
            'SHIPPED': {'DELIVERED'},
        }
        if new_status not in transitions.get(old_status, set()):
            return Response({'detail': 'This order cannot move to the requested status.'}, status=status.HTTP_400_BAD_REQUEST)

        if new_status == 'CANCELLED':
            for item in order.items.all():
                if item.variant_id:
                    ProductVariant.objects.filter(pk=item.variant_id).update(stock=F('stock') + item.quantity)
                else:
                    Product.objects.filter(pk=item.product_id).update(stock=F('stock') + item.quantity)
        self._update_delivery_assignment(order, new_status, request.user)

        order.save()

        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status=new_status,
            changed_by=request.user,
            remarks=request.data.get('remarks', ''),
        )

        order.refresh_from_db()
        serializer = self.get_serializer(order)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def assign_delivery(self, request, pk=None):
        if request.user.role != 'ADM':
            return Response({'detail': 'Only admins can assign deliveries'}, status=status.HTTP_403_FORBIDDEN)
        order = Order.objects.select_for_update().get(pk=self.get_object().pk)
        delivery_person_id = request.data.get('delivery_person_id')
        if not delivery_person_id:
            return Response({'detail': 'delivery_person_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        from apps.accounts.models import User
        try:
            person = User.objects.get(id=delivery_person_id, role='DLV', is_active=True)
        except User.DoesNotExist:
            return Response({'detail': 'Delivery person not found'}, status=status.HTTP_404_NOT_FOUND)

        old_status = order.current_status
        ready = old_status in {'PAYMENT_APPROVED', 'PROCESSING'} or (old_status == 'PENDING' and self._is_cod_order(order))
        if not ready:
            return Response({'detail': 'Only orders ready for fulfilment can be assigned.'}, status=status.HTTP_400_BAD_REQUEST)

        active = order.delivery_assignments.filter(completed_at__isnull=True).first()
        if active and active.assigned_to_id == person.pk:
            return Response(self.get_serializer(order).data)
        if active:
            active.completed_at = timezone.now()
            active.save(update_fields=['completed_at'])
        if old_status != 'PROCESSING':
            order.current_status = 'PROCESSING'
            order.save(update_fields=['current_status', 'updated_at'])
        DeliveryAssignment.objects.create(
            order=order,
            assigned_to=person,
            assigned_by=request.user,
        )

        if old_status != 'PROCESSING':
            OrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status='PROCESSING',
                changed_by=request.user,
                remarks=f'Assigned to {person.email}',
            )

        order.refresh_from_db()
        serializer = self.get_serializer(order)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def my_deliveries(self, request):
        if request.user.role != 'DLV':
            return Response({'detail': 'Only delivery persons can access this'}, status=status.HTTP_403_FORBIDDEN)
        from django.utils import timezone
        today = timezone.now().date()
        assigned_ids = DeliveryAssignment.objects.filter(assigned_to=request.user).values('order_id')
        orders = Order.objects.filter(id__in=assigned_ids).distinct().prefetch_related('items', 'status_history', 'delivery_assignments__assigned_to__profile')

        stats = {
            'assigned_today': orders.filter(
                delivery_assignments__assigned_to=request.user,
                delivery_assignments__created_at__date=today,
            ).distinct().count(),
            'active': orders.exclude(current_status__in=['DELIVERED', 'CANCELLED']).count(),
            'completed_today': orders.filter(
                current_status='DELIVERED',
                delivery_assignments__assigned_to=request.user,
                delivery_assignments__completed_at__date=today,
            ).distinct().count(),
        }

        serializer = self.get_serializer(orders, many=True)
        return Response({'orders': serializer.data, 'stats': stats})

    @action(detail=False, methods=['get'])
    def delivery_persons(self, request):
        if request.user.role != 'ADM':
            return Response({'detail': 'Only admins can view delivery persons'}, status=status.HTTP_403_FORBIDDEN)
        from apps.accounts.models import User
        persons = User.objects.filter(role='DLV').select_related('profile')
        serializer = AdminUserSerializer(persons, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def analytics(self, request):
        if request.user.role != 'ADM':
            return Response({'detail': 'Only admins can access analytics'}, status=status.HTTP_403_FORBIDDEN)

        # Parse filter params
        raw_from = request.query_params.get('from')
        raw_to = request.query_params.get('to')
        try:
            date_from = parse_date(raw_from) if raw_from else None
            date_to = parse_date(raw_to) if raw_to else None
        except ValueError:
            return Response({'detail': 'Enter valid filter dates.'}, status=status.HTTP_400_BAD_REQUEST)
        if (raw_from and not date_from) or (raw_to and not date_to) or (date_from and date_to and date_from > date_to):
            return Response({'detail': 'Enter a valid date range.'}, status=status.HTTP_400_BAD_REQUEST)
        status_filter = request.query_params.get('status')

        qs = Order.objects.all()
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)
        if status_filter:
            qs = qs.filter(current_status=status_filter)

        # ── Summary ──
        summary_data = qs.aggregate(
            total_revenue=Sum('total_amount'),
            total_orders=Count('id'),
        )
        total_orders = summary_data['total_orders'] or 0
        total_revenue = summary_data['total_revenue'] or 0
        avg_order_value = total_revenue / total_orders if total_orders else 0
        summary = {
            'total_revenue': float(total_revenue),
            'total_orders': total_orders,
            'avg_order_value': float(round(avg_order_value, 2)),
        }
        cod = Payment.objects.filter(order__in=qs, chosen_method__iexact='cod').aggregate(
            pending=Count('id', filter=Q(current_status='COD')),
            collected=Count('id', filter=Q(current_status='COLLECTED')),
            collected_amount=Sum('expected_amount', filter=Q(current_status='COLLECTED')),
        )

        # ── Products stats ──
        active_products = Product.objects.filter(is_active=True).count()
        total_products = Product.objects.count()
        out_of_stock = Product.objects.filter(stock=0).count()
        products = {
            'active': active_products,
            'total': total_products,
            'out_of_stock': out_of_stock,
        }

        # ── Users stats ──
        from apps.accounts.models import User
        total_users = User.objects.count()
        if date_from:
            new_users = User.objects.filter(date_joined__date__gte=date_from).count()
        else:
            new_users = User.objects.count()
        users = {
            'total': total_users,
            'new': new_users,
        }

        # ── Status breakdown ──
        status_breakdown = []
        for code, _ in Order.STATUS_CHOICES:
            count = qs.filter(current_status=code).count()
            if count > 0:
                status_breakdown.append({'status': code, 'count': count})

        # ── Monthly revenue ──
        monthly_qs = (
            qs
            .annotate(month=TruncMonth('created_at'))
            .values('month')
            .annotate(
                revenue=Sum('total_amount'),
                count=Count('id'),
            )
            .order_by('month')
        )
        monthly_revenue = [
            {
                'month': item['month'].strftime('%b %Y') if item['month'] else 'N/A',
                'revenue': float(item['revenue'] or 0),
                'count': item['count'],
            }
            for item in monthly_qs
        ]

        # ── Top products ──
        top_products_qs = (
            OrderItem.objects
            .filter(order__in=qs)
            .values('product_id', 'product_name', 'product_slug')
            .annotate(
                total_qty=Sum('quantity'),
                total_revenue=Sum('line_total'),
            )
            .order_by('-total_qty')[:10]
        )
        top_products = [
            {
                'product_id': str(item['product_id']),
                'product_name': item['product_name'],
                'product_slug': item['product_slug'],
                'total_qty': item['total_qty'],
                'total_revenue': float(item['total_revenue'] or 0),
            }
            for item in top_products_qs
        ]

        # ── Recent orders ──
        recent = qs.order_by('-created_at')[:10]
        serializer = OrderSerializer(recent, many=True, context={'request': request})

        return Response({
            'summary': summary,
            'cod': {**cod, 'collected_amount': float(cod['collected_amount'] or 0)},
            'products': products,
            'users': users,
            'status_breakdown': status_breakdown,
            'monthly_revenue': monthly_revenue,
            'top_products': top_products,
            'recent_orders': serializer.data,
        })
