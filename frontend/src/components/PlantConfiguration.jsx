function values(options, field) {
  const choices = [...new Set(options.map(option => option[field]))];
  return field === 'plant_size'
    ? choices.sort((a, b) => ({ Small: 0, Medium: 1, Large: 2 }[a] ?? 3) - ({ Small: 0, Medium: 1, Large: 2 }[b] ?? 3))
    : choices;
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const finishPhotos = { 'Forest Green': '/images/ribbed-forest.webp', Ivory: '/images/ribbed-ivory.webp' };

export default function PlantConfiguration({ variants, selected, onSelect }) {
  const styles = variants.filter(option => option.plant_size === selected.plant_size);
  const colours = styles.filter(option => option.planter_style === selected.planter_style);
  const groups = [
    ['Choose your plant size', 'plant_size', variants],
    ['Choose your planter', 'planter_style', styles],
    ['Planter colour', 'colour_name', colours],
  ];

  function select(options, field, value) {
    const matches = options.filter(option => option[field] === value);
    const available = matches.filter(option => option.stock > 0);
    const choices = available.length ? available : matches;
    const match = choices.find(option =>
      (field === 'planter_style' || option.planter_style === selected.planter_style) &&
      (field === 'colour_name' || option.colour_name === selected.colour_name)
    ) ?? choices[0];
    onSelect(match.id);
  }

  return groups.map(([label, field, options]) => (
    <fieldset className={`variant-swatches plant-option-group plant-option-${field}`} key={field}>
      <legend>{label}{field === 'colour_name' && <span> · {selected.colour_name || 'Nursery finish'}</span>}</legend>
      <div className="swatch-options">
        {values(options, field).map(value => {
          const variantsForValue = options.filter(option => option[field] === value);
          const example = variantsForValue[0];
          const lowest = Math.min(...variantsForValue.map(option => Number(option.price)));
          const photo = field === 'planter_style' && example.planter_style === 'Ribbed Ceramic' && finishPhotos[example.colour_name];
          return <button key={value} type="button" aria-pressed={selected[field] === value}
            title={value || 'Nursery finish'}
            onClick={() => select(options, field, value)}>
            {photo && <img src={photo} alt="" width={80} height={80} />}
            {field === 'planter_style' && !photo && <span className={`planter-drawing planter-drawing-${value.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true"><i /></span>}
            {field === 'colour_name' && <span className="colour-dot" style={{ backgroundColor: example.colour_hex || '#b17b54' }} aria-hidden="true" />}
            <span className="plant-option-label">{value || 'Nursery finish'}</span>
            {field === 'planter_style' && <strong>{money.format(lowest)}</strong>}
            {field === 'plant_size' && example.height_cm > 0 && <small>Approx. {example.height_cm} cm</small>}
            {variantsForValue.every(option => option.stock < 1) && <small>Out of stock</small>}
          </button>;
        })}
      </div>
    </fieldset>
  ));
}
