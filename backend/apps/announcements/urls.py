from django.urls import path
from .views import AnnouncementAdminViewSet, ActiveAnnouncementViewSet

urlpatterns = [
    path('active/', ActiveAnnouncementViewSet.as_view({'get': 'list'})),
    path('admin/', AnnouncementAdminViewSet.as_view({'get': 'list', 'post': 'create'})),
    path('admin/<int:pk>/', AnnouncementAdminViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'})),
]
