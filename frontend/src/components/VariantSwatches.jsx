export function VariantSwatches({ variants, selected, onSelect }) {
  return (
    <fieldset className="variant-swatches">
      <legend>Colour · {selected.colour_name || selected.name}</legend>
      <div className="swatch-options">
        {variants.map(variant => (
          <button type="button" key={variant.id} aria-pressed={selected.id === variant.id}
            onClick={() => onSelect(variant.id)}>
            <span className="colour-dot" style={{ backgroundColor: variant.colour_hex || 'var(--color-sand)' }} aria-hidden="true" />
            {variant.colour_name || variant.name}
            {variant.stock < 1 && <small>Out of stock</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
