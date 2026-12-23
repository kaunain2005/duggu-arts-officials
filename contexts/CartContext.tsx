'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export interface CartItem { productId: string; variantId: string; productName: string; productSlug: string; variantName: string; quantity: number; unitPrice: number; imageUrl?: string; }
interface CartContextValue { items: CartItem[]; addItem: (item: Omit<CartItem, 'quantity'>) => void; setQuantity: (productId: string, variantId: string, quantity: number) => void; removeItem: (productId: string, variantId: string) => void; clear: () => void; }
const CartContext = createContext<CartContextValue | null>(null);
const storageKey = 'duggu-cart-v1';

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem(storageKey);
      if (value) {
        const parsed = JSON.parse(value) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed.filter((item) => item && typeof item.productId === 'string' && typeof item.variantId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0));
      }
    } catch { localStorage.removeItem(storageKey); }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(storageKey, JSON.stringify(items)); }, [items, ready]);
  const addItem = useCallback((item: Omit<CartItem, 'quantity'>) => setItems((current) => {
    const existing = current.find((entry) => entry.productId === item.productId && entry.variantId === item.variantId);
    return existing ? current.map((entry) => entry === existing ? { ...entry, quantity: entry.quantity + 1 } : entry) : [...current, { ...item, quantity: 1 }];
  }), []);
  const setQuantity = useCallback((productId: string, variantId: string, quantity: number) => setItems((current) => quantity < 1 ? current.filter((item) => item.productId !== productId || item.variantId !== variantId) : current.map((item) => item.productId === productId && item.variantId === variantId ? { ...item, quantity: Math.min(quantity, 99) } : item)), []);
  const removeItem = useCallback((productId: string, variantId: string) => setQuantity(productId, variantId, 0), [setQuantity]);
  const clear = useCallback(() => setItems([]), []);
  return <CartContext.Provider value={{ items, addItem, setQuantity, removeItem, clear }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used within CartProvider');
  return value;
}
