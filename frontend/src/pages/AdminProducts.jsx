import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Eye, Plus, Search, Sprout } from 'lucide-react';
import { accountRequest } from '../context/Session.jsx';
import AdminVariantPhoto from '../components/AdminVariantPhoto.jsx';
import AdminProductOrder from '../components/AdminProductOrder.jsx';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const optionDefaults = { name: '', sku: '', price: '', mrp: '', stock: 0, plant_size: '', planter_style: '',
  colour_name: '', colour_hex: '', height_cm: '', pot_diameter_cm: '', sort_order: 0, is_active: true };
const optionFields = Object.keys(optionDefaults);
const slugify = value => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const productPath = slug => '/catalog/products/' + encodeURIComponent(slug) + '/';

export function AdminProducts() {
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState({});
  const [revision, setRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
  const query = new URLSearchParams(params);
  query.set('admin_catalog', 'true');
  const url = '/catalog/products/?' + query;
  const page = Number(params.get('page')) || 1;
  useEffect(() => {
    let live = true;
    accountRequest(url).then(data => { if (live) setResult({ url, data }); })
      .catch(error => { if (live) setResult({ url, error: error.message }); });
    return () => { live = false; };
  }, [url, revision]);
  const current = result.url === url ? result : {};
  function search(event) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('search').trim();
    setParams(value ? { search: value } : {});
  }
  return <section className="admin-overview">
    <div className="section-heading"><div><h1>Products</h1><p>Manage the RC Flora catalog, photos, and product options.</p></div>
      <Link className="button" to="/admin/products/new"><Plus size={18} /> Add Product</Link>
    </div>
    {import.meta.env.DEV && <button type="button" className="button button-outline" disabled={importing} onClick={async () => {
      if (!window.confirm('Add missing RC Flora sample products to this development catalog?')) return;
      setImporting(true);
      setImportStatus(null);
      try {
        const result = await accountRequest('/catalog/products/import-demo/', { method: 'POST' });
        setImportStatus({ text: result.detail });
        setRevision(value => value + 1);
      } catch (error) { setImportStatus({ text: error.message, failed: true }); }
      finally { setImporting(false); }
    }}>{importing ? 'Importing…' : 'Import Demo Products'}</button>}
    {importStatus && <p role={importStatus.failed ? 'alert' : 'status'}>{importStatus.text}</p>}
    <AdminProductOrder />
    <form className="admin-product-search" onSubmit={search}>
      <label><span>Search products</span><input name="search" type="search" defaultValue={params.get('search') || ''} /></label>
      <button className="button button-outline"><Search size={17} /> Search</button>
    </form>
    {current.error && <p role="alert">{current.error}</p>}
    {!current.error && !current.data && <p role="status">Loading products…</p>}
    {current.data && <>
      <p>{current.data.count} products</p>
      <div className="admin-product-list">
        {current.data.results.map(product => <article className="card admin-product-row" key={product.id}>
          {product.image_url ? <img src={product.image_url} width={64} height={64} alt="" loading="lazy" /> : <Sprout size={32} aria-hidden="true" />}
          <div><Link to={'/admin/products/' + product.slug}><strong>{product.name}</strong></Link><small>{product.category_name} · {product.is_active ? 'Published' : 'Draft'}</small></div>
          <span>{money.format(product.cheapest_variant?.price ?? product.base_price)}</span>
          <Link to={'/admin/products/' + product.slug}>Edit</Link>
        </article>)}
      </div>
      <div className="control-row">
        {[['Previous', page - 1, current.data.previous], ['Next', page + 1, current.data.next]].map(([label, next, available]) => (
          <button key={label} className="button button-outline" disabled={!available} onClick={() => {
            const nextParams = new URLSearchParams(params);
            nextParams.set('page', next);
            setParams(nextParams);
          }}>{label}</button>
        ))}
      </div>
    </>}
  </section>;
}

