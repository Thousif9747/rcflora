from django.contrib import admin

from .models import Enquiry


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ['name', 'topic', 'order_reference', 'status', 'created_at']
    list_filter = ['topic', 'status']
    search_fields = ['name', 'email', 'order_reference']
    readonly_fields = ['name', 'email', 'topic', 'order_reference', 'message', 'created_at']
