import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { usePublicApi } from '../hooks/usePublicApi.js';

export default function StoreSearch() {
  const [value, setValue] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(value.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [value]);

  useEffect(() => { setOpen(false); }, [location.key]);
  const active = open && query.length >= 2 && value.trim() === query;
  const { data } = usePublicApi(active ? `catalog/products/?search=${encodeURIComponent(query)}` : '');
  const matches = active ? (data?.results ?? []).slice(0, 5) : [];

  return (
    <div className="store-search-wrap" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
      <form action="/shop" role="search" className="store-search">
        <input name="search" autoComplete="off" aria-label="Search plants and garden essentials" placeholder="Search plants, pots, seeds…"
          value={value} onFocus={() => setOpen(true)} onChange={event => { setValue(event.target.value); setOpen(true); }} />
        <button aria-label="Search"><Search size={20} /></button>
      </form>
      {matches.length > 0 && <ul className="search-matches" aria-label="Matching products">
        {matches.map(product => <li key={product.id}>
          <Link to={`/products/${product.slug}`}>
            {product.image_url && <img src={product.image_url} alt="" width="38" height="38" />}
            <span>{product.name}</span>
          </Link>
        </li>)}
      </ul>}
    </div>
  );
}
