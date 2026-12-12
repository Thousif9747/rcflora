import StoreLocation from '../components/StoreLocation.jsx';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, Field } from '../components/DesignKit.jsx';

const topics = {
  general: 'General question',
  order: 'Order support',
  returns: 'Returns and replacements',
  gifting: 'Corporate gifting',
  garden: 'Garden services',
};

const gardenServices = {
  balcony: 'Balcony & Patio Gardens',
  repotting: 'Repotting & Plant Care',
  selection: 'Plant Selection',
};

export function Contact() {
  const [params] = useSearchParams();
  const requestedTopic = params.get('topic');
  const topic = Object.hasOwn(topics, requestedTopic) ? requestedTopic : 'general';
  const serviceKey = params.get('service');
  const service = topic === 'garden' && Object.hasOwn(gardenServices, serviceKey) ? gardenServices[serviceKey] : '';
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setMessage(null);
    try {
      const response = await fetch('/api/enquiries/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || Object.values(result).flat()[0] || 'Please check your enquiry and try again.');
      form.reset();
      setMessage({ text: result.detail, success: true });
    } catch (error) {
      setMessage({ text: error.message, success: false });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Contact RC Flora</h1><StoreLocation />
      <form key={service || topic} className="store-form" onSubmit={submit}>
        <Field label="Name" name="name" id="enquiry-name" autoComplete="name" maxLength={120} required />
        <Field label="Email" name="email" id="enquiry-email" type="email" autoComplete="email" required />
        <label className="field">Topic
          <select name="topic" defaultValue={topic}>
            {Object.entries(topics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <Field label="Order reference (optional)" name="order_reference" id="enquiry-order" maxLength={24} />
        <label className="field">Message<textarea name="message" rows={5} maxLength={2000} defaultValue={service ? `I would like to enquire about ${service}. ` : undefined} required /></label>
        {message && <p role={message.success ? 'status' : 'alert'}>{message.text}</p>}
        <Button type="submit" disabled={submitting}>{submitting ? 'Sending…' : 'Send Enquiry'}</Button>
      </form>
    </section>
  );
}

export function ShippingHelp() {
  return (
    <section className="store-section account-page support-page">
      <h1>Shipping &amp; Delivery</h1>
      <h2>Check your PIN code</h2>
      <p>Check whether RC Flora delivers to your area. Where available, you’ll see the delivery fee and estimated delivery time. Checkout confirms the fee for your order.</p>
      <Link className="button" to="/delivery-check">Check Delivery</Link>
      <h2>Follow your order</h2>
      <p>Sign in to see the latest order status and tracking history.</p>
      <Link className="button button-outline" to="/orders">Track My Order</Link>
    </section>
  );
}

export function ReturnsHelp() {
  return (
    <section className="store-section account-page support-page">
      <h1>Returns &amp; Replacements</h1>
      <p>If a shipment arrives damaged or there’s a problem with an item, send the order reference and a description so the RC Flora team can review it.</p>
      <div className="control-row">
        <Link className="button" to="/claims">Track a Return Claim</Link>
        <Link className="button button-outline" to="/contact?topic=returns">Contact Returns Support</Link>
        <Link className="button button-outline" to="/orders">Find My Order</Link>
      </div>
    </section>
  );
}
