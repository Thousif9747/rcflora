import { useState } from 'react';
import { Button, Field } from '../components/DesignKit.jsx';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function DeliveryCheck() {
  const [postalCode, setPostalCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function check(event) {
    event.preventDefault();
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const response = await fetch('/api/serviceability/check/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postal_code: postalCode }),
      });
      if (!response.ok) throw new Error('Delivery could not be checked. Please try again.');
      setResult(await response.json());
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Check Delivery</h1>
      <form className="store-form" onSubmit={check}>
        <Field label="Delivery PIN code" id="delivery-pin" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6}
          value={postalCode} onChange={event => { setPostalCode(event.target.value); setResult(null); setError(''); }} required />
        <Button type="submit" disabled={loading}>{loading ? 'Checking…' : 'Check Delivery'}</Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result?.postal_code === postalCode && (
        <div className="delivery-result" role="status">
          <strong>{result.message}</strong>
          {result.serviceable && result.area?.estimated_delivery_days != null && <p>Estimated delivery in {result.area.estimated_delivery_days} days.</p>}
          {result.serviceable && result.area?.delivery_fee != null && <p>Delivery fee {currency.format(result.area.delivery_fee)}.</p>}
        </div>
      )}
    </section>
  );
}
