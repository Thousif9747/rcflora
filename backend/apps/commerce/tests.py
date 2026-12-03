from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalog.models import Category, Product
from .models import WishlistItem


class WishlistTests(TestCase):
    def test_saving_twice_creates_one_private_item(self):
        owner = User.objects.create_user(email='wishlist-owner@example.com')
        other = User.objects.create_user(email='wishlist-other@example.com')
        category = Category.objects.create(name='Plants', slug='plants')
        product = Product.objects.create(category=category, name='Jade', slug='jade', base_price=299)

        client = APIClient()
        client.force_authenticate(owner)
        path = '/api/commerce/wishlist-items/'
        for expected in (201, 200):
            result = client.post(path, {'product': product.pk}, format='json')
            self.assertEqual(result.status_code, expected, result.data)
        saved = WishlistItem.objects.get(user=owner, product=product)

        client.force_authenticate(other)
        self.assertEqual(client.get(path).data['count'], 0)
        self.assertEqual(client.delete(f'{path}{saved.pk}/').status_code, 404)

        client.force_authenticate(owner)
        self.assertEqual(client.delete(f'{path}{saved.pk}/').status_code, 204)

class SignedInCartTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email='cart-owner@example.com')
        self.other = User.objects.create_user(email='cart-other@example.com')
        category = Category.objects.create(name='Indoor Plants', slug='indoor')
        self.product = Product.objects.create(category=category, name='Jade', slug='jade', base_price=299, stock=5)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)
        self.path = '/api/commerce/cart-items/sync/'

    def save(self, operation, quantity):
        return self.client.post(self.path, {
            'operation': operation,
            'items': [{'product': self.product.pk, 'quantity': quantity}],
        }, format='json')

    def test_cart_sync_is_idempotent_and_scoped_to_the_account(self):
        self.assertEqual(self.save('set', 2).data[0]['quantity'], 2)
        for _ in range(2):
            response = self.save('merge', 3)
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data[0]['quantity'], 3)
            self.assertEqual(response.data[0]['available_stock'], 5)
        self.assertEqual(self.save('set', 6).status_code, 400)
        self.assertEqual(self.save('merge', 6).data[0]['quantity'], 5)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.path).data, [])
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.save('set', 0).data, [])

    def test_pair_is_added_together_and_rolls_back_if_either_line_is_unavailable(self):
        planter = Product.objects.create(
            category=self.product.category, name='Planter', slug='planter', base_price=99, stock=1,
        )
        items = [{'product': self.product.pk, 'quantity': 1}, {'product': planter.pk, 'quantity': 2}]
        response = self.client.post(self.path, {'operation': 'set', 'items': items}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get(self.path).data, [])
        items[1]['quantity'] = 1
        response = self.client.post(self.path, {'operation': 'set', 'items': items}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data), 2)
