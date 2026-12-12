import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Button } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

export default function FulfilmentAdmin() {
  const { user } = useSession();
  return user.role === 'ADM' ? <FulfilmentWorkspace /> : <Navigate to="/account" replace />;
}

function FulfilmentWorkspace() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [orders, setOrders] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([accountRequest(`/orders/?page=${page}&status=${status}`), accountRequest('/orders/delivery_persons/')])
      .then(([orders, drivers]) => {
        if (active) {
          setOrders(orders);
          setDrivers(drivers.filter(driver => driver.is_active));
        }
      })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page, status]);

  async function updateStatus(event, order) {
    event.preventDefault();
    setBusy(order.id); setError(''); setNotice('');
    try {
      const updated = await accountRequest(`/orders/${order.id}/update_status/`, {method: 'PATCH', payload: Object.fromEntries(new FormData(event.currentTarget))});
      setOrders(current => ({...current, results: current.results.map(item => item.id === order.id ? updated : item)}));
      setNotice(`${order.order_number} updated.`);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(null); }
  }

  async function assign(event, order) {
    event.preventDefault();
    setBusy(order.id);
    setError('');
    setNotice('');
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      const updated = await accountRequest(`/orders/${order.id}/assign_delivery/`, { method: 'POST', payload: data });
      setOrders(current => ({ ...current, results: current.results.map(item => item.id === order.id ? updated : item) }));
      setNotice(`Delivery assigned for ${order.order_number}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Review &amp; Process Orders</h1>
      <label className="field">Filter orders<select value={status} onChange={event => {setStatus(event.target.value); setPage(1);}}>
        <option value="">All orders</option>{['PENDING','PAYMENT_UPLOADED','PAYMENT_APPROVED','PAYMENT_REJECTED','PROCESSING','SHIPPED','DELIVERED','CANCELLED'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <Link to="/admin/payments">Payment Administration</Link>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!orders && !error && <p role="status">Loading orders…</p>}
      {orders?.results.length === 0 && <p>No orders yet.</p>}
      {orders?.results.map(order => {
        const assignable = ['PAYMENT_APPROVED', 'PROCESSING'].includes(order.current_status)
          || (order.current_status === 'PENDING' && order.payment?.current_status === 'COD');
        const cod = ['COD', 'COLLECTED'].includes(order.payment?.current_status);
        const transitions = { PENDING: cod ? ['PROCESSING', 'CANCELLED'] : ['CANCELLED'], PAYMENT_UPLOADED: ['CANCELLED'], PAYMENT_REJECTED: ['CANCELLED'], PAYMENT_APPROVED: ['PROCESSING'], PROCESSING: cod ? ['SHIPPED','CANCELLED'] : ['SHIPPED'], SHIPPED: ['DELIVERED'] };
        const next = transitions[order.current_status] || [];
        return (
          <article key={order.id} className="payment-review">
            <h3><Link to={`/orders/${order.id}`}>{order.order_number}</Link></h3>
            <p className="status-label">{order.current_status.replaceAll('_', ' ').toLowerCase()}</p>
            <p><strong>{order.shipping_full_name || order.user_name}</strong> · {order.shipping_phone || order.user_phone}</p>
            <p>{[order.shipping_address_line1,order.shipping_city,order.shipping_state,order.shipping_postal_code].filter(Boolean).join(', ')}</p>
            <ul>{order.items.map(item => <li key={item.id}>{item.quantity} × {item.product_name}{item.variant_name && ` · ${item.variant_name}`}</li>)}</ul>
            <p><strong>₹{order.total_amount}</strong> · {cod ? 'Cash on Delivery' : 'QR payment'} · {order.payment?.current_status.replaceAll('_',' ')}</p>
            {order.current_status === 'PAYMENT_UPLOADED' && <Link className="button" to="/admin/payments">Review payment proof</Link>}
            {next.length > 0 && <form className="store-form" onSubmit={event => updateStatus(event, order)}>
              <label className="field">Next step<select name="status" required>{next.map(value => <option key={value} value={value}>{value === 'PROCESSING' ? 'Accept order & start processing' : value.replaceAll('_',' ')}</option>)}</select></label>
              <label className="field">Order note<input name="remarks" maxLength={500} /></label>
              <Button type="submit" disabled={Boolean(busy)}>Update order</Button>
            </form>}
            <details><summary>Order history</summary>{order.status_history.map(entry => <p key={entry.id}>{entry.to_status.replaceAll('_',' ')} · {new Date(entry.created_at).toLocaleString()} {entry.remarks}</p>)}</details>
            {order.delivery_person_name && <p>Assigned to {order.delivery_person_name}</p>}
            {assignable && (drivers.length === 0 ? <p>Add an active delivery partner in Django administration to assign this order.</p> : (
              <form className="store-form" onSubmit={event => assign(event, order)}>
                <label className="field">Delivery partner
                  <select name="delivery_person_id" required defaultValue="">
                    <option value="" disabled>Choose a partner</option>
                    {drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.profile?.full_name || driver.email}</option>)}
                  </select>
                </label>
                <Button type="submit" disabled={Boolean(busy)}>Assign delivery</Button>
              </form>
            ))}
          </article>
        );
      })}
      <div className="control-row">
        {orders?.previous && <Button className="button-outline" onClick={() => setPage(page - 1)}>Previous page</Button>}
        {orders?.next && <Button className="button-outline" onClick={() => setPage(page + 1)}>Next page</Button>}
      </div>
    </section>
  );
}
