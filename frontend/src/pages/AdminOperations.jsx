import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { accountRequest, useSession } from '../context/Session.jsx';

function useAdminRecords(path, revision = 0) {
  const [state, setState] = useState({});
  useEffect(() => {
    let current = true;
    accountRequest(path).then(data => { if (current) setState({ path, data }); })
      .catch(error => { if (current) setState({ path, error: error.message }); });
    return () => { current = false; };
  }, [path, revision]);
  return state.path === path ? state : {};
}

export function AdminUsers() {
  const [query, setQuery] = useSearchParams();
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const { user } = useSession();
  const state = useAdminRecords('/auth/users/?' + query, revision);
  const page = Number(query.get('page')) || 1;
  const roles = [['CUS', 'Customer'], ['DLV', 'Delivery partner'], ['ADM', 'Administrator']];
  async function mutate(path, method, payload, success) {
    setSaving(true);
    setMessage(null);
    try {
      await accountRequest(path, { method, payload });
      setMessage({ text: success });
      setRevision(number => number + 1);
      return true;
    } catch (error) {
      setMessage({ error: true, text: error.message });
      return false;
    } finally { setSaving(false); }
  }
  return <section className="admin-overview">
    <h1>Users</h1>
    <details className="card admin-card"><summary>Create User</summary>
      <form className="admin-product-form" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const payload = Object.fromEntries(new FormData(form));
        if (await mutate('/auth/users/', 'POST', payload, 'User created.')) form.reset();
      }}>
        <fieldset disabled={saving}><legend>New account</legend><div className="admin-field-grid">
          <label>Name<input name="full_name" required /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Phone<input name="phone" type="tel" /></label>
          <label>Initial password<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
          <label>Role<select name="role">{roles.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        </div><button className="button">Create User</button></fieldset>
      </form>
    </details>
    <form className="admin-product-search" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setQuery([...form].filter(([, value]) => value));
    }}>
      <label>Search users<input name="search" type="search" defaultValue={query.get('search') || ''} /></label>
      <label>Role<select name="role" defaultValue={query.get('role') || ''}><option value="">All roles</option>
        {roles.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <button className="button button-outline">Filter</button>
    </form>
    {state.error && <p role="alert">{state.error}</p>}
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    {!state.data && !state.error && <p role="status">Loading users…</p>}
    <div className="admin-product-list">
      {state.data?.results.map(account => <article className="card admin-card" key={account.id}>
        <h2>{account.profile?.full_name || account.email}</h2>
        <p>{account.email} · {roles.find(([key]) => key === account.role)?.[1]} · {account.is_active ? 'Active' : 'Inactive'}</p>
        {account.phone && <p>{account.phone}</p>}
        <form className="admin-product-search" onSubmit={event => {
          event.preventDefault();
          mutate('/auth/users/' + account.id + '/update_profile/', 'PATCH',
            {gst_number: new FormData(event.currentTarget).get('gst_number')}, 'GST number saved.');
        }}>
          <label>GST number<input name="gst_number" defaultValue={account.profile?.gst_number ?? ''} maxLength={15} /></label>
          <button className="button button-outline" disabled={saving}>Save GST</button>
          {user.id !== account.id && <button className="button button-outline" type="button" disabled={saving}
            onClick={() => mutate('/auth/users/' + account.id + '/toggle-active/', 'POST', {}, 'Account status updated.')}>
            {account.is_active ? 'Deactivate' : 'Activate'}
          </button>}
        </form>
      </article>)}
    </div>
    <div className="control-row">
      {[['Previous', page - 1, state.data?.previous], ['Next', page + 1, state.data?.next]].map(([label, next, enabled]) => <button key={label}
        type="button" className="button button-outline" disabled={!enabled} onClick={() => {
          const params = new URLSearchParams(query);
          params.set('page', next);
          setQuery(params);
        }}>{label}</button>)}
    </div>
  </section>;
}

