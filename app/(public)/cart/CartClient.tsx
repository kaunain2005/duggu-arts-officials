'use client';

import Link from 'next/link';
import { useCart } from '@/contexts/CartContext';

export default function CartClient() {
  const { items, setQuantity, removeItem } = useCart();
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <Link href="/products" className="text-primary text-sm font-semibold">
        ← Continue shopping
      </Link>
      <header>
        <h1 className="text-foreground text-3xl font-semibold">Your cart</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Prices and availability are checked again when you place the order.
        </p>
      </header>
      {items.length === 0 ? (
        <p className="bg-muted text-muted-foreground rounded-2xl p-8 text-center">
          Your cart is empty.
        </p>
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
