from uuid import UUID

from django.db import transaction
from django.http import FileResponse
from rest_framework import mixins, viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from django.utils import timezone
from .models import Refund, RefundStatusHistory
from .serializers import RefundSerializer


class RefundViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Refund.objects.all()
    serializer_class = RefundSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = Refund.objects.select_related('order', 'requested_by__profile').prefetch_related('status_history').order_by('-created_at', 'pk')
        if self.request.query_params.get('order'):
            try:
                qs = qs.filter(order_id=UUID(self.request.query_params['order']))
            except ValueError as error:
                raise ValidationError({'order': 'Invalid order ID.'}) from error
        if self.request.user.role == 'ADM':
            status_filter = self.request.query_params.get('status')
            if status_filter:
                qs = qs.filter(current_status=status_filter)
            return qs
        return qs.filter(requested_by=self.request.user)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = serializer.validated_data['order']
        order = type(order).objects.select_for_update().get(pk=order.pk)
        if Refund.objects.filter(order=order).exists():
            return Response(
                {'detail': 'A refund request already exists for this order.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save(requested_by=request.user, current_status='REQUESTED')
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='photo')
    def photo(self, request, pk=None):
        claim = self.get_object()
        if not claim.photo:
            return Response(status=status.HTTP_404_NOT_FOUND)
        try:
            stream = claim.photo.open('rb')
        except FileNotFoundError:
            return Response(status=status.HTTP_404_NOT_FOUND)
        response = FileResponse(
            stream, as_attachment=True,
            filename=claim.photo.name.rsplit('/', 1)[-1],
            content_type='application/octet-stream',
        )
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        return response

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def review(self, request, pk=None):
        if request.user.role != 'ADM':
            return Response({'detail': 'Only admins can review refunds'}, status=status.HTTP_403_FORBIDDEN)

        refund = Refund.objects.select_for_update().get(pk=self.get_object().pk)
        decision = request.data.get('decision')
        remarks = request.data.get('remarks', '')
        refund_method = request.data.get('refund_method')

        if decision not in ('APPROVED', 'REJECTED'):
            return Response({'detail': 'Decision must be APPROVED or REJECTED'}, status=status.HTTP_400_BAD_REQUEST)

        if refund.current_status not in {'REQUESTED', 'UNDER_REVIEW'}:
            return Response({'detail': 'This claim has already been reviewed.'}, status=status.HTTP_400_BAD_REQUEST)
        if decision == 'REJECTED' and not str(remarks).strip():
            return Response({'detail': 'Enter a rejection reason.'}, status=status.HTTP_400_BAD_REQUEST)
        if refund_method and refund_method not in dict(Refund.METHOD_CHOICES):
            return Response({'detail': 'Invalid refund method.'}, status=status.HTTP_400_BAD_REQUEST)

        old_status = refund.current_status
        refund.current_status = decision
        refund.admin_remarks = remarks
        refund.reviewed_by = request.user
        refund.reviewed_at = timezone.now()
        if refund_method:
            refund.refund_method = refund_method
        refund.save()

        RefundStatusHistory.objects.create(
            refund=refund,
            from_status=old_status,
            to_status=decision,
            changed_by=request.user,
            remarks=remarks,
        )

        serializer = self.get_serializer(refund)
        return Response(serializer.data)

    @transaction.atomic
    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        if request.user.role != 'ADM':
            return Response({'detail': 'Only admins can complete refunds'}, status=status.HTTP_403_FORBIDDEN)

        refund = Refund.objects.select_for_update().get(pk=self.get_object().pk)
        remarks = request.data.get('remarks', '')

        if refund.current_status != 'APPROVED':
            return Response(
                {'detail': 'Only approved refunds can be marked as completed'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_status = refund.current_status
        refund.current_status = 'COMPLETED'
        if remarks:
            refund.admin_remarks = (refund.admin_remarks or '') + ('\n' + remarks if refund.admin_remarks else remarks)
        refund.save()

        RefundStatusHistory.objects.create(
            refund=refund,
            from_status=old_status,
            to_status='COMPLETED',
            changed_by=request.user,
            remarks=remarks,
        )

        serializer = self.get_serializer(refund)
        return Response(serializer.data)