const fields = [
  ['name', 'Product name', 'text', true], ['slug', 'Storefront URL slug', 'text', true],
  ['base_price', 'Base price (₹)', 'number', true], ['mrp', 'MRP (₹)', 'number'],
  ['stock', 'Base stock', 'number', true], ['unit_label', 'Unit or pack label', 'text'],
];
const variantFields = [
  ['name', 'Option name', 'text', true], ['sku', 'SKU', 'text'],
  ['price', 'Price (₹)', 'number', true], ['mrp', 'MRP (₹)', 'number'],
  ['stock', 'Stock', 'number', true], ['plant_size', 'Plant size', 'text'],
  ['planter_style', 'Planter style', 'text'], ['colour_name', 'Colour name', 'text'], ['colour_hex', 'Colour hex', 'text'],
  ['height_cm', 'Plant height (cm)', 'number'], ['pot_diameter_cm', 'Pot diameter (cm)', 'number'],
  ['sort_order', 'Display order', 'number'],
];
const flags = [['is_active', 'Published on storefront'], ['is_available', 'Available to purchase'], ['is_featured', 'Show in featured products']];
const preferences = [
  ['plant_placement', 'Placement', ['indoor', 'balcony', 'outdoor']],
  ['plant_light', 'Light', ['low', 'indirect', 'direct']],
  ['plant_watering', 'Watering', ['occasional', 'moderate', 'frequent']],
];

function NumberOrText({ field, label, type, required, value, onChange }) {
  return <label>{label}<input name={field} type={type} required={required} value={value ?? ''} onChange={event => onChange(event.target.value)}
    min={type === 'number' ? 0 : undefined} step={type === 'number' ? (['price', 'base_price', 'mrp'].includes(field) ? '.01' : '1') : undefined}
    pattern={field === 'slug' ? '[a-z0-9-]+' : field === 'colour_hex' ? '#[0-9a-fA-F]{6}' : undefined} /></label>;
}

