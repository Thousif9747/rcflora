function values(options, field) {
  return [...new Set(options.map(option => option[field]))];
}

export default function PlantConfiguration({ variants, selected, onSelect }) {
  const styles = variants.filter(option => option.plant_size === selected.plant_size);
  const colours = styles.filter(option => option.planter_style === selected.planter_style);
  const groups = [
    ['Plant Size', 'plant_size', variants],
    ['Planter Style', 'planter_style', styles],
    ['Planter Colour', 'colour_name', colours],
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
    <fieldset className="variant-swatches" key={field}>
      <legend>{label}</legend>
      <div className="swatch-options">
        {values(options, field).map(value => {
          const variantsForValue = options.filter(option => option[field] === value);
          const example = variantsForValue[0];
          return <button key={value} type="button" aria-pressed={selected[field] === value}
            onClick={() => select(options, field, value)}>
            {field === 'planter_style' && example.image && <img src={example.image} alt="" width={48} height={48} />}
            {field === 'colour_name' && example.colour_hex && <span className="colour-dot" style={{ backgroundColor: example.colour_hex }} aria-hidden="true" />}
            {value || 'Nursery finish'}
            {variantsForValue.every(option => option.stock < 1) && <small>Out of stock</small>}
          </button>;
        })}
      </div>
    </fieldset>
  ));
}
