from django.core.validators import RegexValidator
import uuid
from django.conf import settings
from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator


class Category(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to='categories/', blank=True, null=True)
    parent = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='children')
    is_active = models.BooleanField(default=True)
    display_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_category'
        ordering = ['display_order', 'name']

    def __str__(self):
        return self.name


class ProductArrangement(models.Model):
    scope = models.CharField(max_length=180, unique=True)
    product_ids = models.JSONField(default=list)
    revision = models.PositiveIntegerField(default=0)


class Product(models.Model):
    class Placement(models.TextChoices):
        INDOOR = 'indoor', 'Indoors'
        BALCONY = 'balcony', 'Balcony'
        OUTDOOR = 'outdoor', 'Outdoors'

    class Light(models.TextChoices):
        LOW = 'low', 'Low light'
        INDIRECT = 'indirect', 'Indirect light'
        DIRECT = 'direct', 'Direct sun'

    class Watering(models.TextChoices):
        OCCASIONAL = 'occasional', 'Occasional'
        MODERATE = 'moderate', 'Moderate'
        FREQUENT = 'frequent', 'Frequent'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='products')
    additional_categories = models.ManyToManyField(Category, blank=True, related_name='additional_products')
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=280, unique=True)
    description = models.TextField(blank=True)
    base_price = models.DecimalField(max_digits=10, decimal_places=2)
    mrp = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    stock = models.PositiveIntegerField(default=0)
    image = models.ImageField(upload_to='products/', blank=True, null=True)
    unit_label = models.CharField(max_length=50, blank=True)
    plant_placement = models.CharField(max_length=12, choices=Placement.choices, blank=True)
    plant_light = models.CharField(max_length=12, choices=Light.choices, blank=True)
    plant_watering = models.CharField(max_length=12, choices=Watering.choices, blank=True)
    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_product'
        ordering = ['-created_at']

    def __str__(self):
        return self.name


class ProductImage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='images')
    image = models.ImageField(upload_to='products/gallery/')
    sort_order = models.PositiveIntegerField(default=0)
    is_homepage_banner = models.BooleanField(default=False)
    object_position = models.CharField(max_length=20, default='50% 50%')
    card_object_position = models.CharField(max_length=20, default='50% 50%')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'catalog_product_image'
        ordering = ['sort_order', 'created_at']

    def __str__(self):
        return f'{self.product.name} image #{self.sort_order + 1}'


class ProductReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='reviews')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='product_reviews')
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    title = models.CharField(max_length=255, blank=True)
    content = models.TextField()
    is_approved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_product_review'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.product.name} review by {self.user.email}'


class ProductVariant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    name = models.CharField(max_length=100)
    sku = models.CharField(max_length=100, blank=True, default='')
    plant_size = models.CharField(max_length=25, blank=True)
    planter_style = models.CharField(max_length=35, blank=True)
    bundle_plants = models.JSONField(default=list, blank=True, help_text='Plant slugs included in this bundle selection.')
    colour_name = models.CharField(max_length=40, blank=True)
    colour_hex = models.CharField(max_length=7, blank=True, validators=[
        RegexValidator(r'^#[0-9a-fA-F]{6}\Z', 'Enter a six-digit hex colour such as #163725.'),
    ])
    image = models.ImageField(upload_to='products/variants/', blank=True)
    pot_diameter_cm = models.PositiveSmallIntegerField(null=True, blank=True, help_text='Outside diameter of the nursery pot, or usable inside width for a planter.')
    height_cm = models.PositiveSmallIntegerField(null=True, blank=True, help_text='Approximate plant height including the pot.')
    price = models.DecimalField(max_digits=10, decimal_places=2)
    mrp = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    stock = models.PositiveIntegerField(default=0)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_product_variant'
        ordering = ['sort_order', 'name']
        unique_together = ['product', 'name']

    def __str__(self):
        return f'{self.product.name} - {self.name}'


class AdBanner(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255, blank=True)
    image = models.ImageField(upload_to='ads/')
    link_url = models.URLField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    object_position = models.CharField(max_length=20, default='50% 50%')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_ad_banner'
        ordering = ['display_order', '-created_at']

    def __str__(self):
        return self.title or f'Ad banner {self.id}'



class Offer(models.Model):
    DISCOUNT_TYPES = [
        ('FLAT', 'Flat'),
        ('PERCENT', 'Percentage'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    discount_type = models.CharField(max_length=7, choices=DISCOUNT_TYPES)
    discount_value = models.DecimalField(max_digits=10, decimal_places=2)
    code = models.CharField(max_length=50, unique=True, blank=True, null=True)
    badge_label = models.CharField(max_length=50, blank=True)
    start_date = models.DateTimeField(null=True, blank=True)
    end_date = models.DateTimeField(null=True, blank=True)
    min_purchase_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    product_ids = models.JSONField(default=list, blank=True)
    image = models.ImageField(upload_to='offers/', blank=True, null=True)
    object_position = models.CharField(max_length=20, default='50% 50%')
    is_homepage_banner = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'catalog_offer'

    def __str__(self):
        return self.name
