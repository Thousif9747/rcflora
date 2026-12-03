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
  const [orders, setOrders] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([accountRequest(`/orders/?page=${page}`), accountRequest('/orders/delivery_persons/')])
      .then(([orders, drivers]) => {
        if (active) {
          setOrders(orders);
          setDrivers(drivers.filter(driver => driver.is_active));
        }
      })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page]);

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
      <h1>Order Fulfilment</h1>
      <Link to="/admin/payments">Payment Administration</Link>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!orders && !error && <p role="status">Loading orders…</p>}
      {orders?.results.length === 0 && <p>No orders yet.</p>}
      {orders?.results.map(order => {
        const assignable = ['PAYMENT_APPROVED', 'PROCESSING'].includes(order.current_status)
          || (order.current_status === 'PENDING' && order.payment?.current_status === 'COD');
        return (
          <article key={order.id} className="payment-review">
            <h3><Link to={`/orders/${order.id}`}>{order.order_number}</Link></h3>
            <p className="status-label">{order.current_status.replaceAll('_', ' ').toLowerCase()}</p>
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
