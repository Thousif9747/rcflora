import { useState } from 'react';
import { Check, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router';
import { Bloom } from './BotanicalMotion.jsx';
import { ProductCard } from './DesignKit.jsx';
import { useCart } from '../context/GuestCart.jsx';
import { usePublicApi } from '../hooks/usePublicApi.js';

const preferenceLabels = {
  plant_placement: { indoor: 'indoor spaces', balcony: 'balconies', outdoor: 'outdoor spaces' },
  plant_light: { low: 'low light', indirect: 'indirect light', direct: 'direct sun' },
  plant_watering: { occasional: 'occasional watering', moderate: 'moderate watering', frequent: 'frequent watering' },
};
const listFormat = new Intl.ListFormat('en-IN');

function CatalogItem({ product, preferences }) {
  const matches = Object.entries(preferenceLabels).flatMap(([key, labels]) =>
    preferences?.get(key) && preferences.get(key) === product[key] ? [labels[product[key]]] : [],
  );
  const { add, items, loading, saving, awaitingCart } = useCart();
  const [message, setMessage] = useState('');
  const variants = (product.variants ?? []).filter(variant => variant.is_active);
  const variant = variants[0];
  const displayVariant = variants.find(option => option.id === product.cheapest_variant?.id);
  const displayPrice = product.cheapest_variant?.price ?? product.base_price;
  const displayMrp = displayVariant?.mrp ?? (
    Number(displayPrice) === Number(product.base_price) ? product.mrp : null
  );
  const purchasable = product.is_available && (variants.length
    ? variants.some(option => option.stock > 0)
    : product.stock > 0);
  const current = items.find(item => item.id === (variant?.id ?? product.id));
  const atLimit = (current?.quantity ?? 0) >= (variant?.stock ?? product.stock);
  const path = `/products/${product.slug}`;

  async function quickAdd() {
    setMessage('');
    const added = await add(product, variant);
    setMessage(added ? 'Added to cart' : 'Could not add this item. Please try again.');
  }

  return (
    <div className="catalog-tile catalog-shop-card">
      <Link to={path} aria-label={product.name}>
        {product.category_slug === 'outdoor-plants' && <Bloom className="tile-bloom" />}
        <ProductCard product={{
          name: product.name,
          tagline: product.description || product.unit_label || product.category_name,
          price: displayPrice,
          mrp: displayMrp,
          averageRating: product.average_rating,
          reviewCount: product.review_count,
          image: { alt: '', src: product.image_url },
        }} />
      </Link>
      {matches.length > 0 && <p className="finder-match">Suits {listFormat.format(matches)}.</p>}
      {purchasable ? (
        variants.some(option => option.bundle_plants?.length) ? <Link className="catalog-action" to={path}>Build Your Bundle</Link> :
        variants.length > 1 || variants.some(option => option.plant_size) ? <Link className="catalog-action" to={path}>Choose Options</Link> :
          <button className="catalog-action" type="button" disabled={loading || saving || awaitingCart || atLimit}
            aria-label={`Add ${product.name} to cart`} onClick={quickAdd}>
            {message === 'Added to cart' ? <Check size={16} aria-hidden="true" /> : <ShoppingBag size={16} aria-hidden="true" />} {atLimit ? 'Stock limit reached' : 'Add to Cart'}
          </button>
      ) : <span className="catalog-action catalog-unavailable">Out of Stock</span>}
      {message && <p className="catalog-add-status" role="status">{message} {message === 'Added to cart' && <Link to="/cart">View cart</Link>}</p>}
    </div>
  );
}

export function CatalogProducts({ products, preferences }) {
  return <div className="store-products">{products.map(product => <CatalogItem key={product.id} product={product} preferences={preferences} />)}</div>;
}

export default function ProductSuggestions({ category, exclude, title }) {
  const params = new URLSearchParams({ in_stock: 'true' });
  if (category) params.set('category', category);
  const primary = usePublicApi(`catalog/products/?${params}`);
  const fallback = usePublicApi('catalog/products/?in_stock=true&is_featured=true');
  const used = new Set(exclude);
  const matches = [...(primary.data?.results ?? []), ...(fallback.data?.results ?? [])].filter(product => {
    if (used.has(product.slug)) return false;
    used.add(product.slug);
    return true;
  }).slice(0, 4);
  if (!matches.length) return null;
  return (
    <section className="store-section suggestions">
      <div className="section-heading"><h2>{title}</h2><Link to="/shop">Browse the shop →</Link></div>
      <CatalogProducts products={matches} />
    </section>
  );
}
