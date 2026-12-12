import AdminAnalytics from './AdminAnalytics.jsx';
import { useEffect, useState } from 'react';
import { Bell, Boxes, CreditCard, ExternalLink, FileText, Flower2, LayoutGrid, Leaf, Menu, Megaphone, Package, Settings, Tag, Truck, Undo2, Users } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import { Button } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

const sections = [
  ['Store', [
    ['Overview', '/admin', LayoutGrid], ['Products', '/admin/products', Flower2],
    ['Categories', '/admin/categories', Boxes], ['Users', '/admin/users', Users],
  ]],
  ['Operations', [
    ['Orders', '/admin/orders', Package], ['Delivery Partners', '/admin/delivery-partners', Truck],
    ['Inventory', '/admin/inventory', Boxes], ['Payments', '/admin/payments', CreditCard],
    ['Store Location', '/admin/store-location', Leaf], ['Payment Settings', '/admin/payment-settings', Settings], ['Return Claims', '/admin/returns', Undo2],
    ['Bill Generator', '/admin/bill-generator', FileText],
  ]],
  ['Marketing', [
    ['Offers', '/admin/offers', Tag], ['Advertisements', '/admin/advertisements', Megaphone],
    ['Announcements', '/admin/announcements', Bell],
  ]],
];

export function AdminLayout() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  if (user.role !== 'ADM') return <Navigate to="/account" replace />;
  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar${menuOpen ? ' admin-sidebar-open' : ''}`}>
        <div className="admin-brand-row">
          <Link to="/admin" className="admin-brand" onClick={() => setMenuOpen(false)}><Leaf size={26} aria-hidden="true" /> RC Flora</Link>
          <button type="button" className="admin-menu-toggle" aria-label="Toggle admin navigation" aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={() => setMenuOpen(open => !open)}><Menu size={22} /></button>
        </div>
        <nav id="admin-navigation" aria-label="Admin navigation">
          {sections.map(([group, links]) => <div className="admin-nav-group" key={group}>
            <p>{group}</p>
            {links.map(([label, path, Icon]) => <NavLink key={path} to={path} end={path === '/admin'} onClick={() => setMenuOpen(false)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </NavLink>)}
          </div>)}
        </nav>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <Link to="/admin">Store admin</Link>
          <div><Link to="/"><ExternalLink size={15} aria-hidden="true" /> View Storefront</Link>
            <Button className="button-outline" onClick={() => { signOut(); navigate('/login', { replace: true }); }}>Sign out</Button></div>
        </header>
        <Outlet />
      </main>
    </div>
  );
}

const managementLinks = [
  ['Products', 'Add products, upload photos, and manage options.', '/admin/products'],
  ['Categories', 'Organize the storefront catalog.', '/admin/categories'],
  ['Offers', 'Manage discounts and promotional offers.', '/admin/offers'],
  ['Advertisements', 'Manage storefront banners.', '/admin/advertisements'],
  ['Delivery PIN Codes', 'Set delivery fees and estimates or disable a PIN.', '/django-admin/serviceability/serviceablepostalcode/'],
  ['Scrolling Announcements', 'Edit the messages in the storefront announcement bar.', '/admin/announcements'],
  ['Customer Reviews', 'Approve reviews for the storefront.', '/django-admin/catalog/productreview/'],
  ['Articles & Policies', 'Manage Plant Care guides, journal posts, and store policies.', '/django-admin/content/article/'],
  ['Customer Enquiries', 'Review messages, corporate gifting, and garden service requests.', '/django-admin/enquiries/enquiry/'],
  ['Customers & Staff', 'Manage customer, administrator, and delivery partner accounts.', '/admin/users'],
];

export function AdminDashboard() {
  return (
    <section className="admin-overview">
      <AdminAnalytics />
      <h2>Manage the Store</h2>
      <div className="admin-management">
        {managementLinks.map(([label, description, path]) => (
          path.startsWith('/admin/')
            ? <Link className="card admin-card" to={path} key={path}><h3>{label}</h3><p>{description}</p></Link>
            : <a className="card admin-card" href={path} key={path}><h3>{label}</h3><p>{description}</p></a>
        ))}
      </div>
      <p className="admin-note">Advanced records open in Django administration, which may ask you to sign in separately.</p>
    </section>
  );
}

export function AdminInventory() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState('');

  useEffect(() => {
    let active = true;
    accountRequest('/catalog/products/?all=true')
      .then(data => { if (active) setProducts(data.results ?? data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, []);

  async function save(event, product, variant) {
    event.preventDefault();
    const { price, stock } = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(variant?.id || product.id);
    setError('');
    setNotice('');
    try {
      const path = variant ? `/catalog/product-variants/${variant.id}/` : `/catalog/products/${product.slug}/`;
      const updated = await accountRequest(path, {
        method: 'PATCH', payload: { [variant ? 'price' : 'base_price']: price, stock: Number(stock) },
      });
      setProducts(current => current.map(item => item.id !== product.id ? item : variant
        ? { ...item, variants: item.variants.map(option => option.id === variant.id ? updated : option) }
        : updated));
      setNotice(`Saved ${product.name}${variant ? ` · ${variant.name}` : ''}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving('');
    }
  }

  return (
    <section className="admin-overview">
      <h1>Catalog &amp; Inventory</h1>
      <Link className="button button-outline" to="/admin/products/new">Add Product</Link>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!products && !error && <p role="status">Loading inventory…</p>}
      {products?.length === 0 && <p>There are no products yet.</p>}
      <div className="admin-inventory">
        {products?.map(product => {
          const activeVariants = product.variants.filter(variant => variant.is_active);
          return (
            <article className="card admin-card" key={product.id}>
              <h3>{product.name}</h3>
              <p>{product.category_name} · {product.is_active ? 'Active' : 'Inactive'}</p>
              {[null, ...activeVariants].map(variant => (
                <form className="admin-inventory-form" key={variant?.id || product.id} onSubmit={event => save(event, product, variant)}>
                  <strong>{variant?.name || 'Base product'}</strong>
                  <label>Price (₹)<input type="number" name="price" min="0" step="0.01" required defaultValue={variant?.price ?? product.base_price} /></label>
                  <label>Stock<input type="number" name="stock" min="0" step="1" required defaultValue={variant?.stock ?? product.stock} /></label>
                  <Button type="submit" disabled={Boolean(saving)}>{saving === (variant?.id || product.id) ? 'Saving…' : 'Save'}</Button>
                </form>
              ))}
              <Link to={`/admin/products/${product.slug}`}>Edit Product Details</Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}
