import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { Link } from 'react-router';
import { BotanicalImage, Button } from '../components/DesignKit.jsx';
import { accountRequest } from '../context/Session.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function Wishlist() {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let active = true;
    accountRequest(`/commerce/wishlist-items/?page=${page}`)
      .then(data => { if (active) setItems(data); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [page]);

  async function remove(id) {
    setBusy(id);
    setError('');
    try {
      await accountRequest(`/commerce/wishlist-items/${id}/`, { method: 'DELETE' });
      setItems(current => ({ ...current, results: current.results.filter(item => item.id !== id) }));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="store-section cart-page">
      <h1>My Wishlist</h1><p className="wishlist-intro">Plants saved for your home.</p>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p role="status">Loading saved plants…</p>}
      {items?.results.length === 0 && <p>No plants saved on this page. <Link to="/shop">Browse the catalog</Link></p>}
      <ul className="cart-items">
        {items?.results.map(item => (
          <li key={item.id} className="cart-item">
            <BotanicalImage width={120} height={140} alt={item.product_name} src={item.product_image} />
            <div>
              <Link to={`/products/${item.product_slug}`}><h3>{item.product_name}</h3></Link>
              <p>{money.format(item.product_price)}</p>
              <div className="control-row">
                <Link className="button" to={`/products/${item.product_slug}`}>View product</Link>
                <Button className="button-outline" disabled={Boolean(busy)} onClick={() => remove(item.id)}>
                  <Heart size={18} aria-hidden="true" /> Remove
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="control-row">
        {items?.previous && <Button className="button-outline" onClick={() => setPage(page - 1)}>Previous page</Button>}
        {items?.next && <Button className="button-outline" onClick={() => setPage(page + 1)}>Next page</Button>}
      </div>
    </section>
  );
}
