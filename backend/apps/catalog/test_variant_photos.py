from io import BytesIO
from tempfile import TemporaryDirectory

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User
from .models import Category, Product, ProductVariant


class VariantPhotoUploadTests(TestCase):
    def test_uploads_for_five_plants_stay_with_the_selected_combination(self):
        client = APIClient()
        admin = User.objects.create_user('photo-admin@example.com', role='ADM', is_staff=True)
        client.force_authenticate(admin)
        category = Category.objects.create(name='Plants', slug='plants')
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            for index, name in enumerate(('Jade Plant', 'Peace Lily', 'Monstera', 'Snake Plant', 'Areca Palm')):
                with self.subTest(product=name):
                    product = Product.objects.create(name=name, slug=f'photo-plant-{index}', category=category, base_price=200, stock=10)
                    selected = ProductVariant.objects.create(
                        product=product, name='Small / Classic Round / Ivory', plant_size='Small',
                        planter_style='Classic Round', colour_name='Ivory', price=280, stock=10,
                    )
                    sibling = ProductVariant.objects.create(
                        product=product, name='Small / Classic Round / Green', plant_size='Small',
                        planter_style='Classic Round', colour_name='Green', price=280, stock=10,
                    )
                    image = BytesIO()
                    Image.new('RGB', (32, 32), color='green').save(image, format='PNG')
                    response = client.patch(f'/api/catalog/product-variants/{selected.pk}/', {
                        'image': SimpleUploadedFile(f'plant-{index}.png', image.getvalue(), content_type='image/png'),
                    }, format='multipart')
                    self.assertEqual(response.status_code, 200, response.data)
                    selected.refresh_from_db()
                    sibling.refresh_from_db()
                    self.assertTrue(selected.image)
                    self.assertFalse(sibling.image)
                    public = APIClient().get(f'/api/catalog/products/{product.slug}/')
                    self.assertEqual(public.status_code, 200)
                    variant = next(row for row in public.data['variants'] if str(row['id']) == str(selected.pk))
                    self.assertIn(selected.image.name, variant['image'])

    def test_anonymous_upload_is_rejected(self):
        response = APIClient().patch('/api/catalog/product-variants/87804ca5-99b7-4594-9383-0b01b0e634a1/', {}, format='multipart')
        self.assertIn(response.status_code, (401, 403))
