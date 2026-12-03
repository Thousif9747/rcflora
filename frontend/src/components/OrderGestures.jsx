import { Box, Check, CircleAlert, Flower2, Sprout, Truck } from 'lucide-react';

const stages = {
  PENDING: ['Order placed', Sprout],
  PROCESSING: ['Preparing your order', Box],
  SHIPPED: ['Shipped', Truck],
  DELIVERED: ['Delivered', Flower2],
  CANCELLED: ['Cancelled', CircleAlert],
};

export function OrderTimeline({ history, status }) {
  const events = history.length ? history : [{ id: status, to_status: status }];
  return (
    <ol className="order-list garden-timeline">
      {events.map((event, index) => {
        const [label, Icon] = stages[event.to_status] ?? [event.to_status.replaceAll('_', ' ').toLowerCase(), Check];
        const latest = index === events.length - 1;
        return <li key={event.id} className={latest ? 'timeline-latest' : undefined} aria-current={latest ? 'step' : undefined}>
          <span className="timeline-icon"><Icon size={18} aria-hidden="true" /></span><span className="status-label">{label}</span>
        </li>;
      })}
    </ol>
  );
}

export function GiftCard({ note, ribbon = false }) {
  return <figure className="gift-note-card"><Sprout size={21} aria-hidden="true" />{ribbon && <span className="gift-card-ribbon" aria-hidden="true" />}<figcaption>RC Flora · Gift Note</figcaption><p>{note}</p></figure>;
}
