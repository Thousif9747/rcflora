from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from .models import Category, Product, ProductArrangement


class ProductArrangementTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name='Indoor', slug='indoor-plants')
        self.other_category = Category.objects.create(name='Other', slug='other')
        self.first = Product.objects.create(name='First', slug='first', category=self.category, base_price=100, is_featured=True)
        self.second = Product.objects.create(name='Second', slug='second', category=self.category, base_price=200, is_featured=True)
        self.third = Product.objects.create(name='Third', slug='third', category=self.other_category, base_price=300)
        self.admin = APIClient()
        self.admin.force_authenticate(User.objects.create_user('ordering@example.com', role='ADM', is_staff=True))
        self.public = APIClient()

    def save(self, scope, products, revision=0):
        return self.admin.post('/api/catalog/products/arrangement/?scope=' + scope, {
            'product_ids': [str(product.pk) for product in products], 'revision': revision,
        }, format='json')

    def listed(self, query=''):
        response = self.public.get('/api/catalog/products/?all=true' + query)
        self.assertEqual(response.status_code, 200, response.data)
        return [row['slug'] for row in response.data]

    def test_all_home_and_category_have_independent_orders(self):
        self.assertEqual(self.save('all', [self.first, self.third, self.second]).status_code, 200)
        self.assertEqual(self.save('category:indoor-plants', [self.second, self.first]).status_code, 200)
        self.assertEqual(self.save('home:featured', [self.first, self.second]).status_code, 200)
        self.assertEqual(self.listed(), ['first', 'third', 'second'])
        self.assertEqual(self.listed('&category=indoor-plants'), ['second', 'first'])
        self.assertEqual(self.listed('&category=' + str(self.category.pk)), ['second', 'first'])
        self.assertEqual(self.listed('&is_featured=true&display_order=home:featured'), ['first', 'second'])
        self.assertEqual(self.listed('&ordering=base_price'), ['first', 'second', 'third'])

    def test_new_products_appear_after_arranged_products(self):
        self.save('all', [self.first, self.second, self.third])
        Product.objects.create(name='New', slug='new', category=self.category, base_price=400)
        self.assertEqual(self.listed(), ['first', 'second', 'third', 'new'])

    def test_stale_save_is_rejected_without_losing_order(self):
        self.assertEqual(self.save('all', [self.first, self.second]).status_code, 200)
        self.assertEqual(self.save('all', [self.second, self.first]).status_code, 409)
        self.assertEqual(ProductArrangement.objects.get(scope='all').product_ids, [str(self.first.pk), str(self.second.pk)])

    def test_invalid_and_duplicate_products_are_rejected(self):
        self.assertEqual(self.save('category:indoor-plants', [self.third]).status_code, 400)
        self.assertEqual(self.save('all', [self.first, self.first]).status_code, 400)
        self.assertFalse(ProductArrangement.objects.exists())

    def test_guests_cannot_read_or_write_admin_arrangements(self):
        endpoint = '/api/catalog/products/arrangement/?scope=all'
        self.assertIn(self.public.get(endpoint).status_code, (401, 403))
        self.assertIn(self.public.post(endpoint, {}, format='json').status_code, (401, 403))

    def test_additional_category_members_can_be_arranged(self):
        self.third.additional_categories.add(self.category)
        self.assertEqual(self.save('category:indoor-plants', [self.third, self.first, self.second]).status_code, 200)
        self.assertEqual(self.listed('&category=indoor-plants'), ['third', 'first', 'second'])
