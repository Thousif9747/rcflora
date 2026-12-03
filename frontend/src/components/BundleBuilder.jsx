import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCart } from '../context/GuestCart.jsx';
import { usePublicApi } from '../hooks/usePublicApi.js';
import { BotanicalImage } from './DesignKit.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

function BundlePlant({ slug, selected, disabled, onToggle }) {
  const { data: plant, error } = usePublicApi('catalog/products/' + encodeURIComponent(slug) + '/');
  if (!plant) return <p>{error ? 'Plant details unavailable.' : 'Loading plant…'}</p>;
  return <button type="button" className="bundle-plant" aria-pressed={selected} disabled={disabled} onClick={onToggle}>
    <BotanicalImage src={plant.image_url} alt="" width={280} height={280} />
    <strong>{plant.name}</strong>
    <span>{selected ? '✓ Selected' : 'Select plant'}</span>
  </button>;
}

export default function BundleBuilder({ product, variants }) {
  const navigate = useNavigate();
  const { add, items, loading, saving, awaitingCart, error } = useCart();
  const [picks, setPicks] = useState([]);
  const [message, setMessage] = useState('');
  const eligible = [...new Set(variants.flatMap(option => option.bundle_plants))];
  const required = variants[0].bundle_plants.length;
  const selected = variants.find(option => option.bundle_plants.length === picks.length &&
    picks.every(slug => option.bundle_plants.includes(slug)));
  const quantityInCart = items.find(item => item.variantId === selected?.id)?.quantity ?? 0;
  const available = selected && selected.stock > quantityInCart && product.is_available;

  function toggle(slug) {
    setMessage('');
    setPicks(current => current.includes(slug) ? current.filter(pick => pick !== slug) : [...current, slug]);
  }

  async function addBundle(checkout = false) {
    if (!available || !await add(product, selected)) return;
    if (checkout) navigate('/checkout');
    else setMessage('Your bundle was added to the cart.');
  }

  return <section className="store-section bundle-builder">
    <Link to="/shop?category=combos">All plant combos</Link>
    <h1>{product.name}</h1>
    <p>{product.description}</p>
    <div className="bundle-summary">
      <strong>{money.format(selected?.price ?? product.base_price)}</strong>
      <span role="status">{picks.length} of {required} selected</span>
    </div>
    <div className="bundle-choices">
      {eligible.map(slug => <BundlePlant key={slug} slug={slug} selected={picks.includes(slug)}
        disabled={picks.length >= required && !picks.includes(slug)} onToggle={() => toggle(slug)} />)}
    </div>
    <div className="bundle-actions">
      <button type="button" className="button" disabled={!available || loading || saving || awaitingCart}
        onClick={() => addBundle()}>Add Bundle to Cart</button>
      <button type="button" className="button button-outline" disabled={!available || loading || saving || awaitingCart}
        onClick={() => addBundle(true)}>Buy Now</button>
      {picks.length === required && !available && <p>This selection is unavailable. Try changing one plant.</p>}
      {message && <p role="status">{message} <Link to="/cart">View cart</Link></p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}