export function AdminPaymentSettings() {
  const state = useAdminRecords('/payments/config/');
  const [saved, setSaved] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const config = saved ?? state.data;
  return <section className="admin-overview">
    <h1>Payment Settings</h1>
    {state.error && <p role="alert">{state.error}</p>}
    {!config && !state.error && <p role="status">Loading payment settings…</p>}
    {config && <>
      <p>Checkout payment method: <strong>{config.checkout_mode === 'both' ? 'Cash on Delivery + QR payment' : config.checkout_method === 'cod' ? 'Cash on delivery' : 'Manual UPI'}</strong></p>
      <p>Payment instructions and the QR code apply when manual UPI is enabled.</p>
      <form className="admin-product-form" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const payload = new FormData(form);
        if (!payload.get('qr_code_image')?.size) payload.delete('qr_code_image');
        setSaving(true);
        setMessage(null);
        try {
          setSaved(await accountRequest('/payments/config/', { method: 'PATCH', payload }));
          setMessage({ text: 'Payment settings saved.' });
          form.elements.qr_code_image.value = '';
        } catch (error) { setMessage({ error: true, text: error.message }); }
        finally { setSaving(false); }
      }}>
        <fieldset disabled={saving}>
          <legend>Checkout payment options</legend>
          <label>Payment methods<select name="checkout_mode" defaultValue={config.checkout_mode || config.checkout_method}>
            <option value="both">Cash on Delivery + QR payment</option><option value="cod">Cash on Delivery only</option><option value="online">QR payment only</option>
          </select></label>
          <label>UPI ID<input name="upi_id" defaultValue={config.upi_id ?? ''} /></label>
          <label>Payment instructions<textarea name="payment_details" defaultValue={config.payment_details ?? ''} /></label>
          {config.qr_code_image && <img src={config.qr_code_image} alt="Current payment QR code" className="admin-cover-image" />}
          <label>Replace QR code<input name="qr_code_image" type="file" accept="image/*" /></label>
          <button className="button">Save Payment Settings</button>
        </fieldset>
      </form>
    </>}
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </section>;
}

async function allPages(path) {
  const rows = [];
  let next = path;
  while (next) {
    const result = await accountRequest(next);
    if (Array.isArray(result)) return result;
    rows.push(...result.results);
    const url = result.next ? new URL(result.next, window.location.origin) : null;
    next = url ? url.pathname.replace(/^\/api/, '') + url.search : null;
  }
  return rows;
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export function AdminDeliveryPartners() {
  const [state, setState] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all([allPages('/orders/delivery_persons/'), allPages('/orders/'), allPages('/payments/')])
      .then(([partners, orders, payments]) => {
        if (!live) return;
        const cod = payments.filter(payment => payment.chosen_method === 'cod' || payment.chosen_method === 'COD');
        const activeOrders = new Map();
        for (const order of orders) {
          const assignment = [...(order.delivery_assignments ?? [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
          if (!assignment?.assigned_to) continue;
          const rows = activeOrders.get(assignment.assigned_to) ?? [];
          rows.push(order);
          activeOrders.set(assignment.assigned_to, rows);
        }
        setState({ partners: partners.map(partner => {
          const assigned = activeOrders.get(partner.id) ?? [];
          const ids = new Set(assigned.map(order => order.id));
          const linked = cod.filter(payment => ids.has(payment.order));
          const collected = linked.filter(payment => payment.current_status === 'COLLECTED');
          return { ...partner, assigned: assigned.length, active: assigned.filter(order => !['DELIVERED', 'CANCELLED'].includes(order.current_status)).length,
            delivered: assigned.filter(order => order.current_status === 'DELIVERED').length, collected: collected.length,
            pending: linked.filter(payment => payment.current_status === 'COD').length,
            amount: collected.reduce((sum, payment) => sum + Number(payment.claimed_amount || payment.expected_amount || 0), 0) };
        }) });
      }).catch(error => { if (live) setState({ error: error.message }); });
    return () => { live = false; };
  }, []);
  return <section className="admin-overview">
    <div className="section-heading"><h1>Delivery Partners</h1><Link to="/admin/orders">Assign orders</Link></div>
    {state.error && <p role="alert">{state.error}</p>}
    {!state.partners && !state.error && <p role="status">Loading delivery activity…</p>}
    {state.partners?.length === 0 && <p>No delivery partners yet. Create a delivery account under Users.</p>}
    <div className="admin-management">
      {state.partners?.map(partner => <article className="card admin-card" key={partner.id}>
        <h2>{partner.profile?.full_name || partner.email}</h2>
        <p>{partner.phone || partner.email} · {partner.is_active ? 'Active account' : 'Inactive account'}</p>
        <p>{partner.assigned} assigned · {partner.active} in progress · {partner.delivered} delivered</p>
        <p>{partner.collected} COD collected · {partner.pending} pending · {money.format(partner.amount)} collected</p>
      </article>)}
    </div>
  </section>;
}
