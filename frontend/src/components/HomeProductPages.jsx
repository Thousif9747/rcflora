import { useRef, useState } from 'react';
import { usePublicApi } from '../hooks/usePublicApi.js';
import { CatalogProducts } from './ProductSuggestions.jsx';

const PAGE_SIZE = 6;
// Public catalog pages contain 20 products. A six-item page may cross that boundary.
const API_PAGE_SIZE = 20;
const rows = data => Array.isArray(data) ? data : data?.results ?? [];

export default function HomeProductPages({ query, label, empty = 'Products will appear here when available.' }) {
  const [page, setPage] = useState(1);
  const container = useRef(null);
  const offset = (page - 1) * PAGE_SIZE;
  const apiPage = Math.floor(offset / API_PAGE_SIZE) + 1;
  const start = offset % API_PAGE_SIZE;
  const first = usePublicApi(`catalog/products/?${query}&page=${apiPage}`);
  const total = first.data?.count ?? rows(first.data).length;
  const crossesBoundary = start + PAGE_SIZE > API_PAGE_SIZE && apiPage * API_PAGE_SIZE < total;
  const second = usePublicApi(crossesBoundary ? `catalog/products/?${query}&page=${apiPage + 1}` : '');
  const loading = !first.error && (!first.data || (crossesBoundary && !second.data && !second.error));
  const error = first.error || (crossesBoundary && second.error);
  const products = [...rows(first.data).slice(start), ...(crossesBoundary ? rows(second.data) : [])].slice(0, PAGE_SIZE);
  const pages = Math.ceil(total / PAGE_SIZE);
  function change(next) {
    container.current?.closest('section')?.scrollIntoView({block:'start', behavior:'instant'});
    setPage(next);
  }
  return <div ref={container} className="home-product-pages" aria-label={label} aria-busy={loading}>
    {error ? <p role="alert">The catalog is temporarily unavailable. Please try again.</p> : loading ? <p role="status">Loading products…</p> : products.length ? <CatalogProducts products={products} /> : <p>{empty}</p>}
    {pages > 1 && <nav className="home-product-pagination" aria-label={`${label} pages`}>
      <button type="button" className="button button-outline" disabled={page === 1 || loading} onClick={() => change(page - 1)}>← Previous</button>
      <span role="status">Page {page} of {pages}</span>
      <button type="button" className="button button-outline" disabled={page === pages || loading} onClick={() => change(page + 1)}>Next →</button>
    </nav>}
  </div>;
}
