import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Button, Field } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

const statusLabel = status => status.replaceAll('_', ' ').toLowerCase();
const claimLabel = claim => claim.claim_type === 'replacement' ? 'Replacement' : 'Refund';

export default function Claims({ staff = false }) {
  const { user } = useSession();
  if (staff && user.role !== 'ADM') return <Navigate to="/account" replace />;
  return <ClaimWorkspace staff={staff} />;
}

function ClaimWorkspace({ staff }) {
  const [params] = useSearchParams();
  const orderId = staff ? '' : params.get('order') || '';
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setOrder(null);
    setError('');
    const query = new URLSearchParams({ page });
    if (orderId) query.set('order', orderId);
    Promise.all([
      accountRequest(`/refunds/?${query}`),
      orderId ? accountRequest(`/orders/${encodeURIComponent(orderId)}/`) : Promise.resolve(null),
    ]).then(([claims, order]) => {
      if (active) { setData(claims); setOrder(order); }
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page, orderId]);

  async function submit(event, claim) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = event.nativeEvent.submitter?.value;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let response;
      if (!claim) {
        form.set('order', order.id);
        if (!form.get('photo')?.size) form.delete('photo');
        response = await accountRequest('/refunds/', { method: 'POST', payload: form });
        setData(current => ({ ...current, results: [response, ...current.results] }));
        setNotice('Your claim was submitted for review.');
      } else {
        const operation = action === 'COMPLETED' ? 'complete' : 'review';
        response = await accountRequest(`/refunds/${claim.id}/${operation}/`, {
          method: 'POST', payload: { remarks: form.get('remarks'), decision: action },
        });
        setData(current => ({ ...current, results: current.results.map(item => item.id === claim.id ? response : item) }));
        setNotice('Claim updated.');
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function downloadPhoto(claim) {
    setError('');
    try {
      const blob = await accountRequest(`/refunds/${claim.id}/photo/`, { download: true });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `claim-photo-${claim.order_number}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>{staff ? 'Review Return Claims' : 'My Return Claims'}</h1>
      {!staff && <Link to="/orders">View My Orders</Link>}
      {order && <p>Order {order.order_number}</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading claims…</p>}
      {data?.results.length === 0 && order?.current_status === 'DELIVERED' && (
        <form className="store-form" onSubmit={submit}>
          <label className="field">Request type
            <select name="claim_type"><option value="replacement">Replacement</option><option value="refund">Refund</option></select>
          </label>
          <label className="field">Describe the issue
            <textarea name="reason" rows={5} maxLength={2000} required />
          </label>
          <Field label="Photo of the issue (optional)" id="claim-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
          <p>JPEG, PNG, or WebP up to 5 MB.</p>
          <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit Claim'}</Button>
        </form>
      )}
      {data?.results.length === 0 && !order && <p>No claims yet.</p>}
      {data?.results.length === 0 && order && order.current_status !== 'DELIVERED' && <p>Claim requests are available after delivery.</p>}
      {data?.results.map(claim => (
        <article className="payment-review" key={claim.id}>
          <h3>{claimLabel(claim)} · {claim.order_number}</h3>
          <p className="status-label">{statusLabel(claim.current_status)}</p>
          <p>{claim.reason}</p>
          {claim.has_photo && <Button className="button-outline" onClick={() => downloadPhoto(claim)}>Download Claim Photo</Button>}
          {claim.admin_remarks && <p>Review notes: {claim.admin_remarks}</p>}
          {staff && ['REQUESTED', 'UNDER_REVIEW', 'APPROVED'].includes(claim.current_status) && (
            <form className="store-form" onSubmit={event => submit(event, claim)}>
              <Field id={`claim-${claim.id}`} label="Review or completion notes" name="remarks" />
              <div className="control-row">
                {claim.current_status === 'APPROVED'
                  ? <Button type="submit" value="COMPLETED" disabled={busy}>Mark Resolved</Button>
                  : <>
                    <Button type="submit" value="APPROVED" disabled={busy}>Approve</Button>
                    <Button type="submit" value="REJECTED" className="button-outline" disabled={busy}>Reject</Button>
                  </>}
              </div>
              {claim.current_status === 'APPROVED' && <p>Mark resolved after handling the refund or replacement.</p>}
            </form>
          )}
        </article>
      ))}
      <div className="control-row">
        {data?.previous && <Button className="button-outline" onClick={() => setPage(page - 1)}>Previous page</Button>}
        {data?.next && <Button className="button-outline" onClick={() => setPage(page + 1)}>Next page</Button>}
      </div>
    </section>
  );
}
