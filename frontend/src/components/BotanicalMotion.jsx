import { Droplet, Flower2, Leaf, Sprout } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

export function Bloom({ className = '' }) {
  return <span className={`flora-bloom ${className}`} aria-hidden="true"><Flower2 size={24} /></span>;
}

export function HeadingVine() {
  const reducedMotion = useReducedMotion();
  return (
    <motion.span className="heading-vine" aria-hidden="true" initial={reducedMotion ? false : { opacity: 0, scaleX: 0 }}
      whileInView={{ opacity: 1, scaleX: 1 }} viewport={{ once: true, amount: .6 }} transition={{ duration: .55 }}>
      <Leaf size={15} /><Leaf size={18} />
    </motion.span>
  );
}

export function FinderStem({ answers = 0, complete = false }) {
  return (
    <div className="finder-stem" aria-hidden="true">
      <Sprout size={23} />
      {[1, 2, 3].map(leaf => <Leaf key={leaf} size={19} className={leaf <= answers ? 'finder-leaf-open' : 'finder-leaf-waiting'} />)}
      {complete && <Bloom className="finder-result-bloom" />}
    </div>
  );
}

export function WaterRipple() {
  return <span className="water-ripple" aria-hidden="true"><Droplet size={16} /></span>;
}
