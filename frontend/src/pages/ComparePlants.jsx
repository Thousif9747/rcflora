import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { BotanicalImage } from '../components/DesignKit.jsx';
import { usePublicApi } from '../hooks/usePublicApi.js';

const attributes = [
  ['plant_placement', 'Placement', { indoor: 'Indoors', balcony: 'Balcony', outdoor: 'Outdoors' }],
  ['plant_light', 'Light', { low: 'Low light', indirect: 'Indirect light', direct: 'Direct sun' }],
  ['plant_watering', 'Watering', { occasional: 'Occasional', moderate: 'Moderate', frequent: 'Frequent' }],
];

function CompareCard({ plant, bestMatch }) {
  const variant = plant.variants?.find(option => option.id === plant.cheapest_variant?.id);
  return (
    <article className="card compare-card">
      <BotanicalImage src={plant.image_url} alt={plant.name} width={400} height={400} />
      <div className="card-copy">
        {bestMatch && <p className="compare-match"><Leaf size={17} aria-hidden="true" /> Better match for your preferences</p>}
        <h2>{plant.name}</h2>
        <dl>
          <div><dt>Approximate height</dt><dd>{variant?.height_cm ? `${variant.height_cm} cm · ${variant.name}` : 'See product details'}</dd></div>
          {attributes.map(([key, label, values]) => (
            <div key={key}><dt>{label}</dt><dd>{values[plant[key]] || 'See product details'}</dd></div>
          ))}
        </dl>
        <Link className="button button-outline" to={`/products/${plant.slug}`}>View Plant</Link>
      </div>
    </article>
  );
}

export default function ComparePlants() {
  const [params] = useSearchParams();
  const { data, error } = usePublicApi('catalog/products/?plant_finder=true&in_stock=true&all=true');
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const plants = data?.results ?? data ?? [];
  const chosen = [plants.find(plant => plant.slug === left), plants.find(plant => plant.slug === right)];
  const scores = chosen.map(plant => plant ? attributes.filter(([key]) => params.get(key) && params.get(key) === plant[key]).length : 0);

  return (
    <section className="store-section">
      <h1>Compare Plants</h1>
      <p>Choose two plants to compare their size and care needs.</p>
      {error && <p role="alert">Plants are temporarily unavailable.</p>}
      {!data && !error && <p role="status">Loading plants…</p>}
      {data && plants.length < 2 && <p>At least two plants with care details are needed to compare.</p>}
      {plants.length >= 2 && <div className="compare-grid">
        {[[left, right, setLeft], [right, left, setRight]].map(([value, other, setter], index) => (
          <div key={index}>
            <label className="field">Plant {index + 1}
              <select value={value} onChange={event => setter(event.target.value)}>
                <option value="">Choose a plant</option>
                {plants.map(plant => <option key={plant.id} value={plant.slug} disabled={other === plant.slug}>{plant.name}</option>)}
              </select>
            </label>
            {chosen[index] && <CompareCard plant={chosen[index]} bestMatch={Boolean(chosen[1 - index]) && scores[index] > scores[1 - index]} />}
          </div>
        ))}
      </div>}
      <div className="control-row"><Link to="/plant-finder">Set Plant Finder Preferences</Link><Link to="/shop">Back to Shop</Link></div>
    </section>
  );
}
