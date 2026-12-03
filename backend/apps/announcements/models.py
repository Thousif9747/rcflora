from django.db import models

class Announcement(models.Model):
    text = models.CharField(max_length=500)
    is_active = models.BooleanField(default=True)
    link_url = models.URLField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ('display_order', '-created_at')
