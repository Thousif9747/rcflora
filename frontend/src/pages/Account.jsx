import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Button, Field } from '../components/DesignKit.jsx';
import { accountRequest, useSession } from '../context/Session.jsx';

export function RequireAccount({ children }) {
  const { user, loading } = useSession();
  const location = useLocation();
  if (loading) return <p className="store-section" role="status">Checking your session…</p>;
  return user ? children : <Navigate to="/login" state={{ returnTo: location.pathname }} replace />;
}

export function SignIn() {
  const { signIn, openLocalAdmin } = useSession();
  const navigate = useNavigate();
  const { state } = useLocation();
  const adminSignIn = /^\/admin(?:\/|$)/.test(state?.returnTo || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const credentials = Object.fromEntries(new FormData(event.currentTarget));
      if (adminSignIn && !credentials.email.includes('@')) {
        credentials.username = credentials.email.trim();
        delete credentials.email;
      }
      const user = await signIn(credentials);
      navigate(user.role === 'DLV' ? '/delivery' : state?.returnTo || (user.role === 'ADM' ? '/admin' : '/account'), { replace: true });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="store-section account-page">
      <h1>{adminSignIn ? 'Admin sign in' : 'Sign in'}</h1>
      {import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && (
        <Button disabled={busy} onClick={async () => {
          setBusy(true);
          setError('');
          try { await openLocalAdmin(); navigate('/admin/products', { replace: true }); }
          catch (problem) { setError(problem.message); }
          finally { setBusy(false); }
        }}>Open local admin</Button>
      )}
      <form className="store-form" onSubmit={submit}>
        <Field label={adminSignIn ? 'Username or email' : 'Email'} id="login-email" name="email" type={adminSignIn ? 'text' : 'email'} autoComplete="username" required />
        <Field label="Password" id="login-password" name="password" type="password" autoComplete="current-password" required />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </section>
  );
}

export function Account() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  return (
    <section className="store-section account-page">
      <h1>My Account</h1>
      <p>{user.profile?.full_name || user.email}</p>
      <div className="control-row">
        {user.role === 'DLV' ? <Link to="/delivery" className="button">Assigned Deliveries</Link> : <Link to="/orders" className="button">My Orders</Link>}
        {user.role !== 'DLV' && <Link className="button button-outline" to={user.role === 'ADM' ? '/admin/claims' : '/claims'}>{user.role === 'ADM' ? 'Review Return Claims' : 'My Return Claims'}</Link>}
        {user.role === 'ADM' && <Link to="/admin" className="button button-outline">Open Admin Panel</Link>}
        <Button className="button-outline" onClick={() => { signOut(); navigate('/'); }}>Sign out</Button>
      </div>
    </section>
  );
}

export function Orders() {
  const { user } = useSession();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const request = user ? accountRequest('/orders/') : Promise.all(
      Object.keys(sessionStorage).filter(key => key.startsWith('rc-flora:order:'))
        .map(key => accountRequest('/orders/guest/' + sessionStorage.getItem(key) + '/')),
    );
    request
      .then(data => { if (active) setOrders(data.results ?? data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [user?.id]);

  return (
    <section className="store-section account-page">
      <h1>My Orders</h1>
      {error ? <p role="alert">{error}</p> : !orders ? <p role="status">Loading orders…</p> : orders.length === 0 ? <p>You have no orders yet.</p> : (
        <ul className="order-list">
          {orders.map(order => (
            <li key={order.id}><Link to={`/orders/${order.id}`}><strong>{order.order_number}</strong><span>{order.current_status.replaceAll('_', ' ')}</span></Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}
