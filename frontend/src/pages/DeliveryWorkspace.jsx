import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Button } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

export default function DeliveryWorkspace() {
  const { user } = useSession();
  return user.role === 'DLV' ? <AssignedOrders /> : <Navigate to="/account" replace />;
}

const nextStatus = { PROCESSING: 'SHIPPED', SHIPPED: 'DELIVERED' };
const actionLabel = { PROCESSING: 'Mark as shipped', SHIPPED: 'Mark as delivered' };

function AssignedOrders() {
  const [orders, setOrders] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    accountRequest('/orders/my_deliveries/')
      .then(data => { if (active) setOrders(data.orders); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, []);

  async function advance(order) {
    setBusy(order.id);
    setError('');
    try {
      const updated = await accountRequest(`/orders/${order.id}/update_status/`, {
        method: 'PATCH', payload: { status: nextStatus[order.current_status] },
      });
      setOrders(current => current.map(item => item.id === updated.id ? updated : item));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="store-section account-page">
      <h1>Assigned Deliveries</h1>
      {error && <p role="alert">{error}</p>}
      {!orders && !error && <p role="status">Loading deliveries…</p>}
      {orders?.length === 0 && <p>No orders have been assigned to you.</p>}
      {orders?.map(order => (
        <article className="payment-review" key={order.id}>
          <h3><Link to={`/orders/${order.id}`}>{order.order_number}</Link></h3>
          <p className="status-label">{order.current_status.replaceAll('_', ' ').toLowerCase()}</p>
          <p>{order.shipping_full_name} · {order.shipping_address_line1}, {order.shipping_city} {order.shipping_postal_code}</p>
          {actionLabel[order.current_status] && (
            <Button disabled={Boolean(busy)} onClick={() => advance(order)}>{actionLabel[order.current_status]}</Button>
          )}
        </article>
      ))}
    </section>
  );
}
