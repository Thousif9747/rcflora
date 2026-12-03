import { Sprout } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { VariantSwatches } from './VariantSwatches.jsx';
import { BotanicalImage, Button } from './DesignKit.jsx';
import { useCart } from '../context/GuestCart.jsx';
import { usePublicApi } from '../hooks/usePublicApi.js';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function PlantPairing({ plant, plantVariant }) {
  const { data } = usePublicApi('catalog/products/?category=pots-planters&in_stock=true');
  const { addProducts, saving, loading, awaitingCart } = useCart();
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const options = (data?.results ?? []).flatMap(product =>
    (product.variants ?? []).filter(variant => variant.is_active && variant.stock > 0 &&
      variant.pot_diameter_cm >= plantVariant.pot_diameter_cm + 2)
      .map(variant => ({ product, variant })),
  );
  const planters = [...new Map(options.map(option => [option.product.id, option.product])).values()];
  const choice = options.find(option => option.variant.id === selected) || options[0];
  const finishes = choice ? options.filter(option => option.product.id === choice.product.id).map(option => option.variant) : [];

  function select(id) {
    setSelected(id);
    setMessage('');
  }
  if (!choice) return null;
  const total = Number(plantVariant.price) + Number(choice.variant.price);

  async function addPair() {
    const ok = await addProducts([{ product: plant, variant: plantVariant }, choice]);
    setMessage(ok ? 'Plant and pot added to cart.' : 'Could not add the pair. Check the available quantities in your cart.');
  }

  return (
    <section className="store-section plant-pairing">
      <h2>Pair It with a Pot</h2>
      <p>Your plant comes in an approximately {plantVariant.pot_diameter_cm} cm nursery pot. The selected planter has a {choice.variant.pot_diameter_cm} cm opening.</p>
      <div className="pair-preview">
        <BotanicalImage width={320} height={320} alt={plant.name} src={plantVariant.image || plant.image_url} />
        <span className="pair-settle" key={choice.variant.id} aria-hidden="true"><Sprout size={26} /><i /></span>
        <BotanicalImage width={320} height={320} alt={choice.product.name} src={choice.variant.image || choice.product.image_url} />
      </div>
      <fieldset className="variant-swatches">
        <legend>Planter Style</legend>
        <div className="swatch-options">
          {planters.map(product => <button key={product.id} type="button" aria-pressed={product.id === choice.product.id}
            onClick={() => select(options.find(option => option.product.id === product.id).variant.id)}>{product.name}</button>)}
        </div>
      </fieldset>
      {finishes.length > 1 && <VariantSwatches variants={finishes} selected={choice.variant} onSelect={select} />}
      <div className="control-row"><strong>{money.format(total)}</strong><Button disabled={saving || loading || awaitingCart || !plant.is_available || plantVariant.stock < 1} onClick={addPair}>Add Plant and Pot</Button></div>
      {message && <p role="status">{message} <Link to="/cart">View Cart</Link></p>}
    </section>
  );
}
