let snapshot;
export async function previewResponse(path) {
  snapshot ??= fetch('/catalog-preview.json').then(response => {
    if (!response.ok) throw new Error('Catalog snapshot unavailable');
    return response.json();
  }).catch(error => { snapshot = undefined; throw error; });
  const { categories, products, articles, announcements = [], reviews = [] } = await snapshot;
  const url = new URL(path, 'https://preview.invalid/');
  const query = url.searchParams;
  const [, namespace, resource, slug] = url.pathname.split('/');
  let rows;
  if (namespace === 'catalog' && resource === 'categories') rows = categories;
  if (namespace === 'catalog' && resource === 'reviews') rows = reviews;
  if (namespace === 'announcements' && resource === 'active') rows = announcements;
  if (namespace === 'catalog' && resource === 'products') {
    const search = (query.get('search') ?? '').toLowerCase();
    const price = product => Number(product.cheapest_variant?.price ?? product.base_price);
    rows = products.filter(product =>
      (query.get('collection') !== 'nursery' || (product.slug.startsWith('client-') && !product.slug.startsWith('client-supply-'))) &&
      (!query.get('category') || product.category_slug === query.get('category') || product.additional_category_slugs?.includes(query.get('category'))) &&
      (!search || [product.name, product.category_name, product.description].some(value => value?.toLowerCase().includes(search))) &&
      (query.get('is_featured') !== 'true' || product.is_featured) &&
      (query.get('is_available') !== 'true' || product.is_available) &&
      (query.get('in_stock') !== 'true' || (product.is_available && (product.variants.length ? product.variants.some(variant => variant.is_active && variant.stock > 0) : product.stock > 0))) &&
      (!query.get('min_price') || price(product) >= Number(query.get('min_price'))) &&
      (!query.get('max_price') || price(product) <= Number(query.get('max_price'))) &&
      (!query.get('min_rating') || Number(product.average_rating) >= Number(query.get('min_rating'))) &&
      (query.get('plant_finder') !== 'true' || (product.plant_placement && ['plant_placement','plant_light','plant_watering']
        .every(key => !query.get(key) || product[key] === query.get(key))))
    );
    const ordering = query.get('ordering');
    if (ordering === 'base_price') rows.sort((a, b) => price(a) - price(b));
    if (ordering === '-base_price') rows.sort((a, b) => price(b) - price(a));
    if (ordering === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (ordering === '-average_rating') rows.sort((a, b) => Number(b.average_rating) - Number(a.average_rating));
  }
  if (namespace === 'content' && resource === 'articles') rows = articles.filter(article => !query.get('kind') || article.kind === query.get('kind'));
  if (!rows) throw new Error('Catalog page unavailable');
  if (slug) {
    const row = rows.find(item => item.slug === decodeURIComponent(slug));
    if (!row) throw new Error('Catalog item unavailable');
    return row;
  }
  if (query.get('all') === 'true') return rows;
  const page = Math.max(1, Number(query.get('page')) || 1);
  return { count: rows.length, previous: page > 1, next: page * 20 < rows.length, results: rows.slice((page - 1) * 20, page * 20) };
}
