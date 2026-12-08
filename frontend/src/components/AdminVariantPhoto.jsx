import { useEffect, useState } from 'react';
import { accountRequest } from '../context/Session.jsx';

export default function AdminVariantPhoto({ variants, onUploaded }) {
  const [selectedId, setSelectedId] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const options = variants.filter(option => option.id && option.plant_size && option.planter_style);
  const selected = options.find(option => option.id === selectedId) || options[0];

  useEffect(() => { setFile(null); setMessage(''); }, [selected?.id]);
  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!selected) return null;

  function choose(field, value) {
    const candidates = options.filter(option => option[field] === value &&
      (field === 'plant_size' || option.plant_size === selected.plant_size) &&
      (field !== 'colour_name' || option.planter_style === selected.planter_style));
    const match = candidates.find(option =>
      (field === 'planter_style' || option.planter_style === selected.planter_style) &&
      (field === 'colour_name' || option.colour_name === selected.colour_name),
    ) || candidates[0];
    if (match) setSelectedId(match.id);
  }

  async function upload() {
    if (!file || busy) return;
    const id = selected.id;
    const body = new FormData();
    body.append('image', file);
    setBusy(true);
    setMessage('');
    try {
      const saved = await accountRequest(`/catalog/product-variants/${id}/`, { method: 'PATCH', payload: body });
      onUploaded(saved);
      setFile(null);
      setMessage('Photo saved. This exact size, planter and colour now use it on the product page and in the cart.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  const groups = [
    ['Plant size', 'plant_size', options],
    ['Pot style', 'planter_style', options.filter(option => option.plant_size === selected.plant_size)],
    ['Pot colour', 'colour_name', options.filter(option => option.plant_size === selected.plant_size && option.planter_style === selected.planter_style)],
  ];

  return <fieldset className="admin-variant-photo" disabled={busy}>
    <legend>Plant and pot photos</legend>
    <p>Select the combination, then upload a photo of the plant in that pot.</p>
    <div className="admin-form-grid">
      {groups.map(([label, field, rows]) => <label key={field}>{label}
        <select value={selected[field] || ''} onChange={event => choose(field, event.target.value)}>
          {[...new Set(rows.map(row => row[field] || ''))].map(value => <option key={value} value={value}>{value || 'Nursery finish'}</option>)}
        </select>
      </label>)}
    </div>
    <p><strong>{selected.plant_size} · {selected.planter_style} · {selected.colour_name || 'Nursery finish'}</strong></p>
    {(preview || selected.image) && <img className="admin-variant-photo-preview" src={preview || selected.image} alt="Selected plant and pot combination" />}
    {!preview && !selected.image && <p>No photo uploaded for this combination yet.</p>}
    <label>Matching product photo<input key={selected.id} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
      setFile(event.target.files?.[0] || null);
      setMessage('');
    }} /></label>
    <button type="button" className="button" disabled={!file || busy} onClick={upload}>{busy ? 'Uploading…' : 'Save combination photo'}</button>
    {message && <p role="status">{message}</p>}
  </fieldset>;
}
