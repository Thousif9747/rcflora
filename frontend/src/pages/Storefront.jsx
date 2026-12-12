import StoreLocation from '../components/StoreLocation.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import preview from '../catalogPreview.js';
import { usePublicApi } from '../hooks/usePublicApi.js';
import { ArrowRight, BookOpen, Grid2X2, Headphones, Heart, House, Leaf, Menu, Phone, MessageCircle, ShieldCheck, ShoppingBag, Sprout, Truck, UserRound } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { accountRequest, useSession } from '../context/Session.jsx';
import { useCart } from '../context/GuestCart.jsx';
import { PlantCareCues, PlantSize } from '../components/PlantDetails.jsx';
import { Bloom, FinderStem, HeadingVine } from '../components/BotanicalMotion.jsx';
import { VariantSwatches } from '../components/VariantSwatches.jsx';
import { AnnouncementTicker, HomeClosingSections, HomeGardenCollections } from '../components/StoreEditorial.jsx';
import PlantPairing from '../components/PlantPairing.jsx';
import PlantConfiguration from '../components/PlantConfiguration.jsx';
import BundleBuilder from '../components/BundleBuilder.jsx';
import StoreSearch from '../components/StoreSearch.jsx';
import HomeHero from '../components/HomeHero.jsx';
import ProductGallery from '../components/ProductGallery.jsx';
import ProductSuggestions, { CatalogProducts } from '../components/ProductSuggestions.jsx';
import { BotanicalImage } from '../components/DesignKit.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const list = data => Array.isArray(data) ? data : data?.results ?? [];
const shopLink = category => `/shop?category=${encodeURIComponent(category)}`;

