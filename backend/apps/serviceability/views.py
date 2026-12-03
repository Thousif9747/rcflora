from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .serializers import ServiceabilityCheckSerializer
from .services import check_coordinate_serviceability, check_postal_code_serviceability


class ServiceabilityCheckView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'serviceability'

    def post(self, request):
        serializer = ServiceabilityCheckSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if data.get('postal_code'):
            result = check_postal_code_serviceability(data['postal_code'])
        else:
            result = check_coordinate_serviceability(data['latitude'], data['longitude'])
        return Response(result, status=status.HTTP_200_OK)
