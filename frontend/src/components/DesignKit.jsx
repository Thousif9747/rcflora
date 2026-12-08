import * as Dialog from '@radix-ui/react-dialog';
import { Leaf, X } from 'lucide-react';
import { motion } from 'framer-motion';

const priceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export function Button({ className = '', ...props }) {
  return <button type="button" className={`button ${className}`} {...props} />;
}

export function Field({ label, id, ...props }) {
  return <label className="field" htmlFor={id}>{label}<input id={id} {...props} /></label>;
}

export function BotanicalImage({ src, srcSet, sizes, alt, width, height, eager = false }) {
  return src
    ? <img className="botanical-image" src={src} srcSet={srcSet} sizes={sizes} alt={alt}
        width={width} height={height} loading={eager ? 'eager' : 'lazy'} decoding="async" />
    : <div className="botanical-image botanical-fallback" role="img" aria-label={alt} style={{ aspectRatio: width / height }}>
        <Leaf size={64} strokeWidth={1} aria-hidden="true" />
      </div>;
}

export function ProductCard({ product }) {
  const price = Number(product.price);
  const mrp = Number(product.mrp);
  const discount = mrp > price && price >= 0 ? Math.floor((mrp - price) * 100 / mrp) : 0;
  const reviewCount = Number(product.reviewCount) || 0;
  const rating = Number(product.averageRating);
  return (
    <article className="card">
      <div className="product-card-photo">
        <BotanicalImage width={400} height={500} {...product.image} />
        {discount > 0 && <div className="product-sale-label"><span>Flora specials</span><strong>{discount}% OFF</strong></div>}
        <span className="product-photo-rating" aria-label={reviewCount > 0 && rating > 0 ? `${rating.toFixed(1)} out of 5 from ${reviewCount} reviews` : 'No reviews yet'}>
          {reviewCount > 0 && rating > 0 ? <><span aria-hidden="true">★</span> {rating.toFixed(1)} <span className="rating-divider">|</span> {reviewCount}</> : 'Be first to review'}
        </span>
      </div>
      <div className="card-copy">
        <h3>{product.name}</h3>
        <p>{product.tagline}</p>
        <div className="product-card-price"><strong>{priceFormatter.format(price)}</strong>
          {discount > 0 && <><del>{priceFormatter.format(mrp)}</del><span className="product-savings">Save {priceFormatter.format(mrp - price)}</span></>}
        </div>
      </div>
    </article>
  );
}

export function CategoryCard({ category }) {
  return (
    <article className="card">
      <BotanicalImage width={440} height={320} {...category.image} />
      <h3 className="card-copy">{category.name}</h3>
    </article>
  );
}

export function Overlay({ trigger, title, description, drawer = false, children }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className={drawer ? 'overlay drawer' : 'overlay modal'}>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description>{description}</Dialog.Description>
            <Dialog.Close asChild>
              <Button className="icon-button" aria-label="Close"><X aria-hidden="true" /></Button>
            </Dialog.Close>
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
