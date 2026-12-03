import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { FinderStem } from '../components/BotanicalMotion.jsx';
import { Button } from '../components/DesignKit.jsx';

const questions = [
  ['plant_placement', 'Where will you keep the plant?', [
    ['indoor', 'Indoors'], ['balcony', 'Balcony or patio'], ['outdoor', 'Outdoors'],
  ]],
  ['plant_light', 'How much light does the spot get?', [
    ['low', 'Low light'], ['indirect', 'Indirect light'], ['direct', 'Direct sun'],
  ]],
  ['plant_watering', 'How often can you check the soil and water?', [
    ['occasional', 'Occasionally'], ['moderate', 'A few times a week'], ['frequent', 'Frequently'],
  ]],
];

export default function PlantFinder() {
  const [params] = useSearchParams();
  const [answers, setAnswers] = useState(() => new Set(questions.filter(([name]) => params.get(name)).map(([name]) => name)));
  const markAnswered = name => setAnswers(current => new Set([...current, name]));
  return (
    <section className="store-section account-page">
      <h1>Find Your Perfect Plant</h1>
      <p>Choose what suits your space and routine to see matching plants.</p>
      <FinderStem answers={answers.size} />
      <form action="/shop" method="get" className="plant-finder-form">
        <input type="hidden" name="plant_finder" value="true" />
        <input type="hidden" name="in_stock" value="true" />
        {questions.map(([name, label, options]) => (
          <fieldset key={name}>
            <legend>{label}</legend>
            <div className="plant-finder-options">
              {[...options, ['', 'Any']].map(([value, text]) => (
                <label key={value}>
                  <input type="radio" name={name} value={value} onClick={() => markAnswered(name)} onChange={() => markAnswered(name)} defaultChecked={(params.get(name) || '') === value} />
                  <span>{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="control-row">
          <Button type="submit">Find Matching Plants <ArrowRight size={17} aria-hidden="true" /></Button>
          <Link className="button button-outline" to="/shop">Browse All Products</Link>
        </div>
      </form>
    </section>
  );
}

