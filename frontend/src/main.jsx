import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { MotionConfig } from 'framer-motion';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/700.css';
import './styles/theme.css';
import preview from './catalogPreview.js';
import Cart from './pages/Cart.jsx';
import { CartProvider } from './context/GuestCart.jsx';
import { SessionProvider } from './context/Session.jsx';
import { Account, Orders, RequireAccount, SignIn } from './pages/Account.jsx';
import DeliveryCheck from './pages/DeliveryCheck.jsx';
import Wishlist from './pages/Wishlist.jsx';
import { StoreLayout, StoreHome, Categories, Shop, ProductDetails } from './pages/Storefront.jsx';

const Checkout = lazy(() => import('./pages/Checkout.jsx').then(module => ({ default: module.Checkout })));
const OrderDetails = lazy(() => import('./pages/Checkout.jsx').then(module => ({ default: module.OrderDetails })));
const Contact = lazy(() => import('./pages/Support.jsx').then(module => ({ default: module.Contact })));
const ReturnsHelp = lazy(() => import('./pages/Support.jsx').then(module => ({ default: module.ReturnsHelp })));
const ShippingHelp = lazy(() => import('./pages/Support.jsx').then(module => ({ default: module.ShippingHelp })));
const ArticleDetails = lazy(() => import('./pages/Articles.jsx').then(module => ({ default: module.ArticleDetails })));
const ArticleList = lazy(() => import('./pages/Articles.jsx').then(module => ({ default: module.ArticleList })));
const AdminLayout = lazy(() => import('./pages/AdminPanel.jsx').then(module => ({ default: module.AdminLayout })));
const AdminDashboard = lazy(() => import('./pages/AdminPanel.jsx').then(module => ({ default: module.AdminDashboard })));
const AdminInventory = lazy(() => import('./pages/AdminPanel.jsx').then(module => ({ default: module.AdminInventory })));
const AdminProducts = lazy(() => import('./pages/AdminProducts.jsx').then(module => ({ default: module.AdminProducts })));
const AdminProductEditor = lazy(() => import('./pages/AdminProducts.jsx').then(module => ({ default: module.AdminProductEditor })));
const AdminCategories = lazy(() => import('./pages/AdminCategories.jsx'));
const AdminResource = lazy(() => import('./pages/AdminResources.jsx').then(module => ({ default: module.AdminResource })));
const AdminUsers = lazy(() => import('./pages/AdminOperations.jsx').then(module => ({ default: module.AdminUsers })));
const AdminPaymentSettings = lazy(() => import('./pages/AdminOperations.jsx').then(module => ({ default: module.AdminPaymentSettings })));
const AdminDeliveryPartners = lazy(() => import('./pages/AdminOperations.jsx').then(module => ({ default: module.AdminDeliveryPartners })));
const BillGenerator = lazy(() => import('./pages/BillGenerator.jsx'));
const PaymentAdmin = lazy(() => import('./pages/PaymentAdmin.jsx'));
const FulfilmentAdmin = lazy(() => import('./pages/FulfilmentAdmin.jsx'));
const DeliveryWorkspace = lazy(() => import('./pages/DeliveryWorkspace.jsx'));
const Claims = lazy(() => import('./pages/Claims.jsx'));
const DesignPreview = lazy(() => import('./pages/DesignPreview.jsx'));
const ComparePlants = lazy(() => import('./pages/ComparePlants.jsx'));
const PlantFinder = lazy(() => import('./pages/PlantFinder.jsx'));

if (preview) document.documentElement.classList.add('catalog-preview');

import StoreLocation from './components/StoreLocation.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <SessionProvider>
          <CartProvider>
            <Suspense fallback={<main className="store-section" role="status">Loading page…</main>}><Routes>
              <Route element={<StoreLayout />}>
                <Route index element={<StoreHome />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/compare" element={<ComparePlants />} />
                <Route path="/plant-finder" element={<PlantFinder />} />
                <Route path="/categories" element={<Categories />} />
                {!preview && <Route path="/delivery-check" element={<DeliveryCheck />} />}
                {!preview && <Route path="/contact" element={<Contact />} />}
                {!preview && <Route path="/shipping" element={<ShippingHelp />} />}
                {!preview && <Route path="/returns" element={<ReturnsHelp />} />}
                <Route path="/plant-care" element={<ArticleList kind="care" />} />
                <Route path="/journal" element={<ArticleList kind="journal" />} />
                <Route path="/policies" element={<ArticleList kind="policy" />} />
                <Route path="/articles/:slug" element={<ArticleDetails />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/products/:slug" element={<ProductDetails />} />
                {!preview && <Route path="/login" element={<SignIn />} />}
                {!preview && <Route path="/account" element={<RequireAccount><Account /></RequireAccount>} />}
                {!preview && <Route path="/wishlist" element={<RequireAccount><Wishlist /></RequireAccount>} />}
                <Route path="/checkout" element={<Checkout demo={preview} />} />
                {preview && <Route path="/admin" element={<section className="store-section account-page"><h1>Admin Login</h1><p>Admin sign-in will be available when the store backend is connected.</p></section>} />}
                {!preview && <Route path="/claims" element={<RequireAccount><Claims /></RequireAccount>} />}
                {!preview && <Route path="/orders" element={<Orders />} />}
                {!preview && <Route path="/delivery" element={<RequireAccount><DeliveryWorkspace /></RequireAccount>} />}
                {!preview && <Route path="/orders/:id" element={<OrderDetails />} />}
              </Route>
              {!preview && <Route path="/admin" element={<RequireAccount><AdminLayout /></RequireAccount>}>
                <Route index element={<AdminDashboard />} />
                <Route path="products" element={<AdminProducts />} />
                <Route path="products/new" element={<AdminProductEditor />} />
                <Route path="products/:slug" element={<AdminProductEditor />} />
                <Route path="products/:slug/edit" element={<AdminProductEditor />} />
                <Route path="categories" element={<AdminCategories />} />
                <Route path="inventory" element={<AdminInventory />} />
                <Route path="orders" element={<FulfilmentAdmin />} />
                <Route path="payments" element={<PaymentAdmin />} />
                <Route path="claims" element={<Claims staff />} />
                <Route path="returns" element={<Claims staff />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="announcements" element={<AdminResource key="announcements" kind="announcements" />} />
                <Route path="offers" element={<AdminResource key="offers" kind="offers" />} />
                <Route path="offers/new" element={<AdminResource key="new-offer" kind="offers" />} />
                <Route path="offers/:id/edit" element={<AdminResource key="edit-offer" kind="offers" />} />
                <Route path="advertisements" element={<AdminResource key="advertisements" kind="advertisements" />} />
                <Route path="store-location" element={<StoreLocation admin />} />
                <Route path="payment-settings" element={<AdminPaymentSettings />} />
                <Route path="delivery-partners" element={<AdminDeliveryPartners />} />
                <Route path="bill-generator" element={<BillGenerator />} />
              </Route>}
              {!preview && <Route path="/design" element={<DesignPreview />} />}
              <Route path="*" element={<main className="preview"><h1>Page not found</h1><a href="/">Return to RC Flora</a></main>} />
            </Routes></Suspense>
          </CartProvider>
        </SessionProvider>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>,
);
