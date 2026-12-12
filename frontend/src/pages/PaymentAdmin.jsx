import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Button, Field } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

export default function PaymentAdmin() {
  const { user } = useSession();
  if (user.role !== 'ADM') return <Navigate to="/account" replace />;
  return <PaymentWorkspace />;
}

function PaymentWorkspace() {
  const [config, setConfig] = useState(null);
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest('/payments/config/'),
      accountRequest(`/payments/?status=PROOF_UPLOADED&page=${page}`),
    ]).then(([config, results]) => {
      if (active) {
        setConfig(config);
        setQueue(results);
      }
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page]);

  async function updateConfig(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!data.get('qr_code_image')?.size) data.delete('qr_code_image');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setConfig(await accountRequest('/payments/config/', { method: 'PATCH', payload: data }));
      setNotice('Payment settings saved.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function review(event, payment) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decision = event.nativeEvent.submitter.value;
    const remarks = String(form.get('remarks') || '').trim();
    if (decision === 'REJECTED' && !remarks) {
      setError('Enter the reason for rejecting this proof.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await accountRequest(`/payments/${payment.id}/review/`, { method: 'POST', payload: { decision, remarks } });
      setQueue(current => ({ ...current, results: current.results.filter(item => item.id !== payment.id) }));
      setNotice(`Payment ${decision.toLowerCase()}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function downloadProof(proof) {
    setError('');
    try {
      const blob = await accountRequest(`/payments/proofs/${proof.id}/download/`, { download: true });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = proof.original_filename || 'payment-proof';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Payment Administration</h1>
      <div className="control-row"><Link to="/admin/orders">Order Fulfilment</Link><a href="/django-admin/">Catalog and inventory</a></div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <h2>Payment settings</h2>
      {config && (
        <form className="store-form" onSubmit={updateConfig}>
          <label className="field">Payment methods<select name="checkout_mode" defaultValue={config.checkout_mode || config.checkout_method}>
            <option value="both">Cash on Delivery + QR payment</option><option value="cod">Cash on Delivery only</option><option value="online">QR payment only</option>
          </select></label>
          <Field label="UPI ID" id="store-upi-id" name="upi_id" defaultValue={config.upi_id} maxLength={100} />
          <label className="field">Bank transfer instructions<textarea name="payment_details" rows={4} defaultValue={config.payment_details} /></label>
          <Field label="UPI QR code" id="store-upi-qr" name="qr_code_image" type="file" accept="image/jpeg,image/png,image/webp" />
          {config.qr_code_image && <img src={config.qr_code_image} alt="Configured UPI QR code" width={120} />}
          <Button type="submit" disabled={busy}>Save payment settings</Button>
        </form>
      )}
      <h2>Pending payment proofs</h2>
      {queue?.results.length === 0 && <p>No proofs awaiting review.</p>}
      {queue?.results.map(payment => {
        const proof = payment.proofs.find(item => item.is_current);
        return (
          <article className="payment-review" key={payment.id}>
            <h3>{payment.order_number}</h3>
            <p>Expected amount ₹{payment.expected_amount}</p>
            {proof && <Button className="button-outline" onClick={() => downloadProof(proof)}>Download payment proof</Button>}
            <form className="store-form" onSubmit={event => review(event, payment)}>
              <Field id={`remarks-${payment.id}`} name="remarks" label="Review remarks" />
              <div className="control-row">
                <Button type="submit" value="APPROVED" disabled={busy || !proof}>Approve</Button>
                <Button type="submit" value="REJECTED" className="button-outline" disabled={busy || !proof}>Reject</Button>
              </div>
            </form>
          </article>
        );
      })}
      <div className="control-row">
        {queue?.previous && <Button className="button-outline" onClick={() => setPage(page - 1)}>Previous page</Button>}
        {queue?.next && <Button className="button-outline" onClick={() => setPage(page + 1)}>Next page</Button>}
      </div>
    </section>
  );
}