function ProductForm({ product, categories, creating, onSaved }) {
  const [values, setValues] = useState({ base_price: '', stock: 0, is_active: false, is_available: true, is_featured: false, ...product });
  const navigate = useNavigate();
  const [variants, setVariants] = useState(product?.variants ?? []);
  const [images, setImages] = useState(product?.images ?? []);
  const [uploads, setUploads] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const change = (field, value) => setValues(current => ({
    ...current, [field]: value,
    ...(creating && field === 'name' && (!current.slug || current.slug === slugify(current.name || '')) ? { slug: slugify(value) } : {}),
  }));
  function changeVariant(index, field, value) {
    setVariants(current => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }
  async function remove(path, question, onRemoved) {
    if (!window.confirm(question)) return;
    setSaving(true);
    setError('');
    try {
      await accountRequest(path, { method: 'DELETE' });
      await onRemoved();
    } catch (problem) { setError(problem.message); }
    finally { setSaving(false); }
  }
  async function save(event) {
    event.preventDefault();
    const publish = event.nativeEvent.submitter?.value !== 'draft';
    setSaving(true);
    setError('');
    setNotice('');
    const body = new FormData();
    for (const field of [...fields.map(row => row[0]), ...flags.map(row => row[0]), ...preferences.map(row => row[0]), 'category', 'description']) {
      body.append(field, field === 'is_active' ? publish : values[field] ?? '');
    }
    body.append('additional_category_changes', JSON.stringify((values.additional_categories ?? []).filter(id => id !== values.category)));
    uploads.forEach(file => body.append('images', file));
    body.append('existing_image_state', JSON.stringify(images));
    body.append('variant_changes', JSON.stringify(variants.map((variant, index) => {
      if (variant.upload) body.append('variant_image_' + index, variant.upload);
      return { ...(variant.id ? { id: variant.id } : {}), ...Object.fromEntries(optionFields.map(field => [
        field, ['mrp', 'height_cm', 'pot_diameter_cm'].includes(field) ? (variant[field] || null) : variant[field] ?? optionDefaults[field],
      ])) };
    })));
    try {
      const saved = await accountRequest(creating ? '/catalog/products/' : productPath(product.slug), { method: creating ? 'POST' : 'PATCH', payload: body });
      setValues(saved);
      setImages(saved.images);
      setVariants(saved.variants);
      setUploads([]);
      setNotice(publish ? 'Product published.' : 'Draft saved.');
      onSaved(saved);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }
  return <form className="admin-product-form admin-editor" onSubmit={save}>
    <div className="admin-editor-header">
      <div><h1>{creating ? 'Add Product' : 'Edit Product'}</h1>{product && <p>{product.name}</p>}</div>
      <div className="control-row">
        <button type="submit" value="draft" className="button button-outline" disabled={saving}>Save Draft</button>
        <button type="submit" value="publish" className="button" disabled={saving}>{saving ? 'Saving…' : values.is_active ? 'Save & Publish' : 'Publish'}</button>
      </div>
    </div>
    {(error || notice) && <p className="admin-editor-message" role={error ? 'alert' : 'status'}>{error || notice}</p>}
    <div className="admin-editor-details">
    <fieldset disabled={saving}>
      <legend>Product details</legend>
      <div className="admin-field-grid">
        {fields.map(([field, label, type, required]) => <NumberOrText key={field} {...{field, label, type, required}}
          value={values[field]} onChange={value => change(field, value)} />)}
        <label>Category<select required value={values.category || ''} onChange={event => change('category', event.target.value)}>
          <option value="">Choose category</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}{!category.is_active ? ' (hidden)' : ''}</option>)}
        </select></label>
        <label>Additional categories<select multiple value={values.additional_categories ?? []}
          onChange={event => change('additional_categories', Array.from(event.target.selectedOptions, option => option.value))}>
          {categories.filter(category => category.id !== values.category).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select></label>
        {preferences.map(([field, label, choices]) => <label key={field}>{label}<select value={values[field] || ''} onChange={event => change(field, event.target.value)}>
          <option value="">Unspecified</option>{choices.map(choice => <option key={choice}>{choice}</option>)}
        </select></label>)}
      </div>
      <label>Description<textarea rows={4} value={values.description || ''} onChange={event => change('description', event.target.value)} /></label>
    </fieldset>
    <fieldset disabled={saving}>
      <legend>Plant variants &amp; options</legend>
      <AdminVariantPhoto variants={variants} onUploaded={saved => {
        setVariants(rows => rows.map(row =>
          row.id === saved.id ? { ...row, image: saved.image, upload: undefined } : row,
        ));
      }} />
      {variants.map((variant, index) => <details className="admin-option" key={variant.id || index} open={!variant.id}>
        <summary>
          {variant.image && <img src={variant.image} width={36} height={36} alt="" />}
          <span>{variant.name || 'New option'}</span>
          <small>{variant.price !== '' ? money.format(variant.price) : ''} · {variant.stock} in stock</small>
        </summary>
        <div className="admin-field-grid">
          {variantFields.map(([field, label, type, required]) => <NumberOrText key={field} {...{field, label, type, required}} value={variant[field]}
            onChange={value => changeVariant(index, field, value)} />)}
          <label>Option photo<input type="file" accept="image/*" onChange={event => changeVariant(index, 'upload', event.target.files[0])} /></label>
        </div>
        <label className="admin-check"><input type="checkbox" checked={variant.is_active} onChange={event => changeVariant(index, 'is_active', event.target.checked)} /> Show this option</label>
        {!variant.id && <button type="button" className="button button-outline" onClick={() => setVariants(rows => rows.filter((_, i) => i !== index))}>Remove unsaved option</button>}
        {variant.id && <button type="button" className="button button-outline" onClick={() => remove('/catalog/product-variants/' + variant.id + '/', 'Permanently delete this option?', () =>
          setVariants(rows => rows.filter(row => row.id !== variant.id))
        )}>Delete option</button>}
      </details>)}
      <button type="button" className="button button-outline" onClick={() => setVariants(rows => [...rows, {...optionDefaults, price: values.base_price}])}><Plus size={16} /> Add Option</button>
    </fieldset>
    </div>
    <div className="admin-editor-media">
    <fieldset disabled={saving}>
      <legend>Product gallery</legend>
      {values.image_url ? <img className="admin-editor-cover" src={values.image_url} alt="Current product cover" /> :
        <div className="admin-editor-cover admin-editor-empty"><Sprout size={28} aria-hidden="true" /><span>Add a product photo</span></div>}
      <div className="admin-photo-grid">{images.map((image, index) => <details key={image.id}>
        <summary>Photo {index + 1}</summary>
        <img src={image.image_url} alt={'Product photo ' + (index + 1)} />
        <label>Display order<input type="number" min="0" value={image.sort_order} onChange={event => setImages(rows => rows.map(row => row.id === image.id ? { ...row, sort_order: Number(event.target.value) } : row))} /></label>
        {['object_position', 'card_object_position'].map(field => <label key={field}>{field === 'object_position' ? 'Gallery image position' : 'Card image position'}
          <input maxLength={20} value={image[field] || '50% 50%'} onChange={event => setImages(rows => rows.map(row => row.id === image.id ? { ...row, [field]: event.target.value } : row))} />
        </label>)}
        <label className="admin-check"><input type="checkbox" checked={image.is_homepage_banner} onChange={event => setImages(rows => rows.map(row => row.id === image.id ? { ...row, is_homepage_banner: event.target.checked } : row))} /> Homepage banner</label>
        <button type="button" className="button button-outline" onClick={() => remove('/catalog/product-images/' + image.id + '/', 'Remove this product photo?', async () => {
          setImages(rows => rows.filter(row => row.id !== image.id));
          const saved = await accountRequest(productPath(product.slug));
          setValues(current => ({ ...current, image_url: saved.image_url }));
        })}>Remove photo</button>
      </details>)}</div>
      <label>Upload product photos<input key={values.updated_at || 'new'} type="file" accept="image/*" multiple onChange={event => setUploads(Array.from(event.target.files))} /></label>
      {uploads.length > 0 && <p>{uploads.length} new photos selected. The first becomes the cover.</p>}
    </fieldset>
    <fieldset disabled={saving}>
      <legend>Publishing</legend>
      <p className="admin-editor-status">{values.is_active ? 'Published' : 'Draft'}</p>
      {flags.filter(([field]) => field !== 'is_active').map(([field, label]) => <label className="admin-check" key={field}><input type="checkbox" checked={Boolean(values[field])} onChange={event => change(field, event.target.checked)} /> {label}</label>)}
    </fieldset>
    <div className="control-row">
      {values.is_active && product && <Link to={'/products/' + product.slug}><Eye size={16} /> View product</Link>}
      {product && <button type="button" className="button button-outline" disabled={saving} onClick={() => remove(productPath(product.slug), 'Permanently delete this product?', () =>
        navigate('/admin/products', { replace: true })
      )}>Delete Product</button>}
    </div>
    </div>
  </form>;
}

export function AdminProductEditor() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [result, setResult] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all([accountRequest('/catalog/categories/?all=true'), slug ? accountRequest(productPath(slug)) : null])
      .then(([categories, product]) => { if (live) setResult({ slug, categories, product }); })
      .catch(error => { if (live) setResult({ slug, error: error.message }); });
    return () => { live = false; };
  }, [slug]);
  const current = result.slug === slug ? result : {};
  return <section className="admin-overview">
    <Link to="/admin/products" className="admin-back"><ArrowLeft size={16} /> All products</Link>
    {!current.categories && <h1>{slug ? 'Edit Product' : 'Add Product'}</h1>}
    {current.error && <p role="alert">{current.error}</p>}
    {!current.error && !current.categories && <p role="status">Loading editor…</p>}
    {current.categories && <ProductForm key={slug || 'new'} product={current.product} categories={current.categories} creating={!slug}
      onSaved={saved => saved.slug !== slug && navigate('/admin/products/' + saved.slug, { replace: true })} />}
  </section>;
}
