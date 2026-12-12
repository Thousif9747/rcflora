from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register('', views.OrderViewSet)

urlpatterns = [
    path('guest/<uuid:key>/payment-proof/', views.GuestPaymentProofView.as_view(), name='guest-payment-proof'),
    path('guest/<uuid:key>/', views.GuestOrderView.as_view(), name='guest-order'),
    path('', include(router.urls)),
]
