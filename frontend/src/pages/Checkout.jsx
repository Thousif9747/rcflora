import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { GiftCard, OrderTimeline } from '../components/OrderGestures.jsx';
import { Button, Field } from '../components/DesignKit.jsx';
import { useCart } from '../context/GuestCart.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const label = value => value.replaceAll('_', ' ').toLowerCase();

export function Checkout({ demo = false }) {
  const { user } = useSession();
  const [guestKey] = useState(() => sessionStorage.getItem('rc-flora:checkout-key') || crypto.randomUUID());
  const { items, clearCart, loading, saving, awaitingCart } = useCart();
  const navigate = useNavigate();
  const [payment, setPayment] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [postalCode, setPostalCode] = useState('');
  const [address, setAddress] = useState({ street: '', city: '', state: '' });
  const [locating, setLocating] = useState(false);
  const [giftNote, setGiftNote] = useState('');
  const [ribbon, setRibbon] = useState(false);
  const [delivery, setDelivery] = useState(null);
  const [checking, setChecking] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [configError, setConfigError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (demo) return undefined;
    let active = true;
    accountRequest('/payments/config/')
      .then(data => { if (active) setPayment(data); })
      .catch(error => { if (active) setConfigError(error.message); });
    return () => { active = false; };
  }, [demo]);

  const methods = payment?.available_methods ?? (payment ? [payment.checkout_method] : []);
  const selectedMethod = methods.includes(paymentMethod) ? paymentMethod : methods[0];
  const available = Boolean(selectedMethod);
  const quote = delivery?.postal_code === postalCode ? delivery : null;
  const itemTotal = items.reduce((paisa, item) => paisa + Math.round(Number(item.lineTotal ?? item.price * item.quantity) * 100), 0) / 100;
  const fee = Number(quote?.area?.delivery_fee ?? 0);

  async function useCurrentLocation() {
    if (!window.isSecureContext || !navigator.geolocation) {
      setQuoteError('Location is unavailable on this device. Enter your address manually.');
      return;
    }
    setLocating(true);
    setQuoteError('');
    setDelivery(null);
    try {
      const locate = highAccuracy => new Promise((resolve, reject) => {
        const timeout = highAccuracy ? 15000 : 10000;
        const timer = setTimeout(() => reject({ code: 3 }), timeout + 1000);
        navigator.geolocation.getCurrentPosition(
          result => { clearTimeout(timer); resolve(result); },
          problem => { clearTimeout(timer); reject(problem); },
          { enableHighAccuracy: highAccuracy, timeout, maximumAge: 60000 },
        );
      });
      const { coords } = await locate(false).catch(problem => {
        if (problem.code === 2 || problem.code === 3) return locate(true);
        throw problem;
      });
      const result = await accountRequest('/serviceability/check/', {
        method: 'POST', payload: { latitude: coords.latitude, longitude: coords.longitude },
      });
      if (result.address) {
        setAddress(current => ({
          street: current.street || result.address.street || '',
          city: result.address.city || current.city,
          state: result.address.state || current.state,
        }));
      }
      if (result.postal_code) {
        setPostalCode(result.postal_code);
        setDelivery(result);
      } else setQuoteError(result.message || 'Enter your delivery PIN code manually.');
    } catch (problem) {
      const messages = {
        1: 'Allow location for this site using your browser’s site settings, then try again. You can also enter your address manually.',
        2: 'Your device could not find its location. Turn on device location services and try again, or enter your address.',
        3: 'Finding your location took too long. Try again with location services enabled, or enter your address.',
      };
      setQuoteError(messages[problem.code] || (problem instanceof Error ? problem.message : 'Your location could not be found. Enter your address manually.'));
    } finally { setLocating(false); }
  }

  async function checkDelivery() {
    setChecking(true);
    setQuoteError('');
    setDelivery(null);
    try {
      const result = await accountRequest('/serviceability/check/', {
        method: 'POST', payload: { postal_code: postalCode },
      });
      setDelivery(result);
    } catch (error) {
      setQuoteError(error.message);
    } finally {
      setChecking(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (demo || !available || !quote?.serviceable || busy || saving || awaitingCart || !items.length) return;
    setBusy(true);
    setError('');
    try {
      if (!user) sessionStorage.setItem('rc-flora:checkout-key', guestKey);
      const order = await accountRequest(user ? '/orders/' : `/orders/guest/${guestKey}/`, {
        method: 'POST',
        payload: {
          ...Object.fromEntries(new FormData(event.currentTarget)),
          payment_method: selectedMethod,
          ...(!user && { items: items.map(item => ({ product: item.productId, variant: item.variantId || null, quantity: item.quantity })) }),
        },
      });
      clearCart();
      if (!user) {
        sessionStorage.setItem(`rc-flora:order:${order.id}`, guestKey);
        sessionStorage.removeItem('rc-flora:checkout-key');
      }
      navigate(`/orders/${order.id}`, { replace: true });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Checkout</h1>
      {demo && <p role="note">Checkout preview only. Use sample details to try the form. Order placement and location lookup require the store backend.</p>}
      {loading ? <p role="status">Loading your cart…</p> : awaitingCart ? <p><Link to="/cart">Return to your cart to retry syncing.</Link></p> : !items.length ? <p>Your cart is empty. <Link to="/shop">Browse plants</Link></p> : (
        <form className="store-form" onSubmit={submit}>
          <h2>Delivery address</h2>
          {!demo && <Button className="button-outline" onClick={useCurrentLocation} disabled={locating || checking}>
            {locating ? 'Finding your address…' : 'Use Current Location'}
          </Button>}
          <Field label="Full name" id="shipping-name" name="shipping_full_name" autoComplete="shipping name" maxLength={255} required />
          <Field label="Mobile number" id="shipping-phone" name="shipping_phone" type="tel" autoComplete="shipping tel" maxLength={20} required />
          <Field label="Street address" id="shipping-address" name="shipping_address" autoComplete="shipping address-line1" maxLength={255} required
            value={address.street} onChange={event => setAddress({ ...address, street: event.target.value })} />
          <Field label="City" id="shipping-city" name="shipping_city" autoComplete="shipping address-level2" maxLength={100} required
            value={address.city} onChange={event => setAddress({ ...address, city: event.target.value })} />
          <Field label="State" id="shipping-state" name="shipping_state" autoComplete="shipping address-level1" maxLength={100} required
            value={address.state} onChange={event => setAddress({ ...address, state: event.target.value })} />
          <Field label="PIN code" id="shipping-postal-code" name="shipping_postal_code" inputMode="numeric" pattern="[1-9][0-9]{5}"
            maxLength={6} autoComplete="shipping postal-code" value={postalCode} required
            onChange={event => { setPostalCode(event.target.value); setQuoteError(''); }} />
          {!demo && <Button className="button-outline" onClick={checkDelivery} disabled={locating || checking || !/^[1-9][0-9]{5}$/.test(postalCode)}>
            {checking ? 'Checking delivery…' : 'Check delivery'}
          </Button>}
          {quoteError && <p role="alert">{quoteError}</p>}
          {quote && <p role="status">{quote.message}{quote.serviceable && quote.area?.estimated_delivery_days != null
            ? ` Allow ${quote.area.estimated_delivery_days} days for delivery.` : ''}</p>}
          {quote?.serviceable && (
            <dl className="checkout-total">
              <div><dt>Items</dt><dd>{money.format(itemTotal)}</dd></div>
              <div><dt>Delivery</dt><dd>{money.format(fee)}</dd></div>
              <div><dt>Estimated total</dt><dd>{money.format(itemTotal + fee)}</dd></div>
            </dl>
          )}
          <details className="checkout-gift">
            <summary>Add a gift note</summary>
            <label className="field">Gift message
              <textarea name="gift_note" value={giftNote} onChange={event => setGiftNote(event.target.value)} onBlur={() => { if (giftNote.trim()) setRibbon(true); }} maxLength={220} rows={3} />
            </label>
            {giftNote.trim() && <GiftCard note={giftNote} ribbon={ribbon} />}
          </details>
          <h2>Payment</h2>
          {demo ? <p>Cash on Delivery · {money.format(itemTotal)} before delivery</p> : configError ? <p role="alert">{configError}</p> : !payment ? <p role="status">Loading payment options…</p> :
            available ? <fieldset className="checkout-methods"><legend>Choose how to pay</legend>
              {methods.map(method => <label key={method}><input type="radio" name="selected_payment" value={method} checked={selectedMethod === method} onChange={() => setPaymentMethod(method)} />
                <strong>{method === 'cod' ? 'Cash on Delivery' : 'UPI / QR payment'}</strong><span>{method === 'cod' ? 'Pay in cash when your order arrives.' : 'Place your order, scan the QR and upload payment proof for verification.'}</span></label>)}
            </fieldset> : <p>Payment is unavailable until the shop configures a payment method.</p>}
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={!available || !quote?.serviceable || busy || saving}>{busy ? 'Placing order…' : 'Place order'}</Button>
        </form>
      )}
    </section>
  );
}

export function OrderDetails() {
  const { id } = useParams();
  const { user } = useSession();
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [state, setState] = useState({ id: '', order: null, payment: null, error: '' });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const guestKey = sessionStorage.getItem(`rc-flora:order:${id}`);
        const order = await accountRequest(guestKey ? `/orders/guest/${guestKey}/` : `/orders/${encodeURIComponent(id)}/`);
        if (active) setState({ id, order, payment: order.payment_details || null, error: '' });
        if (user && user.role !== 'DLV' && order.payment?.id && order.payment.current_status !== 'COD') {
          const payment = await accountRequest(`/payments/${order.payment.id}/`);
          if (active) setState({ id, order, payment, error: '' });
        }
      } catch (error) {
        if (active) setState(current => ({ id, order: current.id === id ? current.order : null, payment: null, error: error.message }));
      }
    }
    load();
    return () => { active = false; };
  }, [id, user?.role]);

  const { order, payment, error } = state.id === id ? state : {};

  async function uploadProof(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setUploading(true);
    setUploadError('');
    try {
      const guestKey = sessionStorage.getItem(`rc-flora:order:${id}`);
      const updatedPayment = await accountRequest(guestKey ? `/orders/guest/${guestKey}/payment-proof/` : `/payments/${payment.id}/upload_proof/`, {
        method: 'POST', payload: formData,
      });
      setState(current => current.id === id ? { ...current, payment: updatedPayment } : current);
      const updatedOrder = await accountRequest(guestKey ? `/orders/guest/${guestKey}/` : `/orders/${encodeURIComponent(id)}/`);
      setState(current => current.id === id ? { ...current, order: updatedOrder } : current);
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <section className="store-section account-page">
      {user?.role === 'DLV' ? <Link to="/delivery">Assigned Deliveries</Link> : <Link to="/shop">Continue shopping</Link>}
      {error && <p role="alert">{error}</p>}
      {!order && !error && <p role="status">Loading order…</p>}
      {order && (
        <>
          <h1>{order.order_number}</h1>
          <p className="status-label">{label(order.current_status)}</p>
          <ul className="order-list">
            {order.items.map(item => <li key={item.id}>{item.quantity} × {item.product_name}{item.variant_name && ` · ${item.variant_name}`}</li>)}
          </ul>
          <p>Delivery fee {money.format(order.shipping_fee ?? 0)}</p>
          <p className="cart-subtotal">Order total <strong>{money.format(order.total_amount)}</strong></p>
          {user?.id === order.user && order.current_status === 'DELIVERED' && (
            <Link className="button button-outline" to={`/claims?order=${order.id}`}>Request or Track a Return</Link>
          )}
          <h2>Tracking history</h2>
          <OrderTimeline history={order.status_history} status={order.current_status} />
          {order.gift_note && <GiftCard note={order.gift_note} />}
          {['COD', 'COLLECTED'].includes(order.payment?.current_status) && (
            <section className="order-payment">
              <h2>Cash on Delivery</h2>
              <p>{order.payment.current_status === 'COLLECTED' ? 'Cash payment collected.' :
                order.current_status === 'CANCELLED' ? 'Order cancelled.' : `Pay ${money.format(order.total_amount)} in cash on delivery.`}</p>
            </section>
          )}
          {payment && payment.chosen_method !== 'cod' && order.current_status !== 'CANCELLED' && (
            <section className="order-payment">
              <h2>UPI / QR Payment</h2>
              <p>Pay exactly <strong>{money.format(order.total_amount)}</strong>. Upload your payment screenshot below. Payment is confirmed after the shop verifies it.</p>
              {payment.current_status === 'PROOF_UPLOADED' && <p role="status">Payment proof received. Waiting for shop verification.</p>}
              {payment.admin_remarks && <p>{payment.admin_remarks}</p>}
              <p className="status-label">{label(payment.current_status)}</p>
              {['INITIATED', 'PROOF_UPLOADED', 'REJECTED'].includes(payment.current_status) && (
                <form className="store-form proof-upload" onSubmit={uploadProof}>
                  <Field label="Payment screenshot" id="payment-proof" name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
                  {uploadError && <p role="alert">{uploadError}</p>}
                  <Button type="submit" disabled={uploading}>{uploading ? 'Uploading…' : payment.current_status === 'PROOF_UPLOADED' ? 'Replace payment proof' : 'Upload payment proof'}</Button>
                </form>
              )}
              {['INITIATED', 'REJECTED'].includes(payment.current_status) && (
                <>
                  {payment.upi_id && <><p>UPI ID <strong>{payment.upi_id}</strong></p><a className="button" href={`upi://pay?${new URLSearchParams({pa:payment.upi_id,pn:'RC Flora',am:String(order.total_amount),cu:'INR',tn:order.order_number})}`}>Pay using a UPI app</a></>}
                  {payment.payment_details && <p className="payment-instructions">{payment.payment_details}</p>}
                  {payment.qr_code_image && <img src={payment.qr_code_image} alt="UPI payment QR code" width={200} />}
                </>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
