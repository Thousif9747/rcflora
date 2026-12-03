import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { Flower2, Package, ShoppingBag, TrendingUp, Truck, Users } from 'lucide-react';
import { accountRequest } from '../context/Session.jsx';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const number = new Intl.NumberFormat('en-IN');
const dateValue = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const statuses = {
  PENDING: 'Pending', PAYMENT_UPLOADED: 'Payment uploaded', PAYMENT_APPROVED: 'Payment approved',
  PAYMENT_REJECTED: 'Payment rejected', PROCESSING: 'Processing', SHIPPED: 'Shipped',
  DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
};
const pipeline = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

function RevenueChart({ rows }) {
  const [focused, setFocused] = useState();
  const reduce = useReducedMotion();
  if (!rows.length) return <p>No order totals for this period.</p>;
  const peak = Math.max(1, ...rows.map(row => row.revenue));
  const active = rows[focused] ?? rows.at(-1);
  return <figure className="admin-revenue-chart">
    <figcaption><strong>{currency.format(active.revenue)}</strong> · {active.month} · {number.format(active.count)} orders</figcaption>
    <div className="admin-chart-columns">
      {rows.map((row, index) => <button type="button" key={row.month} aria-label={row.month + ' ' + currency.format(row.revenue)}
        onFocus={() => setFocused(index)} onMouseEnter={() => setFocused(index)} onClick={() => setFocused(index)}>
        <span className="admin-chart-track"><motion.span initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
          transition={{ duration: .45, delay: Math.min(index * .035, .2) }} style={{ height: Math.max(row.revenue ? 3 : 0, row.revenue / peak * 100) + '%' }} /></span>
        <small>{row.month}</small>
      </button>)}
    </div>
  </figure>;
}

export default function AdminAnalytics() {
  const [filters, setFilters] = useState({ from: '', to: '', status: '' });
  const [applied, setApplied] = useState(filters);
  const [state, setState] = useState({});
  const reduce = useReducedMotion();
  const query = new URLSearchParams(Object.entries(applied).filter(([, value]) => value)).toString();

  useEffect(() => {
    let active = true;
    accountRequest('/orders/analytics/?' + query)
      .then(data => { if (active) setState({ query, data }); })
      .catch(error => { if (active) setState({ query, error: error.message }); });
    return () => { active = false; };
  }, [query]);

  function preset(days) {
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - days + 1);
    const next = { ...filters, from: days ? dateValue(start) : '', to: days ? dateValue(today) : '' };
    setFilters(next);
    setApplied(next);
  }
  const current = state.query === query ? state : {};
  const data = current.data;
  const statusCount = status => data.status_breakdown.find(item => item.status === status)?.count ?? 0;
  const total = data ? Math.max(1, pipeline.reduce((sum, status) => sum + statusCount(status), 0)) : 1;
  const metrics = data ? [
    ['Order value', currency.format(data.summary.total_revenue), TrendingUp, '/admin/orders'],
    ['Orders', number.format(data.summary.total_orders), ShoppingBag, '/admin/orders'],
    ['Average order value', currency.format(data.summary.avg_order_value), Package, '/admin/orders'],
    ['Active products', number.format(data.products.active), Flower2, '/admin/products'],
    ['Users', number.format(data.users.total), Users, '/admin/users'],
    ['COD collected', currency.format(data.cod?.collected_amount || 0), Truck, '/admin/delivery-partners'],
  ] : [];

  return <>
    <header className="admin-dashboard-heading"><h1>Store Overview</h1><p>Sales, catalog and fulfilment at a glance.</p></header>
    <form className="admin-product-search" onSubmit={event => { event.preventDefault(); setApplied(filters); }}>
      <label>From<input type="date" value={filters.from} max={filters.to || undefined}
        onChange={event => setFilters({ ...filters, from: event.target.value })} /></label>
      <label>To<input type="date" value={filters.to} min={filters.from || undefined}
        onChange={event => setFilters({ ...filters, to: event.target.value })} /></label>
      <label>Status<select value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}>
        <option value="">All order statuses</option>
        {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button className="button">Apply filters</button>
    </form>
    <div className="control-row">{[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All dates']].map(([days, title]) =>
      <button type="button" key={days} className="button button-outline" onClick={() => preset(days)}>{title}</button>
    )}</div>
    {current.error && <p role="alert">{current.error}</p>}
    {!data && !current.error && <p role="status">Loading store metrics…</p>}
    {data && <motion.div key={query} className="admin-dashboard" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="admin-metrics">
        {metrics.map(([title, value, Icon, path], index) => <motion.div key={title} initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .045, duration: .24 }} whileHover={reduce ? undefined : { y: -3 }}>
          <Link className="card admin-card" to={path}><Icon size={20} aria-hidden="true" /><span>{title}</span><strong>{value}</strong></Link>
        </motion.div>)}
      </div>
      <div className="admin-dashboard-columns">
        <section className="card admin-card"><h2>Order Value Over Time</h2><RevenueChart rows={data.monthly_revenue} /></section>
        <section className="card admin-card"><h2>Cash on Delivery</h2>
          <dl className="admin-stat-list"><dt>Pending collection</dt><dd>{data.cod?.pending ?? 0}</dd>
            <dt>Collected orders</dt><dd>{data.cod?.collected ?? 0}</dd>
            <dt>Amount collected</dt><dd>{currency.format(data.cod?.collected_amount ?? 0)}</dd></dl>
        </section>
      </div>
      <section className="card admin-card"><h2>Order Pipeline</h2>
        <div className="admin-pipeline">{pipeline.map(status => <div key={status}>
          <p>{statuses[status]} <strong>{statusCount(status)}</strong></p>
          <div><motion.span initial={reduce ? false : { width: 0 }} animate={{ width: statusCount(status) / total * 100 + '%' }} /></div>
        </div>)}</div>
      </section>
      <div className="admin-dashboard-columns">
        <section className="card admin-card"><h2>Top Products</h2>
          {data.top_products.length === 0 && <p>No product sales in this period.</p>}
          <ul className="admin-stat-rows">{data.top_products.map(row => <li key={row.product_id + row.product_slug}>
            <span>{row.product_name} · {row.total_qty} sold</span><strong>{currency.format(row.total_revenue)}</strong></li>)}</ul>
        </section>
        <section className="card admin-card"><h2>Recent Orders</h2>
          {data.recent_orders.length === 0 && <p>No orders in this period.</p>}
          <ul className="admin-stat-rows">{data.recent_orders.map(order => <li key={order.id}>
            <Link to={'/orders/' + order.id}>{order.order_number}</Link><span>{statuses[order.current_status]}</span>
            <strong>{currency.format(order.total_amount)}</strong></li>)}</ul>
        </section>
      </div>
    </motion.div>}
  </>;
}
