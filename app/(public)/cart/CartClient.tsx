'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Flower2, Trash2 } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';

export default function CartClient() {
  const { items, setQuantity, removeItem } = useCart();
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  return (
    <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link href="/products" className="text-muted-foreground hover:text-primary text-sm font-semibold transition-colors">
        ← Continue shopping
      </Link>
      <header className="border-border bg-card rounded-[28px] border px-6 py-7 shadow-sm sm:px-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.2em]">Your little collection</p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium sm:text-4xl">Your cart</h1>
        <p className="text-muted-foreground mt-2 max-w-xl text-sm leading-6">
          Prices and availability are checked again when you place the order.
        </p>
      </header>
      {items.length === 0 ? (
        <div className="border-border bg-card rounded-[28px] border px-6 py-12 text-center shadow-sm sm:py-16">
          <span className="bg-secondary text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
            <Flower2 className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="text-foreground mt-5 font-serif text-2xl">Your cart is empty</h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-6">
            Find a handmade bloom or keepsake to make someone&apos;s day.
          </p>
          <Link href="/products" className="bg-primary text-primary-foreground mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition hover:brightness-95">
            Browse the flowers <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="divide-border border-border bg-card divide-y rounded-2xl border">
            {items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <Link
                    href={`/products/${encodeURIComponent(item.productSlug)}`}
                    className="text-foreground hover:text-primary font-semibold"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-muted-foreground text-sm">
                    {item.variantName} · ₹{(item.unitPrice / 100).toFixed(2)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`qty-${item.variantId}`}>
                    Quantity
                  </label>
                  <input
                    id={`qty-${item.variantId}`}
                    type="number"
                    min="1"
                    max="99"
                    value={item.quantity}
                    onChange={(event) =>
                      setQuantity(item.productId, item.variantId, Number(event.target.value))
                    }
                    className="border-border h-10 w-16 rounded-lg border px-2 text-center"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId, item.variantId)}
                    className="text-primary text-xs font-semibold"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="border-border flex items-center justify-between border-t pt-4">
            <span className="text-foreground font-semibold">Estimated total</span>
            <span className="text-foreground text-lg font-semibold">
              ₹{(total / 100).toFixed(2)}
            </span>
          </div>
          <Link
            href="/checkout"
            className="bg-primary text-primary-foreground flex min-h-12 items-center justify-center rounded-xl px-5 font-semibold hover:brightness-95"
          >
            Continue to checkout
          </Link>
        </>
      )}
    </main>
  );
}