export function StoreLayout() {
  const { pathname } = useLocation();
  const { count, loading } = useCart();
  const headerRef = useRef(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      document.documentElement.style.setProperty('--store-header-height', entry.target.offsetHeight + 'px');
    });
    if (headerRef.current) observer.observe(headerRef.current);
    return () => observer.disconnect();
  }, []);
  const previousCount = useRef(null);
  const [sprout, setSprout] = useState(0);
  useLayoutEffect(() => {
    if (pathname.startsWith('/products/')) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  useEffect(() => {
    if (loading) { previousCount.current = null; return; }
    if (previousCount.current === 0 && count > 0) setSprout(value => value + 1);
    previousCount.current = count;
  }, [count, loading]);
  return (
    <>
      <a className="skip-link" href="#store-main">Skip to content</a>
      <AnnouncementTicker />
      <header ref={headerRef} className={`store-header${pathname === '/' ? ' store-header-home' : ''}`}>
        <Link to="/categories" aria-label="Browse categories" className="mobile-menu"><Menu /></Link>
        <nav aria-label="Shop departments" className="department-nav">
          <Link to="/categories">Categories</Link>
          <Link to={shopLink('seeds')}>Seeds &amp; Soil</Link>
          <Link to={shopLink('pots-planters')}>Pots &amp; Planters</Link>
          <Link to={shopLink('gardening-tools')}>Gardening Tools</Link>
          <Link to={shopLink('gifting')}>Gifting</Link>
          <Link to="/plant-care">Plant Care</Link>
        </nav>
        <Link to="/" className="store-brand" aria-label="RC Flora home">
          <Leaf size={28} aria-hidden="true" />
          <span className="brand-wordmark">RC FLORA<Bloom className="brand-bloom" /></span>
          <small>Plants · Garden · Lifestyle</small>
        </Link>
        <div className="store-actions">
          <StoreSearch />


          <Link to="/cart" className="store-cart-link" aria-label={`Cart, ${count} items`}>
            <ShoppingBag size={22} aria-hidden="true" />{count > 0 && sprout > 0 && <Sprout key={sprout} size={18} className="cart-sprout" aria-hidden="true" />}
            {count > 0 && <span key={count} className="cart-badge-pop">{count}</span>}
          </Link>
        </div>
      </header>
      <main id="store-main"><Outlet /></main>
      <StoreFooter />
      {pathname === '/' && (
        <a className="home-whatsapp" href="https://wa.me/916303997066" target="_blank" rel="noopener noreferrer"
          aria-label="Chat with RC Flora on WhatsApp (opens in a new tab)">
          <MessageCircle size={30} aria-hidden="true" />
          <Phone className="home-whatsapp-phone" size={13} aria-hidden="true" />
        </a>
      )}
      <nav className="mobile-store-nav" aria-label="Mobile shop navigation">
        <NavLink to="/" end><House size={21} />Home</NavLink>
        <NavLink to="/categories"><Grid2X2 size={21} />Categories</NavLink>
        <NavLink to="/plant-care"><BookOpen size={21} />Plant Care</NavLink>

        <NavLink to="/cart" className="mobile-cart-link"><ShoppingBag size={21} />Cart{count > 0 && sprout > 0 && <Sprout key={sprout} size={17} className="cart-sprout" aria-hidden="true" />}{count > 0 && <span key={count} className="mobile-cart-count cart-badge-pop" aria-label={`${count} items`}>{count}</span>}</NavLink>
        <NavLink to="/orders"><Truck size={21} />Orders</NavLink>
      </nav>
    </>
  );
}

function StoreFooter() {
  const policies = usePublicApi('content/articles/?kind=policy');
  const categories = usePublicApi('catalog/categories/?all=true');
  return (
    <footer className="store-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" className="store-footer-brand"><Leaf size={27} aria-hidden="true" /> RC FLORA</Link>
          <p>Bring Nature Home</p>
          <p>Plants, planters and garden essentials for greener spaces.</p><StoreLocation />
        </div>
        <nav aria-label="Shop footer links">
          <h2>Shop</h2>
          <Link to="/shop">All Products</Link>
          <Link to="/categories">Shop by Category</Link>
          {list(categories.data).filter(category => !category.parent).slice(0, 8).map(category => (
            <Link key={category.id} to={shopLink(category.slug)}>{category.name}</Link>
          ))}
        </nav>
        <nav aria-label="Learn footer links">
          <h2>Learn</h2>
          <Link to="/plant-care">Plant Care Guides</Link>
          <Link to="/plant-finder">Plant Finder</Link>
          <Link to="/journal">The Journal</Link>
        </nav>
        <nav aria-label="Account and delivery links">
          <h2>My RC Flora</h2>

          <Link to="/admin">Admin Login</Link>
          <Link to="/orders">Track My Order</Link>

          <Link to="/cart">Shopping Cart</Link>
          <Link to="/shipping">Shipping &amp; Delivery</Link>
          <Link to="/returns">Returns &amp; Replacements</Link>
          <Link to="/contact">Contact Us</Link>
          {list(policies.data).length > 0 && <Link to="/policies">Store Policies</Link>}
          {list(policies.data).slice(0, 4).map(policy => (
            <Link key={policy.slug} to={`/articles/${policy.slug}`}>{policy.title}</Link>
          ))}
        </nav>
      </div>
      <div className="footer-base">
        <span>© {new Date().getFullYear()} RC Flora</span>
        <button type="button" onClick={() => window.scrollTo(0, 0)}>Back to top ↑</button>
      </div>
    </footer>
  );
}

function CategoryTiles({ categories, compact = false }) {
  return (
    <div className={`store-categories${compact ? ' store-categories-compact' : ''}`}>
      {compact && <Link to="/shop" className="store-category">
        <BotanicalImage width={160} height={160} src="/images/botanical-hero-small.webp" alt="" />
        <span>All</span>
      </Link>}
      {categories.map(category => (
        <Link key={category.id} to={shopLink(category.slug)} className="store-category">
          <BotanicalImage width={440} height={320} src={category.image_url} alt="" />
          <span>{category.name} <ArrowRight size={15} aria-hidden="true" /></span>
        </Link>
      ))}
    </div>
  );
}

export function Categories() {
  const state = usePublicApi('catalog/categories/?all=true');
  const categories = list(state.data);
  return (
    <section className="store-section shop-list">
      <div className="section-heading"><h1>Shop by Category</h1><Link to="/shop">View All Products <ArrowRight size={17} /></Link></div>
      <CatalogStatus state={state} empty="Categories will appear when the catalog is published." />
      <CategoryTiles categories={categories} />
    </section>
  );
}

function CatalogStatus({ state, empty }) {
  if (state.error) return <p role="alert">The catalog is temporarily unavailable. Please try again.</p>;
  if (!state.data) return <p role="status">Loading the catalog…</p>;
  if (!list(state.data).length) return <p>{empty}</p>;
  return null;
}

const roomCollections = [
  { slug: 'windowsill', title: 'Bright Windowsill', photo: 'indoor-coral', placement: 'indoor', light: 'indirect', copy: 'For a bright spot where strong sun does not hit the leaves.' },
  { slug: 'desk', title: 'Work Desk', photo: 'botanical-hero', placement: 'indoor', light: 'low', copy: 'Leafy companions for desks with less daylight.' },
  { slug: 'balcony', title: 'Sunny Balcony', photo: 'balcony-hero', placement: 'balcony', light: 'direct', copy: 'Plants suited to a balcony that gets direct sun.' },
];

function GrowARoom() {
  return (
    <section className="store-section">
      <div className="section-heading"><h2 className="room-heading">Grow a Room <HeadingVine /></h2></div>
      <div className="room-collections">
        {roomCollections.map(room => (
          <Link key={room.slug} to={`/shop?room=${room.slug}&plant_finder=true&in_stock=true&plant_placement=${room.placement}&plant_light=${room.light}`}>
            <img src={`/images/${room.photo}-small.webp`} alt="" loading="lazy" width="1000" height="334" />
            <div><h3>{room.title}</h3><p>{room.copy}</p></div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function StoreHome() {
  const categories = usePublicApi('catalog/categories/?all=true');
  const featured = usePublicApi('catalog/products/?is_featured=true&display_order=home:featured');
  const indoor = usePublicApi('catalog/products/?category=indoor-plants&in_stock=true&display_order=home:indoor');
  const outdoor = usePublicApi('catalog/products/?category=outdoor-plants&in_stock=true&display_order=home:outdoor');
  const arrivals = usePublicApi('catalog/products/?display_order=home:new&in_stock=true');
  const gifts = usePublicApi('catalog/products/?category=gifting&is_available=true&display_order=home:gifts');
  const nursery = usePublicApi('catalog/products/?collection=nursery&display_order=home:nursery');
  const nurseryPicks = list(nursery.data)
    .filter(product => product.image_url && product.category_slug !== 'combos')
    .slice(0, 6);

  return (
    <>
      <HomeHero />
      <div className="store-benefits">
        <span><Leaf aria-hidden="true" />Nursery-grown plants</span>
        <span><Truck aria-hidden="true" />Delivery eligibility at checkout</span>
        <span><ShieldCheck aria-hidden="true" />Cash on delivery</span>
        <span><Headphones aria-hidden="true" />Plant care essentials</span>
      </div>
      <section className="store-section category-intro">
        <div className="section-heading"><h2>Shop by Category</h2><Link to="/categories">View All Categories <ArrowRight size={17} /></Link></div>
        <CatalogStatus state={categories} empty="Categories will appear when the catalog is published." />
      </section>
      <nav id="categories" aria-label="Shop categories">
        <CategoryTiles compact categories={list(categories.data).filter(category => !category.parent)} />
      </nav>
      <section className="store-section favourites">
        <div className="section-heading"><h2>Handpicked Plants Worth Bringing Home</h2><Link to="/shop">View All Products <ArrowRight size={17} /></Link></div>
        <CatalogStatus state={featured} empty="Featured plants will appear here as the nursery adds them." />
        <CatalogProducts products={list(featured.data).slice(0, 6)} />
      </section>
      {nurseryPicks.length > 0 && <section className="store-section">
        <div className="section-heading">
          <div><h2>Explore the Nursery Collection</h2><p>Browse flowering plants, leafy favourites, and bulbs for your garden.</p></div>
          <Link to="/shop?collection=nursery">View the Collection <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <CatalogProducts products={nurseryPicks} />
      </section>}
      <section className="store-section">
        <div className="care-banner home-care">
          <h2>Plant Care Guides</h2>
          <p>Learn how to water, repot and care for your plants.</p>
          <Link className="button button-cream" to="/plant-care">Learn &amp; Grow <ArrowRight size={17} /></Link>
        </div>
      </section>
      <section className="store-section">
        <div className="section-heading"><h2>New Arrivals</h2><Link to="/shop?ordering=-created_at&in_stock=true">Shop New Arrivals <ArrowRight size={17} /></Link></div>
        <CatalogStatus state={arrivals} empty="New products will appear here as they become available." />
        <CatalogProducts products={list(arrivals.data).slice(0, 6)} />
      </section>
      <section className="store-section">
        <div className="finder-banner">
          <div><h2>Find Your Perfect Plant</h2><p>Match a plant to your space, light and watering routine.</p></div>
          <Link className="button button-cream" to="/plant-finder">Start Plant Finder <ArrowRight size={17} /></Link>
        </div>
      </section>
      <section className="store-section">
        <div className="section-heading"><h2>Bring More Green Indoors</h2><Link to={shopLink('indoor-plants')}>Shop Indoor Plants <ArrowRight size={17} /></Link></div>
        <CatalogStatus state={indoor} empty="Indoor plants will appear here when they are available." />
        <CatalogProducts products={list(indoor.data).slice(0, 6)} />
      </section>
      <section className="store-section">
        <div className="section-heading"><h2>Make Your Balcony Bloom</h2><Link to={shopLink('outdoor-plants')}>Shop Outdoor Plants <ArrowRight size={17} /></Link></div>
        <CatalogStatus state={outdoor} empty="Outdoor plants will appear here when they are available." />
        <CatalogProducts products={list(outdoor.data).slice(0, 6)} />
      </section>
      <GrowARoom />
      <section className="store-section home-editorial">
        <div className="editorial-photo"><img src="/images/balcony-hero-small.webp" alt="Flowering plants and terracotta pots on a sunny balcony" loading="lazy" width="1000" height="334" /></div>
        <div><h2>Make a Garden on Your Balcony</h2><p>Find flowering plants for sunny railings, patios and small outdoor spaces.</p><Link className="button" to={shopLink('outdoor-plants')}>Shop Balcony Plants</Link></div>
      </section>
      <section className="store-section home-editorial editorial-gifts">
        <div className="editorial-photo"><img src="/images/gifting-hero-small.webp" alt="A ribbon-wrapped gift box beside a leafy plant" loading="lazy" width="1000" height="334" /></div>
        <div><h2>Botanical Gifting</h2><p>Find a thoughtful gift for someone who loves to grow.</p><Link className="button button-cream" to={shopLink('gifting')}>Explore Gifts</Link></div>
      </section>
      {!preview && <section className="store-section home-services">
        <article>
          <h2>Gifts to Shop</h2>
          <p>Explore gifts for plant lovers, or enquire about a corporate order.</p>
          <CatalogStatus state={gifts} empty="Gift items will appear here when available." />
          <CatalogProducts products={list(gifts.data).slice(0, 2)} />
          <div className="control-row">
            <Link className="button" to={shopLink('gifting')}>Shop Gifts</Link>
            <Link className="button button-outline" to="/contact?topic=gifting">Corporate Gifting</Link>
          </div>
        </article>
        <article>
          <h2>Garden Services</h2>
          <p>Tell us what you’d like to grow on your balcony, patio or garden.</p>
          <ul className="garden-service-list">
            <li><Link to="/contact?topic=garden&service=balcony"><strong>Balcony &amp; Patio Gardens</strong><span>Ask about plants and planters for your outdoor space.</span></Link></li>
            <li><Link to="/contact?topic=garden&service=repotting"><strong>Repotting &amp; Plant Care</strong><span>Ask about pot sizes, soil, and care for existing plants.</span></Link></li>
            <li><Link to="/contact?topic=garden&service=selection"><strong>Plant Selection</strong><span>Get help choosing plants for your light and available space.</span></Link></li>
          </ul>
        </article>
      </section>}
      <HomeGardenCollections />
      <HomeClosingSections />
    </>
  );
}

export function Shop() {
  const [params, setParams] = useSearchParams();
  const categories = usePublicApi('catalog/categories/?all=true');
  const query = new URLSearchParams();
  for (const key of ['collection', 'category', 'search', 'ordering', 'min_price', 'max_price', 'min_rating', 'in_stock', 'plant_finder', 'plant_placement', 'plant_light', 'plant_watering', 'page']) {
    if (params.get(key)) query.set(key, params.get(key));
  }
  const state = usePublicApi(`catalog/products/?${query}`);
  const page = Number(params.get('page')) || 1;
  const finder = params.get('plant_finder') === 'true';
  const collectionTitle = params.get('collection') === 'nursery' ? 'Nursery Collection' : '';
  const room = roomCollections.find(collection => collection.slug === params.get('room'));
  const category = list(categories.data).find(item => item.slug === params.get('category'));
  const categoryBanners = {
    'indoor-plants': ['indoor-coral', 'Leafy favourites for bright windows, shelves and everyday spaces.'],
    'outdoor-plants': ['balcony-hero', 'Flowering plants and greenery for balconies, patios and gardens.'],
    'pots-planters': ['planters-teal', 'Find ceramic, glazed and terracotta pots to suit your plants.'],
  };
  const banner = !finder && !params.get('search') && categoryBanners[category?.slug];

  function setFilter(name, value) {
    const updated = new URLSearchParams(params);
    updated.delete('page');
    if (value) updated.set(name, value);
    else updated.delete(name);
    setParams(updated);
  }

  function applyFilters(event) {
    event.preventDefault();
    const updated = new URLSearchParams(params);
    const values = new FormData(event.currentTarget);
    updated.delete('page');
    for (const key of ['min_price', 'max_price', 'min_rating', 'in_stock']) {
      const value = values.get(key);
      if (value) updated.set(key, value);
      else updated.delete(key);
    }
    setParams(updated);
  }

  function selectPage(nextPage) {
    const nextParams = new URLSearchParams(params);
    nextParams.set('page', nextPage);
    setParams(nextParams);
  }

  return (
    <section className="store-section shop-list">
      {banner ? <div className="category-banner" style={{ backgroundImage: `linear-gradient(90deg, #102010e8, #10201045), url("/images/${banner[0]}-small.webp")` }}>
        <h1>{category.name}</h1><p>{banner[1]}</p>
      </div> : <h1>{params.get('search') ? `Results for “${params.get('search')}”` : finder ? room?.title || 'Plants That Match Your Space' : category?.name || collectionTitle || 'Shop Plants & Garden'}</h1>}
      {finder && room && <p>{room.copy}</p>}
      {finder && list(state.data).length > 0 && <FinderStem answers={3} complete />}
      <p className="finder-edit"><Link to={finder ? `/compare?${query}` : "/compare"}>Compare Plants</Link></p>
      {finder && <p className="finder-edit"><Link to={`/plant-finder?${query}`}>Change plant preferences</Link></p>}
      <div className="shop-controls">
        <label>Category <select value={params.get('category') || ''} onChange={event => setFilter('category', event.target.value)}>
          <option value="">All categories</option>
          {list(categories.data).map(category => <option value={category.slug} key={category.id}>{category.name}</option>)}
        </select></label>
        <label>Sort by <select value={params.get('ordering') || ''} onChange={event => setFilter('ordering', event.target.value)}>
          <option value="">Recommended</option><option value="-created_at">Newest</option><option value="base_price">Price low to high</option><option value="-base_price">Price high to low</option><option value="name">Name A–Z</option><option value="-average_rating">Top rated</option>
        </select></label>
        {state.data?.count != null && <p>{state.data.count} {state.data.count === 1 ? 'product' : 'products'}</p>}
      </div>
      <details className="catalog-filters" open={['min_price', 'max_price', 'min_rating', 'in_stock'].some(key => params.has(key)) || undefined}>
        <summary>Price, rating and stock filters</summary>
        <form key={query.toString()} className="shop-controls" onSubmit={applyFilters}>
          <label>Min price (₹)<input name="min_price" type="number" min="0" step="1" defaultValue={params.get('min_price') || ''} /></label>
          <label>Max price (₹)<input name="max_price" type="number" min="0" step="1" defaultValue={params.get('max_price') || ''} /></label>
          <label>Minimum rating<select name="min_rating" defaultValue={params.get('min_rating') || ''}>
            <option value="">Any rating</option><option value="3">3 stars and up</option><option value="4">4 stars and up</option><option value="5">5 stars</option>
          </select></label>
          <label className="catalog-stock"><input name="in_stock" type="checkbox" value="true" defaultChecked={params.get('in_stock') === 'true'} /> In stock only</label>
          <button type="submit" className="button">Apply Filters</button>
          <Link className="button button-outline" to="/shop">Clear Filters</Link>
        </form>
      </details>
      <CatalogStatus state={state} empty={finder ? "No in-stock plants match these preferences. Try changing one answer." : "No products match this selection."} />
      <CatalogProducts products={list(state.data)} preferences={finder ? params : undefined} />
      {(state.data?.previous || state.data?.next) && (
        <div className="control-row">
          {state.data.previous && <button className="button button-outline" onClick={() => selectPage(page - 1)}>Previous page</button>}
          {state.data.next && <button className="button" onClick={() => selectPage(page + 1)}>Next page</button>}
        </div>
      )}
    </section>
  );
}

export function ProductDetails() {
  const { slug } = useParams();
  const state = usePublicApi(`catalog/products/${encodeURIComponent(slug)}/`);
  const product = state.data;
  const { add, items, loading, saving: savingCart, awaitingCart, error: cartError } = useCart();
  const [variantParams, setVariantParams] = useSearchParams();
  const selection = variantParams.get('variant') || '';
  function setSelection(id) {
    const next = new URLSearchParams(variantParams);
    next.set('variant', id);
    setVariantParams(next, { replace: true, preventScrollReset: true });
  }
  const [quantity, setQuantity] = useState(1);
  const [confirmation, setConfirmation] = useState('');
  const [wishlistError, setWishlistError] = useState('');
  const [saving, setSaving] = useState(false);
  const { user } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  async function saveProduct() {
    if (!user) {
      navigate('/login', { state: { returnTo: location.pathname } });
      return;
    }
    setSaving(true);
    setWishlistError('');
    setConfirmation('');
    try {
      await accountRequest('/commerce/wishlist-items/', { method: 'POST', payload: { product: product.id } });
      setConfirmation('Saved to your wishlist.');
    } catch (error) {
      setWishlistError(error.message);
    } finally {
      setSaving(false);
    }
  }
  if (state.error) return <p className="store-section" role="alert">This product could not be loaded.</p>;
  if (!product) return <p className="store-section" role="status">Loading product…</p>;

  const variants = product.variants.filter(variant => variant.is_active);
  const configured = variants.filter(option => option.plant_size && option.planter_style);
  if (variants.some(option => option.bundle_plants?.length)) {
    return <BundleBuilder key={product.id} product={product} variants={variants.filter(option => option.bundle_plants?.length)} />;
  }
  const choices = configured.length ? configured : variants;
  const variant = choices.find(option => option.id === selection)
    ?? choices.find(option => option.stock > 0)
    ?? choices[0];
  const stock = variant?.stock ?? product.stock;
  const inCart = items.find(item => item.id === (variant?.id ?? product.id))?.quantity ?? 0;
  const price = variant?.price ?? product.base_price;
  const mrp = variant?.mrp ?? (Number(price) === Number(product.base_price) ? product.mrp : null);
  const available = product.is_available && stock > 0;
  const purchaseQuantity = Math.min(quantity, Math.max(1, stock - inCart));
  const addDisabled = loading || savingCart || awaitingCart || !available || stock <= inCart;
  const addLabel = !available ? 'Out of stock' : stock <= inCart ? 'Stock limit reached' : 'Add to Cart';
  async function addToCart() {
    if (await add(product, variant, purchaseQuantity)) setConfirmation('Added to your cart.');
  }

  async function buyNow() {
    if (await add(product, variant, purchaseQuantity)) navigate('/checkout');
  }

  return (
    <>
    <section className="store-section store-detail">
      <ProductGallery key={variant?.id ?? product.id} product={product} variant={variant} />
      <div>
        <Link to={shopLink(product.category_slug)}>{product.category_name}</Link>
        <h1>{product.name}</h1>
        <p className={available ? 'detail-stock' : 'detail-stock unavailable'}>{available ? 'In stock' : 'Out of stock'}</p>
        {product.review_count > 0 && <p>★ {product.average_rating} · {product.review_count} {product.review_count === 1 ? 'review' : 'reviews'}</p>}
        <p>{product.description}</p>
        {configured.length > 0 ? (
          <PlantConfiguration variants={configured} selected={variant} onSelect={id => { setSelection(id); setConfirmation(''); }} />
        ) : variants.length > 0 && (variants.some(option => option.colour_name) ? (
          <VariantSwatches variants={variants} selected={variant} onSelect={id => { setSelection(id); setConfirmation(''); }} />
        ) : variants.length > 12 ? (
          <label className="variant-swatches">
            Product Options
            <select value={variant.id} onChange={event => { setSelection(event.target.value); setConfirmation(''); }}>
              {variants.map(option => (
                <option key={option.id} value={option.id}>{option.name} · {money.format(option.price)}{option.stock < 1 ? ' · Out of stock' : ''}</option>
              ))}
            </select>
          </label>
        ) : (
          <fieldset className="variant-swatches">
            <legend>{product.plant_placement ? 'Plant Size' : 'Product Options'}</legend>
            <div className="swatch-options">
              {variants.map(option => <button key={option.id} type="button" aria-pressed={option.id === variant.id}
                onClick={() => { setSelection(option.id); setConfirmation(''); }}>
                {option.name}{option.stock < 1 && <small>Out of stock</small>}
              </button>)}
            </div>
          </fieldset>
        ))}
        <div className="detail-price">
          <strong>{money.format(price)}</strong>
          {Number(mrp) > Number(price) && <del aria-label={`MRP ${money.format(mrp)}`}>{money.format(mrp)}</del>}
        </div>
        <p className="price-tax-note">Inclusive of all taxes</p>
        <div className="product-quantity">
          <span>Quantity</span>
          <button type="button" aria-label="Decrease quantity" disabled={purchaseQuantity <= 1} onClick={() => setQuantity(purchaseQuantity - 1)}>−</button>
          <output aria-live="polite">{purchaseQuantity}</output>
          <button type="button" aria-label="Increase quantity" disabled={addDisabled || purchaseQuantity >= stock - inCart} onClick={() => setQuantity(purchaseQuantity + 1)}>+</button>
        </div>
        <div className="control-row">
          <button type="button" className="button" disabled={addDisabled}
            onClick={addToCart}>
            <ShoppingBag size={18} aria-hidden="true" />
            {addLabel}
          </button>
          <button type="button" className="button" disabled={addDisabled} onClick={buyNow}>Buy Now</button>
          {user && !preview && <button type="button" className={`button button-outline wishlist-action ${confirmation === "Saved to your wishlist." ? "wishlist-saved" : ""}`} disabled={saving} onClick={saveProduct}><Heart size={18} aria-hidden="true" /> {confirmation === "Saved to your wishlist." ? "Saved to Wishlist" : "Save to Wishlist"}</button>}
        </div>
        <p role="status">{confirmation}</p>
        {wishlistError && <p role="alert">{wishlistError}</p>}
        {cartError && <p role="alert">{cartError} <Link to="/cart">Open cart</Link></p>}
        <div className="product-shopping-notes"><span><Truck size={18} /> Delivery across Karnataka</span><span><ShoppingBag size={18} /> Cash on delivery</span></div>
        <details className="product-care-details"><summary>Plant care and size details</summary><PlantCareCues product={product} /><PlantSize height={variant?.height_cm} /></details>
      </div>
    </section>
    <div className="mobile-purchase-bar">
      <strong>{money.format(price)}</strong>
      <button type="button" className="button button-outline" disabled={addDisabled} onClick={addToCart}><ShoppingBag size={17} aria-hidden="true" />{confirmation === 'Added to your cart.' ? 'Added to Cart' : addLabel}</button>
      <button type="button" className="button" disabled={addDisabled} onClick={buyNow}>Buy Now</button>
    </div>
    {!configured.length && product.plant_placement && variant?.pot_diameter_cm > 0 && <PlantPairing key={variant.id} plant={product} plantVariant={variant} />}
    <ProductSuggestions category={product.category_slug} exclude={[product.slug]} title="You Might Also Like" />
    </>
  );
}
