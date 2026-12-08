import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { accountRequest, useSession } from './Session.jsx';

const storageKey = 'rc-flora:guest-cart';
const endpoint = '/commerce/cart-items/sync/';
const CartContext = createContext(null);

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(stored)
      ? stored.filter(item => item?.productId && Number.isInteger(item.quantity) && item.quantity > 0)
      : [];
  } catch {
    return [];
  }
}

function lineData(item) {
  return { product: item.productId, variant: item.variantId || null, quantity: item.quantity };
}

function serverItems(rows) {
  return rows.map(row => ({
    id: row.variant || row.product, productId: row.product, variantId: row.variant,
    slug: row.product_slug, name: row.product_name, variantName: row.variant_name,
    price: row.product_price, lineTotal: row.line_total, image: row.product_image,
    stock: row.available_stock, quantity: row.quantity,
  }));
}

export function CartProvider({ children }) {
  const { user, loading: sessionLoading } = useSession();
  const userId = user?.id;
  const [guest, setGuest] = useState(readCart);
  const [remote, setRemote] = useState({ userId: null, items: [] });
  const [issue, setIssue] = useState({ userId: null, message: '' });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const activeUser = useRef(userId);
  const guestSnapshot = useRef(guest);
  guestSnapshot.current = guest;
  const pending = useRef(false);
  activeUser.current = userId;

  useEffect(() => {
    try {
      if (guest.length) localStorage.setItem(storageKey, JSON.stringify(guest));
      else localStorage.removeItem(storageKey);
    } catch {
      // Keep the current guest session usable if storage is disabled.
    }
  }, [guest]);

  useEffect(() => {
    if (!userId) {
      setRemote({ userId: null, items: [] });
      setIssue({ userId: null, message: '' });
      return undefined;
    }

    let active = true;
    const snapshot = guestSnapshot.current;
    setIssue({ userId: null, message: '' });
    const request = snapshot.length
      ? accountRequest(endpoint, { method: 'POST', payload: { operation: 'merge', items: snapshot.map(lineData) } })
      : accountRequest(endpoint);

    request.then(rows => {
      if (!active || activeUser.current !== userId) return;
      const items = serverItems(rows);
      const partial = snapshot.some(guestItem => {
        const line = items.find(item => item.id === guestItem.id);
        return Math.min(line?.quantity ?? 0, line?.stock ?? 0) < guestItem.quantity;
      });
      setRemote({ userId, items });
      if (snapshot.length) setGuest([]);
      if (partial) setIssue({ userId, message: 'Some guest cart quantities were reduced because stock changed.' });
    }).catch(error => {
      if (active && activeUser.current === userId) setIssue({ userId, message: error.message });
    });
    return () => { active = false; };
  }, [userId, attempt]);

  const items = userId ? (remote.userId === userId ? remote.items : []) : guest;
  const awaitingCart = Boolean(userId && remote.userId !== userId);
  const error = issue.userId === userId ? issue.message : '';
  const loading = sessionLoading || (awaitingCart && !error);

  async function save(lines) {
    if (pending.current || loading || awaitingCart) return false;
    pending.current = true;
    setSaving(true);
    setIssue({ userId: null, message: '' });
    try {
      const rows = await accountRequest(endpoint, {
        method: 'POST', payload: { operation: 'set', items: lines.map(lineData) },
      });
      if (activeUser.current !== userId) return false;
      setRemote({ userId, items: serverItems(rows) });
      return true;
    } catch (error) {
      if (activeUser.current === userId) setIssue({ userId, message: error.message });
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  async function addProducts(products) {
    if (loading || saving || awaitingCart) return false;
    const lines = products.map(({ product, variant, amount = 1 }) => {
      const id = variant?.id ?? product.id;
      const stock = variant?.stock ?? product.stock;
      const quantity = (items.find(item => item.id === id)?.quantity ?? 0) + amount;
      return {
        id, stock, quantity, amount, productId: product.id, variantId: variant?.id,
        slug: product.slug, name: product.name, variantName: variant?.name,
        price: variant?.price ?? product.base_price, image: variant?.image || product.image_url,
        available: product.is_available,
      };
    });
    if (lines.some(line => !Number.isInteger(line.amount) || line.amount < 1 || !line.available || line.quantity > line.stock)) return false;
    if (userId) return save(lines);
    setGuest(previous => {
      const next = new Map(previous.map(item => [item.id, item]));
      for (const line of lines) {
        const quantity = (next.get(line.id)?.quantity ?? 0) + line.amount;
        if (quantity > line.stock) return previous;
        next.set(line.id, { ...line, quantity });
      }
      return [...next.values()];
    });
    return true;
  }

  function add(product, variant, amount = 1) {
    return addProducts([{ product, variant, amount }]);
  }


  function changeQuantity(id, quantity) {
    const item = items.find(candidate => candidate.id === id);
    if (!item) return;
    if (userId) return save([{ ...item, quantity }]);
    setGuest(current => current.flatMap(entry => {
      if (entry.id !== id) return [entry];
      return quantity < 1 ? [] : [{ ...entry, quantity: Math.min(quantity, entry.stock) }];
    }));
  }

  function clearCart() {
    if (userId) setRemote({ userId, items: [] });
    else setGuest([]);
  }

  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const retry = () => setAttempt(current => current + 1);
  return <CartContext.Provider value={{ items, count, loading, saving, awaitingCart, error, retry, add, addProducts, changeQuantity, clearCart }}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
