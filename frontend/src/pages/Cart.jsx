import preview from '../catalogPreview.js';
import { Link } from 'react-router';
import { Minus, Plus, Sprout, Trash2 } from 'lucide-react';
import ProductSuggestions from '../components/ProductSuggestions.jsx';
import { BotanicalImage } from '../components/DesignKit.jsx';
import { useCart } from '../context/GuestCart.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function Cart() {
  const { items, changeQuantity, loading, saving, error, retry, awaitingCart } = useCart();
  const subtotal = items.reduce((sum, item) => sum + Math.round(Number(item.lineTotal ?? Number(item.price) * item.quantity) * 100), 0);

  return (
    <>
    <section className="store-section cart-page">
      <h1>My Cart</h1>
      {error && <p role="alert">{error}</p>}
      {awaitingCart && error && <button className="button" type="button" onClick={retry}>Retry cart sync</button>}
      {loading ? <p role="status">Loading your cart…</p> : awaitingCart ? null : items.length ? (
        <>
          <ul className="cart-items">
            {items.map(item => (
              <li key={item.id} className="cart-item">
                <BotanicalImage width={120} height={140} src={item.image} alt={item.name} />
                <div>
                  <Link to={`/products/${item.slug}`}><h3>{item.name}</h3></Link>
                  {item.variantName && <p>{item.variantName}</p>}
                  <strong>{money.format(item.lineTotal ?? Number(item.price) * item.quantity)}</strong>
                  <div className="cart-stepper">
                    <button type="button" aria-label={`Decrease quantity of ${item.name}`} disabled={saving || item.quantity === 1} onClick={() => changeQuantity(item.id, item.quantity - 1)}><Minus size={17} /></button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button type="button" aria-label={`Increase quantity of ${item.name}`} disabled={saving || item.quantity >= item.stock} onClick={() => changeQuantity(item.id, item.quantity + 1)}><Plus size={17} /></button>
                    <button type="button" aria-label={`Remove ${item.name}`} disabled={saving} onClick={() => changeQuantity(item.id, 0)}><Trash2 size={17} /></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="cart-subtotal">Item subtotal <strong>{money.format(subtotal / 100)}</strong></p>
          {preview ? <p>This is a demo cart. Orders are unavailable in this preview.</p> : items.every(item => item.quantity <= item.stock) ? <Link to="/checkout" className="button">Proceed to Checkout</Link> : <p>Adjust unavailable items before checkout.</p>}
        </>
      ) : <div className="empty-cart"><Sprout size={38} aria-hidden="true" /><p>Your cart is empty.</p><Link to="/plant-finder" className="button">Find a Plant</Link></div>}
      <Link to="/shop" className="button button-outline">Continue shopping</Link>
    </section>
    {items.length > 0 && <ProductSuggestions exclude={items.map(item => item.slug)} title="More for Your Garden" />}
    </>
  );
}
