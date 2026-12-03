import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router';

const slides = [
  ['botanical-hero', 'Bring Nature Home', 'Greener Spaces, Happier Living', 'Explore Our Plants', '/shop'],
  ['balcony-hero', 'Outdoor Plants', 'Make Your Balcony Bloom', 'Shop Outdoor Plants', '/shop?category=outdoor-plants'],
  ['gifting-hero', 'Botanical Gifting', 'Give Something That Grows', 'Shop Gifts', '/shop?category=gifting'],
  ['indoor-coral', 'Indoor Plants', 'Give Your Room a Pop of Colour', 'Shop Indoor Plants', '/shop?category=indoor-plants'],
  ['planters-teal', 'Pots & Planters', 'Fresh Colour for Your Plants', 'Shop Planters', '/shop?category=pots-planters'],
  ['seeds-gold', 'Seeds', 'Start Something from Seed', 'Shop Seeds', '/shop?category=seeds'],
];

export default function HomeHero() {
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState(null);
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useReducedMotion();
  const touch = useRef(null);
  const playing = rotation ?? !reduceMotion;
  const [image, label, title, cta, path] = slides[index];

  useEffect(() => {
    if (!playing || hovered) return undefined;
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % slides.length), 2000);
    return () => window.clearTimeout(timer);
  }, [index, playing, hovered]);

  function show(next) {
    setRotation(false);
    setIndex((next + slides.length) % slides.length);
  }

  return (
    <section className="store-hero hero-carousel" aria-label="Featured collections" aria-roledescription="carousel"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={event => { if (!event.target.hasAttribute('data-rotation-control') && !event.currentTarget.contains(event.relatedTarget)) setRotation(false); }}
      onTouchStart={event => { const point = event.touches[0]; touch.current = [point.clientX, point.clientY]; }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={event => {
        if (!touch.current) return;
        const [x, y] = touch.current;
        touch.current = null;
        const point = event.changedTouches[0];
        const distance = point.clientX - x;
        if (Math.abs(distance) > 55 && Math.abs(distance) > Math.abs(point.clientY - y)) show(index + (distance < 0 ? 1 : -1));
      }}>
      <AnimatePresence initial={false}><motion.picture key={image} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : .35 }}>
        <source media="(max-width: 760px)" srcSet={`/images/${image}-small.webp`} />
        <img src={`/images/${image}.webp`} alt="" fetchPriority={index === 0 ? 'high' : 'auto'} width="1920" height="640" />
      </motion.picture></AnimatePresence>
      {image === 'balcony-hero' && <div className="hero-petals" aria-hidden="true"><span /><span /></div>}
      <div className="store-hero-copy" aria-live={playing ? 'off' : 'polite'}>
        <div key={image} className="hero-headline"><p className="eyebrow">{label}</p>
        <h1>{title}</h1>

        <Link className="button button-cream" to={path}>{cta} <ArrowRight size={18} aria-hidden="true" /></Link></div>
      </div>
      {playing && !hovered && !reduceMotion && <div key={index} className="hero-progress" aria-hidden="true" />}
      <div className="hero-controls" aria-label="Carousel controls">
        <button type="button" data-rotation-control aria-label={playing ? 'Pause slideshow' : 'Start slideshow'} onClick={() => setRotation(!playing)}>
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <button type="button" aria-label="Previous slide" onClick={() => show(index - 1)}><ChevronLeft size={19} /></button>
        {slides.map(([key, name], position) => (
          <button key={key} type="button" className="hero-dot" aria-label={`Show ${name} slide`} aria-current={position === index ? 'true' : undefined} onClick={() => show(position)}><span /></button>
        ))}
        <button type="button" aria-label="Next slide" onClick={() => show(index + 1)}><ChevronRight size={19} /></button>
      </div>
    </section>
  );
}
