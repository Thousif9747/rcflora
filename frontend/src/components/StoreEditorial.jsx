import { useState } from 'react';
import { ArrowUpRight, Leaf, Pause, Play, Quote } from 'lucide-react';
import { Link } from 'react-router';
import preview from '../catalogPreview.js';
import { usePublicApi } from '../hooks/usePublicApi.js';
import { CatalogProducts } from './ProductSuggestions.jsx';

const entries = data => Array.isArray(data) ? data : data?.results ?? [];

const gardenCategories = [
  ['pots-planters', 'Give Your Plants a New Pot'],
  ['cactus-and-succulent', 'Small Plants for Sunny Spots'],
  ['flowers', 'Bring More Colour Into Bloom'],
  ['lucky-plants', 'Lucky Bamboo for Your Favourite Corner'],
  ['garden-balcony-stand', 'Make Room for More Green'],
  ['gardening-tools', 'Tools for Every Growing Season'],
  ['seeds', 'Good Growth Starts Here'],
];

function GardenCategory({ slug, title }) {
  const { data } = usePublicApi(`catalog/products/?category=${slug}&display_order=home:category:${slug}`);
  const products = entries(data).filter(product => product.image_url).slice(0, 4);
  if (!products.length) return null;
  return <section className="home-garden-category">
    <div className="section-heading">
      <h3>{title}</h3>
      <Link to={`/shop?category=${slug}`}>Browse Category <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </div>
    <CatalogProducts products={products} />
  </section>;
}

export function HomeGardenCollections() {
  return <section className="store-section home-garden-collections">
    <h2>Grow the Garden You’ve Imagined</h2>
    <p>Find your next plant, pick a pot, and get the tools to help it thrive.</p>
    {gardenCategories.map(([slug, title]) => <GardenCategory key={slug} slug={slug} title={title} />)}
  </section>;
}

export function AnnouncementTicker() {
  const { data } = usePublicApi('announcements/active/');
  const [paused, setPaused] = useState(false);
  const announcements = entries(data);
  if (!announcements.length) return <div className="store-top"><Leaf size={15} aria-hidden="true" />{preview ? 'Catalog demo · Browse and try the cart' : 'Bring Nature Home'}</div>;

  return (
    <section className={`announcement-ticker ${paused ? 'ticker-paused' : ''}`} aria-label="Store announcements">
      <button type="button" aria-label={paused ? 'Resume announcements' : 'Pause announcements'} onClick={() => setPaused(value => !value)}>
        {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
      </button>
      <div className="ticker-window">
        <div className="ticker-track">
          <ul>{announcements.map(note => <li key={note.id}><Leaf size={13} aria-hidden="true" />{/^https?:\/\//i.test(note.link_url) ? <a href={note.link_url}>{note.text}</a> : <span>{note.text}</span>}</li>)}</ul>
          <ul aria-hidden="true">{announcements.map(note => <li key={note.id}><Leaf size={13} />{note.text}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}

export function HomeClosingSections() {
  const combos = usePublicApi('catalog/products/?category=combos&in_stock=true&display_order=home:combos');
  const features = usePublicApi('content/articles/?kind=feature');
  const stories = usePublicApi('content/articles/?kind=founder');
  const reviews = usePublicApi('catalog/reviews/');
  const ads = usePublicApi(preview ? '' : 'catalog/ad-banners/');
  const offers = usePublicApi(preview ? '' : 'catalog/offers/?is_homepage_banner=true');
  const feature = entries(features.data)[0];
  const story = entries(stories.data)[0];
  const sets = entries(combos.data).slice(0, 4);
  const customerReviews = entries(reviews.data).slice(0, 4);
  const banners = [
    ...entries(ads.data).map(banner => ({ ...banner, text: banner.title })),
    ...entries(offers.data).filter(offer =>
      (!offer.start_date || Date.parse(offer.start_date) <= Date.now()) &&
      (!offer.end_date || Date.parse(offer.end_date) >= Date.now())
    ).map(offer => ({ ...offer, text: offer.name })),
  ].filter(banner => banner.image_url);

  return (
    <>
      {banners.length > 0 && <section className="store-section">
        <div className="section-heading"><h2>Offers &amp; Announcements</h2></div>
        <div className="admin-management">{banners.map(banner => {
          const picture = <img src={banner.image_url} alt={banner.text || 'RC Flora promotion'} loading="lazy"
            className="w-full rounded-lg aspect-video object-cover" style={{ objectPosition: banner.object_position }} />;
          return /^https?:\/\//i.test(banner.link_url)
            ? <a href={banner.link_url} key={banner.id}>{picture}</a>
            : <div key={banner.id}>{picture}</div>;
        })}</div>
      </section>}
      {sets.length > 0 && <section className="store-section combo-collection">
        <div className="section-heading"><div><h2>Plant Bundle Offers</h2><p>Pick four plants for your bundle or browse ready-made sets.</p></div><Link to="/shop?category=combos">Browse Combos <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
        <CatalogProducts products={sets} />
      </section>}
      <section className="store-section flora-editorial">
        <div className="flora-editorial-copy">
          <h2>{feature?.title || 'Make Space for Something Green'}</h2>
          <p>{feature?.summary || 'A bright windowsill, a quiet desk or a sunny balcony can be the start of a garden.'}</p>
          <Link className="button button-cream" to={feature ? `/articles/${feature.slug}` : '/plant-finder'}>{feature ? 'Read More' : 'Find Your Plant'}</Link>
        </div>
        <img src={feature?.cover || '/images/balcony-hero-small.webp'} alt={feature?.cover_alt || ''} loading="lazy" width={850} height={430} />
      </section>
      <section className="store-section founder-editorial">
        {story?.cover && <img src={story.cover} alt={story.cover_alt || ''} loading="lazy" width={700} height={450} />}
        <div>
          <h2>{story?.title || 'Our Founder’s Story'}</h2>
          {story ? <><p>{story.summary}</p><Link className="button button-outline" to={`/articles/${story.slug}`}>Read Our Story</Link></> :
            <p>The RC Flora founder’s story will be shared here once it’s ready.</p>}
        </div>
      </section>
      <section className="store-section customer-voices">
        <div className="section-heading"><h2>From Our Plant Community</h2></div>
        {reviews.error ? <p>Customer reviews are temporarily unavailable.</p> : !reviews.data ? <p role="status">Loading reviews…</p> :
          customerReviews.length ? <div className="customer-quote-grid">
            {customerReviews.map(review => <figure key={review.id} className="customer-quote">
              <Quote size={24} aria-hidden="true" />
              <span aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(Math.min(5, review.rating))}</span>
              <blockquote>{review.content}</blockquote>
              <figcaption>{review.user_name}</figcaption>
            </figure>)}
          </div> : <p>Customer reviews will appear here after approval.</p>}
      </section>
    </>
  );
}
