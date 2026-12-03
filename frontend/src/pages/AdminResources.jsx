import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { accountRequest } from '../context/Session.jsx';

const adminResources = {
  announcements: {
    title: 'Announcements', item: 'announcement', endpoint: '/announcements/admin/',
    fields: [['text', 'Message', 'textarea', true], ['link_url', 'Destination URL', 'url'], ['display_order', 'Display order', 'number'], ['is_active', 'Show in announcement bar', 'checkbox']],
    defaults: { display_order: 0, is_active: true },
  },
  advertisements: {
    title: 'Advertisements', item: 'banner', endpoint: '/catalog/ad-banners/', query: '?all=true',
    fields: [['title', 'Banner title', 'text'], ['image', 'Banner image', 'file'], ['link_url', 'Destination URL', 'url'], ['object_position', 'Image position', 'text'], ['display_order', 'Display order', 'number'], ['is_active', 'Show on storefront', 'checkbox']],
    defaults: { display_order: 0, object_position: '50% 50%', is_active: true },
    removePhoto: true,
  },
  offers: {
    title: 'Offers', item: 'offer', endpoint: '/catalog/offers/', query: '?all=true',
    fields: [['name', 'Offer name', 'text', true], ['discount_type', 'Discount type', [['FLAT', 'Fixed amount'], ['PERCENT', 'Percentage']]], ['discount_value', 'Discount value', 'number', true],
      ['code', 'Coupon code', 'text'], ['badge_label', 'Badge label', 'text'], ['min_purchase_amount', 'Minimum purchase (₹)', 'number'],
      ['start_date', 'Starts at', 'datetime-local'], ['end_date', 'Ends at', 'datetime-local'],
      ['product_ids', 'Eligible products', 'products'], ['image', 'Offer image', 'file'], ['object_position', 'Image position', 'text'],
      ['is_active', 'Active', 'checkbox'], ['is_homepage_banner', 'Show on homepage', 'checkbox']],
    defaults: { discount_type: 'FLAT', is_active: true, object_position: '50% 50%', is_homepage_banner: false },
  },
};

const rowsOf = data => data?.results ?? data;
const optional = new Set(['start_date', 'end_date', 'min_purchase_amount']);

function localDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function ResourceField({ field, record, products, change }) {
  const [key, label, kind, required] = field;
  const value = record[key] ?? '';
  if (kind === 'checkbox') return <label className="admin-check"><input type="checkbox" checked={Boolean(value)} onChange={event => change(key, event.target.checked)} />{label}</label>;
  if (kind === 'file') return <label>{label}<input type="file" accept="image/*" required={required} onChange={event => change(key, event.target.files[0] ?? '')} /></label>;
  if (kind === 'textarea') return <label>{label}<textarea required={required} value={value} onChange={event => change(key, event.target.value)} /></label>;
  if (kind === 'products') return <label>{label}<select multiple value={Array.isArray(value) ? value : []}
    onChange={event => change(key, [...event.target.selectedOptions].map(option => option.value))}>
    {products.map(product => <option value={product.id} key={product.id}>{product.name}</option>)}
  </select><small>Select the products this offer applies to.</small></label>;
  if (Array.isArray(kind)) return <label>{label}<select value={value} onChange={event => change(key, event.target.value)}>
    {kind.map(([option, title]) => <option key={option} value={option}>{title}</option>)}
  </select></label>;
  return <label>{label}<input type={kind} required={required} value={kind === 'datetime-local' && value.length > 16 ? localDate(value) : value}
    min={kind === 'number' ? 0 : undefined} step={kind === 'number' ? (key === 'display_order' ? 1 : '.01') : undefined}
    onChange={event => change(key, event.target.value)} /></label>;
}

