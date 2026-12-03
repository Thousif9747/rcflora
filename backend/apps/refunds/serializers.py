from uuid import uuid4

from integrations.image_uploads import validate_upload_image
from rest_framework import serializers
from .models import Refund, RefundStatusHistory


class RefundStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RefundStatusHistory
        fields = '__all__'


class RefundSerializer(serializers.ModelSerializer):
    reason = serializers.CharField(max_length=2000)
    photo = serializers.FileField(required=False, write_only=True)
    has_photo = serializers.SerializerMethodField()

    def get_has_photo(self, obj):
        return bool(obj.photo)

    def validate_photo(self, photo):
        extension = validate_upload_image(photo)
        photo.name = f'{uuid4().hex}.{extension}'
        return photo
    status_history = RefundStatusHistorySerializer(many=True, read_only=True)
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    requested_by_email = serializers.EmailField(source='requested_by.email', read_only=True, default=None)
    requested_by_name = serializers.SerializerMethodField()

    def get_requested_by_name(self, obj):
        if hasattr(obj.requested_by, 'profile') and obj.requested_by.profile.full_name:
            return obj.requested_by.profile.full_name
        return obj.requested_by.email if obj.requested_by else None

    class Meta:
        model = Refund
        fields = [
            'id', 'order', 'payment', 'requested_by', 'requested_by_email', 'requested_by_name',
            'current_status', 'claim_type', 'refund_amount', 'reason', 'refund_method', 'admin_remarks',
            'reviewed_by', 'reviewed_at', 'created_at', 'updated_at',
            'order_number', 'status_history', 'photo', 'has_photo',
        ]
        read_only_fields = [
            'current_status', 'requested_by', 'reviewed_by', 'admin_remarks',
            'refund_method', 'created_at', 'updated_at', 'reviewed_at',
        ]

        extra_kwargs = {'refund_amount': {'required': False}}

    def validate(self, attrs):
        order = attrs['order']
        if order.user_id != self.context['request'].user.id:
            raise serializers.ValidationError({'order': 'Select one of your own orders.'})

        if order.current_status != 'DELIVERED':
            raise serializers.ValidationError({'order': 'Claims can be submitted after delivery.'})

        payment = attrs.get('payment')
        if payment and payment.order_id != order.id:
            raise serializers.ValidationError({'payment': 'Select the payment for this order.'})

        if attrs.get('claim_type') == 'replacement':
            attrs['refund_amount'] = 0
            return attrs

        amount = attrs.setdefault('refund_amount', order.total_amount)
        if amount <= 0 or amount > order.total_amount:
            raise serializers.ValidationError({'refund_amount': 'Enter an amount within the order total.'})
        return attrs
