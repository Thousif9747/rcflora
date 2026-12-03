from django.contrib import admin

from .models import Article


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    list_display = ['title', 'kind', 'published_at', 'updated_at']
    list_filter = ['kind']
    search_fields = ['title', 'summary', 'body']
    prepopulated_fields = {'slug': ('title',)}
