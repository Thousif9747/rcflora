import { useEffect, useState } from 'react';
import { accountRequest } from '../context/Session.jsx';

const blank = { id: '', name: '', slug: '', description: '', display_order: 0, is_active: true, image_url: '' };

export default function AdminCategories() {
  const [categories, setCategories] = useState(null);
  const [record, setRecord] = useState(blank);
  const [file, setFile] = useState();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    accountRequest('/catalog/categories/?all=true')
      .then(rows => { if (live) setCategories(rows); })
      .catch(problem => { if (live) setError(problem.message); });
    return () => { live = false; };
  }, []);
  function edit(category) {
    setRecord(category);
    setFile(undefined);
    setNotice('');
    setError('');
  }
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const form = new FormData();
    for (const field of ['name', 'slug', 'description', 'display_order', 'is_active']) form.append(field, record[field]);
    if (file) form.append('image', file);
    try {
      const current = categories.find(category => category.id === record.id);
      const saved = await accountRequest('/catalog/categories/' + (current ? encodeURIComponent(current.slug) + '/' : ''), {
        payload: form, method: current ? 'PATCH' : 'POST',
      });
      setCategories(rows => [...rows.filter(category => category.id !== saved.id), saved]
        .sort((left, right) => left.display_order - right.display_order || left.name.localeCompare(right.name)));
      edit(saved);
      setNotice('Category saved.');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setSaving(false);
    }
  }
  async function remove(imageOnly) {
    if (!window.confirm(imageOnly ? 'Remove this category image?' : 'Permanently delete this category?')) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const path = '/catalog/categories/' + encodeURIComponent(record.slug) + '/';
      await accountRequest(imageOnly ? path + 'remove-image/' : path, { method: imageOnly ? 'POST' : 'DELETE' });
      const updated = { ...record, image_url: '' };
      setCategories(rows => imageOnly ? rows.map(row => row.id === record.id ? updated : row) : rows.filter(row => row.id !== record.id));
      edit(imageOnly ? updated : blank);
      setNotice(imageOnly ? 'Image removed.' : 'Category deleted.');
    } catch (problem) { setError(problem.message); }
    finally { setSaving(false); }
  }
  return <section className="admin-overview">
    <h1>Categories</h1>
    <p>Manage category names, images, and storefront visibility.</p>
    {categories && <form className="admin-product-form" onSubmit={save}>
      <fieldset disabled={saving} key={record.id || 'new'}>
        <legend>{record.id ? 'Edit category' : 'New category'}</legend>
        <div className="admin-field-grid">
          <label>Name<input required value={record.name} onChange={event => setRecord({ ...record, name: event.target.value })} /></label>
          <label>Slug<input required value={record.slug} onChange={event => setRecord({ ...record, slug: event.target.value })} /></label>
          <label>Display order<input required type="number" value={record.display_order} onChange={event => setRecord({ ...record, display_order: event.target.value })} /></label>
        </div>
        <label>Description<textarea value={record.description} onChange={event => setRecord({ ...record, description: event.target.value })} /></label>
        {record.image_url && <img className="admin-cover-image" src={record.image_url} alt="" />}
        <label>Category image<input type="file" accept="image/*" onChange={event => setFile(event.target.files[0])} /></label>
        <label className="admin-check"><input type="checkbox" checked={record.is_active} onChange={event => setRecord({ ...record, is_active: event.target.checked })} /> Visible on storefront</label>
        <div className="control-row">
          <button className="button" disabled={saving}>{saving ? 'Saving…' : 'Save Category'}</button>
          {record.id && <button type="button" className="button button-outline" onClick={() => edit(blank)}>New Category</button>}
          {record.image_url && <button type="button" className="button button-outline" onClick={() => remove(true)}>Remove image</button>}
          {record.id && <button type="button" className="button button-outline" onClick={() => remove(false)}>Delete Category</button>}
        </div>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <div className="admin-product-list">
      {categories?.map(category => <div className="card admin-product-row" key={category.id}>
        {category.image_url ? <img src={category.image_url} width={64} height={64} alt="" loading="lazy" /> : <span />}
        <strong>{category.name}</strong><span>{category.is_active ? 'Visible' : 'Hidden'}</span>
        <button type="button" className="button button-outline" disabled={saving} onClick={() => edit(category)}>Edit</button>
      </div>)}
    </div>
  </section>;
}
