import { useState } from 'react';
import { Leaf } from 'lucide-react';
import { BotanicalImage, Button } from './DesignKit.jsx';

export default function ProductGallery({ product, variant }) {
  const [selected, setSelected] = useState(0);
  const [detail, setDetail] = useState(false);
  const images = [...new Set([variant?.image, product.image_url, ...(product.image_urls ?? [])].filter(Boolean))];
  const current = images[selected] ? selected : 0;
  const planterSample = !variant?.image && variant?.planter_style === 'Ribbed Ceramic'
    ? { 'Forest Green': '/images/ribbed-forest.webp', Ivory: '/images/ribbed-ivory.webp' }[variant.colour_name]
    : null;

  return (
    <div className="product-gallery" aria-label={`${product.name} photos`}>
      <BotanicalImage width={600} height={750} alt={images.length > 1 ? `${product.name}, photo ${current + 1}` : product.name}
        src={images[current]} eager />
      {planterSample && (
        <figure className="planter-finish-preview">
          <img src={planterSample} width={72} height={72} alt="" />
          <figcaption><strong>{variant.colour_name} Ribbed Ceramic</strong><br />Planter sample shown alongside the standard plant photo.</figcaption>
        </figure>
      )}
      {!variant?.image && variant?.planter_style && !planterSample && (
        <figure className="selected-planter-preview">
          <span className={`planter-drawing planter-drawing-${variant.planter_style.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true">
            <i style={{ backgroundColor: variant.colour_hex || undefined }} />
          </span>
          <figcaption><strong>{variant.planter_style}</strong><span>{variant.colour_name || 'Nursery finish'} · Planter illustration</span></figcaption>
        </figure>
      )}
      {images[current] && product.plant_placement && (
        <div className="leaf-detail">
          <Button className="button-outline" aria-expanded={detail} onClick={() => setDetail(open => !open)}>{detail ? 'Hide Leaf Detail' : 'See Leaf Detail'}</Button>
          {detail && <div className="leaf-detail-crop">
            <img src={images[current]} alt={`Closer view of ${product.name} foliage`} />
            <Leaf className="leaf-reveal" size={64} aria-hidden="true" />
          </div>}
        </div>
      )}
      {images.length > 1 && (
        <div className="product-thumbnails" role="group" aria-label="Choose a product photo">
          {images.map((image, index) => (
            <button type="button" key={image} aria-label={`Show photo ${index + 1}`}
              aria-pressed={index === current} onClick={() => { setSelected(index); setDetail(false); }}>
              <img src={image} alt="" width={76} height={76} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
