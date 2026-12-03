import { ArrowDown, Leaf } from 'lucide-react';
import { Link } from 'react-router';
import { Button, CategoryCard, Field, Overlay, ProductCard } from '../components/DesignKit.jsx';

const previewProduct = {
  name: 'Monstera Deliciosa',
  tagline: 'Broad, sculptural leaves for bright indoor spaces',
  price: 1499,
  image: { alt: 'Botanical illustration' },
};
const previewCategory = { name: 'Indoor Plants', image: { alt: 'Botanical illustration' } };

export default function DesignPreview() {
  return (
    <>
      <header className="preview-header">
        <Link to="/design" className="brand"><Leaf aria-hidden="true" /> RC FLORA</Link>
        <nav aria-label="Design preview">
          <a href="#cards">Cards</a>
          <a href="#controls">Controls</a>
        </nav>
      </header>
      <main>
        <section className="botanical-intro">
          <div className="preview">
            <p className="eyebrow">Bring Nature Home</p>
            <h1>Greener Spaces,<br />Happier Living</h1>
            <a className="button button-cream" href="#cards">Explore the design <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <Leaf className="intro-leaf" strokeWidth={0.5} aria-hidden="true" />
        </section>
        <section id="cards" className="preview">
          <h2>Product and category cards</h2>
          <p>Illustrative content for the design preview.</p>
          <div className="sample-grid">
            <ProductCard product={previewProduct} />
            <CategoryCard category={previewCategory} />
          </div>
        </section>
        <section id="controls" className="preview controls">
          <h2>Shopping controls</h2>
          <Field id="plant-search" label="Search field preview" type="search" placeholder="Search plants and pots" />
          <div className="control-row">
            <Overlay title="Quick view" description="Product card preview" trigger={<Button>Open quick view</Button>}>
              <ProductCard product={previewProduct} />
            </Overlay>
            <Overlay drawer title="Shopping bag" description="Your bag is empty." trigger={<Button className="button-outline">Open cart drawer</Button>} />
          </div>
        </section>
      </main>
    </>
  );
}
