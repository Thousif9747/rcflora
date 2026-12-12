from django.db import models


class Article(models.Model):
    class Kind(models.TextChoices):
        CARE = 'care', 'Plant care guide'
        JOURNAL = 'journal', 'Journal'
        POLICY = 'policy', 'Store policy'
        FEATURE = 'feature', 'Homepage feature'
        FOUNDER = 'founder', 'Founder story'

    kind = models.CharField(max_length=12, choices=Kind.choices)
    slug = models.SlugField(max_length=160, unique=True)
    title = models.CharField(max_length=180)
    summary = models.CharField(max_length=300)
    body = models.TextField(help_text='Separate paragraphs with a blank line.')
    cover = models.ImageField(upload_to='articles/', blank=True)
    cover_alt = models.CharField(max_length=200, blank=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-published_at', 'pk']

    def __str__(self):
        return self.title


class StoreLocation(models.Model):
    name = models.CharField(max_length=120, default='RC Flora')
    address = models.TextField(blank=True)
    maps_url = models.URLField(blank=True)
    opening_hours = models.CharField(max_length=200, blank=True)
    phone = models.CharField(max_length=25, blank=True)
