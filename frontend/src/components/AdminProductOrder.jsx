import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { accountRequest } from '../context/Session.jsx';

export default function AdminProductOrder() {
  const [scope, setScope] = useState('all');
  const [data, setData] = useState(null);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [reload, setReload] = useState(0);
  const [dragged, setDragged] = useState(null);
  const ready = data?.scope === scope;

  useEffect(() => {
    let active = true;
    setData(null);
    setMessage('');
    setDirty(false);
    setQuery('');
    accountRequest(`/catalog/products/arrangement/?scope=${encodeURIComponent(scope)}`)
      .then(result => {
        if (!active) return;
        setData(result);
        setRows(result.products);
      })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [scope, reload]);

  function move(id, destination) {
    setRows(current => {
      const next = [...current];
      const index = next.findIndex(row => row.id === id);
      if (index < 0 || destination < 0 || destination >= next.length) return current;
      const [item] = next.splice(index, 1);
      next.splice(destination, 0, item);
      return next;
    });
    setDirty(true);
    setMessage('');
  }

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const result = await accountRequest(`/catalog/products/arrangement/?scope=${encodeURIComponent(scope)}`, {
        method: 'POST', payload: { revision: data.revision, product_ids: rows.map(row => row.id) },
      });
      setData(result);
      setRows(result.products);
      setDirty(false);
      setMessage('Order saved. The storefront now uses this arrangement.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <details className="admin-product-order">
    <summary>Arrange products</summary>
    <p>Choose a storefront list, then drag products into position or use the move buttons. The first product appears first.</p>
    <div className="admin-order-toolbar">
      <label>Storefront list
        <select value={scope} disabled={busy || !data} onChange={event => {
          if (dirty && !window.confirm('Discard unsaved ordering changes?')) return;
          setScope(event.target.value);
        }}>
          {(data?.scopes || [{ value: 'all', label: 'All Products' }]).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label>Find a product<input type="search" value={query} onChange={event => setQuery(event.target.value)} disabled={!ready || busy} /></label>
      <button className="button" type="button" disabled={!ready || !dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save order'}</button>
      <button className="button button-outline" type="button" disabled={busy} onClick={() => {
        if (!dirty || window.confirm('Discard unsaved ordering changes and reload?')) setReload(value => value + 1);
      }}>Reload</button>
    </div>
    {message && <p role="status">{message}</p>}
    {!ready && !message && <p role="status">Loading arrangement…</p>}
    {ready && <><p>{rows.length} products{dirty ? ' · Unsaved changes' : ''}</p>
      <ol className="admin-order-list" aria-label="Product display order">
        {rows.map((row, index) => ({ row, index })).filter(({ row }) => row.name.toLowerCase().includes(query.toLowerCase())).map(({ row, index }) =>
          <li key={row.id} draggable={!busy} onDragStart={event => {
            setDragged(row.id);
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', row.id);
          }} onDragEnd={() => setDragged(null)} onDragOver={event => {
            if (dragged && !busy) event.preventDefault();
          }} onDrop={event => {
            event.preventDefault();
            if (dragged && !busy) move(dragged, index);
            setDragged(null);
          }}>
            <GripVertical size={18} aria-hidden="true" />
            <span className="admin-order-position">{index + 1}</span>
            {row.image_url && <img src={row.image_url} alt="" width={48} height={48} loading="lazy" />}
            <span className="admin-order-name">{row.name}{!row.is_active && <small>Draft</small>}</span>
            <button type="button" aria-label={`Move ${row.name} up`} disabled={busy || index === 0} onClick={() => move(row.id, index - 1)}><ArrowUp size={18} /></button>
            <button type="button" aria-label={`Move ${row.name} down`} disabled={busy || index === rows.length - 1} onClick={() => move(row.id, index + 1)}><ArrowDown size={18} /></button>
            <button type="button" disabled={busy || index === 0} onClick={() => move(row.id, 0)}>Move to first</button>
          </li>,
        )}
      </ol>
      {rows.length === 0 && <p>This list has no products yet. Use product settings to assign the category or mark products as featured.</p>}
    </>}
  </details>;
}
