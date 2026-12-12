import { useEffect, useState } from 'react';
import { accountRequest } from '../context/Session.jsx';

export default function StoreLocation({ admin = false }) {
  const [store, setStore] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {let active=true; accountRequest('/content/store-location/').then(data => {if(active)setStore(data);}).catch(error=>{if(active && admin)setMessage(error.message);});return()=>{active=false;};},[admin]);
  async function save(event) {
    event.preventDefault(); setBusy(true);setMessage('');
    try {setStore(await accountRequest('/content/store-location/',{method:'PATCH',payload:Object.fromEntries(new FormData(event.currentTarget))}));setMessage('Store location saved.');}
    catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  if(admin)return <section className="admin-overview"><h1>Store Location</h1>{message && <p role="status">{message}</p>}{store && <form className="store-form" onSubmit={save}>{[['name','Store name'],['address','Full address'],['maps_url','Google Maps link'],['opening_hours','Opening hours'],['phone','Store phone']].map(([key,label])=><label className="field" key={key}>{label}<input name={key} type={key==='maps_url'?'url':'text'} defaultValue={store[key]} maxLength={key==='address'?1000:key==='maps_url'?200:120} /></label>)}<button className="button" disabled={busy}>{busy?'Saving…':'Save store location'}</button></form>}</section>;
  if(!store?.address)return null;
  return <section className="store-location"><h2>Visit our store</h2><strong>{store.name}</strong><address>{store.address}</address>{store.opening_hours && <p>{store.opening_hours}</p>}{store.phone && <a href={`tel:${store.phone}`}>{store.phone}</a>}{store.maps_url && <p><a className="button button-outline" href={store.maps_url} target="_blank" rel="noopener noreferrer">Get directions ↗</a></p>}</section>;
}