export function AdminResource({ kind }) {
  const { id } = useParams();
  const config = adminResources[kind];
  const [records, setRecords] = useState(null);
  const [products, setProducts] = useState([]);
  const [record, setRecord] = useState(config.defaults);
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([
      accountRequest(config.endpoint + (config.query ?? '')),
      kind === 'offers' ? accountRequest('/catalog/products/?all=true&is_active=true') : [],
      id ? accountRequest(config.endpoint + id + '/') : null,
    ]).then(([data, catalog, selected]) => {
      if (live) {
        setRecords(rowsOf(data));
        setProducts(rowsOf(catalog));
        if (selected) setRecord(selected);
      }
    }).catch(problem => { if (live) setError(problem.message); });
    return () => { live = false; };
  }, [config, kind, id]);

  function edit(row) {
    setRecord(row);
    setFileKey(key => key + 1);
    setNotice('');
    setError('');
  }
  async function run(task) {
    setSaving(true);
    setError('');
    setNotice('');
    try { await task(); }
    catch (problem) { setError(problem.message); }
    finally { setSaving(false); }
  }
  function save(event) {
    event.preventDefault();
    run(async () => {
      const fields = {};
      for (const [name, , type] of config.fields) {
        const value = record[name] ?? '';
        if (type === 'file' && !value) continue;
        if (type === 'datetime-local') fields[name] = value ? new Date(value).toISOString() : null;
        else if (type === 'products') fields[name] = Array.isArray(value) ? value : [];
        else fields[name] = value === '' && optional.has(name) ? null : value;
      }
      const multipart = fields.image instanceof File;
      let payload = fields;
      if (multipart) {
        payload = new FormData();
        for (const [key, value] of Object.entries(fields)) {
          payload.append(key, Array.isArray(value) ? JSON.stringify(value) : value ?? '');
        }
      }
      const saved = await accountRequest(config.endpoint + (record.id ? record.id + '/' : ''), {
        method: record.id ? 'PATCH' : 'POST', payload,
      });
      setRecords(rows => [...rows.filter(row => row.id !== saved.id), saved]);
      edit(saved);
      setNotice('Saved.');
    });
  }
  function remove(row) {
    if (!window.confirm('Permanently delete this ' + config.item + '?')) return;
    run(async () => {
      await accountRequest(config.endpoint + row.id + '/', { method: 'DELETE' });
      setRecords(rows => rows.filter(item => item.id !== row.id));
      if (row.id === record.id) edit(config.defaults);
      setNotice('Deleted.');
    });
  }
  return <section className="admin-overview">
    <h1>{config.title}</h1>
    {records && <form className="admin-product-form" onSubmit={save}>
      <fieldset disabled={saving} key={fileKey}>
        <legend>{record.id ? 'Edit ' : 'New '}{config.item}</legend>
        <div className="admin-field-grid">{config.fields.map(field => <ResourceField key={field[0]} {...{field, record, products}}
          change={(name, value) => setRecord(current => ({...current, [name]: value}))} />)}</div>
        {record.image_url && <img className="admin-cover-image" alt="Current image" src={record.image_url} />}
        <div className="control-row">
          <button className="button">Save</button>
          {record.id && <button type="button" className="button button-outline" onClick={() => edit(config.defaults)}>New {config.item}</button>}
          {config.removePhoto && record.image_url && <button type="button" className="button button-outline" onClick={() => {
            if (!window.confirm('Remove the image from this banner?')) return;
            run(async () => {
              await accountRequest(config.endpoint + record.id + '/remove-image/', { method: 'POST' });
              const updated = {...record, image_url: ''};
              setRecords(rows => rows.map(row => row.id === updated.id ? updated : row));
              edit(updated);
              setNotice('Image removed.');
            });
          }}>Remove image</button>}
        </div>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!records && !error && <p role="status">Loading {config.title.toLowerCase()}…</p>}
    <div className="admin-product-list">
      {records?.map(row => <article key={row.id} className="card admin-card">
        <strong>{row.name || row.title || row.text || 'Untitled banner'}</strong>
        <p>{row.is_active ? 'Active' : 'Hidden'}{row.display_order != null ? ' · Order ' + row.display_order : ''}</p>
        <div className="control-row"><button type="button" className="button button-outline" disabled={saving} onClick={() => edit(row)}>Edit</button>
          <button type="button" className="button button-outline" disabled={saving} onClick={() => remove(row)}>Delete</button></div>
      </article>)}
    </div>
  </section>;
}
