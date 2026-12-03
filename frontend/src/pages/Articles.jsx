import { ArrowRight } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router';
import { BotanicalImage, Button } from '../components/DesignKit.jsx';
import { usePublicApi } from '../hooks/usePublicApi.js';

const dates = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' });

export function ArticleList({ kind }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const { data, error } = usePublicApi(`content/articles/?kind=${kind}&page=${page}`);
  const isCare = kind === 'care';
  const featured = isCare && data?.results.find(article => article.slug === 'monstera-care-guide');
  const shortcuts = isCare ? [
    ['Watering', 'watering-houseplants'], ['Light', 'finding-the-right-light'], ['Repotting', 'repotting-houseplants'],
  ].filter(([, slug]) => data?.results.some(article => article.slug === slug)) : [];
  const title = kind === 'policy' ? 'Store Policies' : 'The Journal';

  return (
    <section className="store-section">
      {isCare ? (
        <div className="care-banner">
          <h1>Plant Care Made Simple</h1>
          <p>Practical guides for keeping your plants healthy at home.</p>
        </div>
      ) : <h1>{title}</h1>}
      {shortcuts.length > 0 && <nav className="care-shortcuts" aria-label="Plant care topics">
        {shortcuts.map(([label, slug]) => <Link className="button button-outline" to={`/articles/${slug}`} key={slug}>{label}</Link>)}
      </nav>}
      {featured && (
        <Link to={`/articles/${featured.slug}`} className="care-featured">
          <img src={featured.cover || '/images/botanical-hero-small.webp'} alt="" loading="lazy" />
          <div><h2>{featured.title}</h2><p>{featured.summary}</p><span>Read the guide →</span></div>
        </Link>
      )}
      {isCare && <h2>Plant Care Guides</h2>}
      {error ? <p role="alert">Articles are temporarily unavailable.</p> : !data ? <p role="status">Loading articles…</p> :
        data.results.length === 0 ? <p>New articles will appear here when published.</p> : (
          <div className="article-list">
            {data.results.filter(article => article !== featured).map(article => (
              <Link className="card" key={article.slug} to={`/articles/${article.slug}`}>
                {article.cover && <BotanicalImage src={article.cover} alt={article.cover_alt || ''} width={480} height={300} />}
                <div className="card-copy">
                  <h3>{article.title}</h3>
                  <p>{article.summary}</p>
                  <span className="article-cta">{isCare ? 'Read guide' : 'Read article'} <ArrowRight size={16} aria-hidden="true" /></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      <div className="control-row">
        {data?.previous && <Button className="button-outline" onClick={() => setParams({ page: page - 1 })}>Previous page</Button>}
        {data?.next && <Button className="button-outline" onClick={() => setParams({ page: page + 1 })}>Next page</Button>}
      </div>
    </section>
  );
}

export function ArticleDetails() {
  const { slug } = useParams();
  const { data, error } = usePublicApi(`content/articles/${encodeURIComponent(slug)}/`);
  if (error) return <p className="store-section" role="alert">This article could not be loaded.</p>;
  if (!data) return <p className="store-section" role="status">Loading article…</p>;
  return (
    <article className="store-section article-detail">
      <Link to={['founder', 'feature'].includes(data.kind) ? '/' : data.kind === 'policy' ? '/policies' : data.kind === 'care' ? '/plant-care' : '/journal'}>{['founder', 'feature'].includes(data.kind) ? 'Back to RC Flora' : data.kind === 'policy' ? 'Store Policies' : data.kind === 'care' ? 'Plant Care Guides' : 'The Journal'}</Link>
      <h1>{data.title}</h1>
      <p>{data.summary}</p>
      <time dateTime={data.published_at}>{dates.format(new Date(data.published_at))}</time>
      {data.cover && <BotanicalImage src={data.cover} alt={data.cover_alt || ''} width={800} height={500} />}
      <div className="article-body">{data.body}</div>
    </article>
  );
}
