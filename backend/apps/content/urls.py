from django.utils import timezone
from rest_framework import permissions, routers, serializers, viewsets

from .models import Article


class ArticleSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Article
        fields = ['slug', 'title', 'summary', 'kind', 'cover', 'cover_alt', 'published_at']


class ArticleDetailSerializer(ArticleSummarySerializer):
    class Meta(ArticleSummarySerializer.Meta):
        fields = ArticleSummarySerializer.Meta.fields + ['body']


class ArticleViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [permissions.AllowAny]
    lookup_field = 'slug'

    def get_queryset(self):
        queryset = Article.objects.filter(published_at__lte=timezone.now())
        kind = self.request.query_params.get('kind')
        return queryset.filter(kind=kind) if kind else queryset

    def get_serializer_class(self):
        return ArticleDetailSerializer if self.action == 'retrieve' else ArticleSummarySerializer


router = routers.DefaultRouter()
router.register('articles', ArticleViewSet, basename='article')
urlpatterns = router.urls
