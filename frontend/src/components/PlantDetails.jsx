import { Armchair, Sprout } from 'lucide-react';
import { WaterRipple } from './BotanicalMotion.jsx';

const tips = {
  low: 'Give it some daylight and check the soil before watering.',
  indirect: 'Keep it near a bright window, away from strong direct sun.',
  direct: 'Move it gradually into direct sun to let the leaves adjust.',
  occasional: 'Let the potting mix dry before watering again.',
  moderate: 'Check the top layer of soil and water when it feels dry.',
  frequent: 'Check the soil often in warm weather and let the pot drain freely.',
};

export function PlantCareCues({ product }) {
  return (
    <div className="detail-care">
      {product.plant_placement && <div><small>Placement</small><strong>{{ indoor: 'Indoors', balcony: 'Balcony', outdoor: 'Outdoors' }[product.plant_placement]}</strong></div>}
      {[['☀ Light', product.plant_light], ['◈ Watering', product.plant_watering]].filter(([, value]) => tips[value]).map(([label, value]) => (
        <details key={label} className="care-cue"><summary>{label} · {value}</summary><div className="care-tip">{label.endsWith('Watering') && <WaterRipple />}<p>{tips[value]}</p></div></details>
      ))}
    </div>
  );
}

export function PlantSize({ height }) {
  if (!height) return null;
  const scale = Math.max(height, 45);
  return (
    <details className="plant-size">
      <summary>See the size · about {height} cm</summary>
      <div className="size-comparison">
        <div><span className="plant-height" style={{ height: `${height / scale * 7}rem` }}><Sprout aria-hidden="true" /></span><span>Plant + pot · {height} cm</span></div>
        <div><span className="chair-height" style={{ height: `${45 / scale * 7}rem` }}><Armchair aria-hidden="true" /></span><span>Chair seat · 45 cm</span></div>
      </div>
      <p>Approximate height. Living plants vary.</p>
    </details>
  );
}
