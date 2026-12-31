'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/contexts/CartContext';
import { formatPriceWithDecimals } from '@/lib/utils/formatting';

interface ApiResponse {
  error?: string;
  details?: string;
  data?: { whatsappUrl: string };
}
const fieldClass =
  'h-12 w-full rounded-xl border border-input bg-background px-3 text-sm transition-colors';

export default function CheckoutClient() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { items, clear } = useCart();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }
    if (!items.length || submitting) return;
    setSubmitting(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const key = sessionStorage.getItem('duggu-order-key') || crypto.randomUUID();
    sessionStorage.setItem('duggu-order-key', key);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          })),
          idempotencyKey: key,
          shippingAddress: {
            label: 'home',
            fullName: String(form.get('fullName') ?? '').trim(),
            phone: String(form.get('phone') ?? '').trim(),
            addressLine1: String(form.get('addressLine1') ?? '').trim(),
            addressLine2: String(form.get('addressLine2') ?? '').trim() || undefined,
            city: String(form.get('city') ?? '').trim(),
            state: String(form.get('state') ?? '').trim(),
            pincode: String(form.get('pincode') ?? '').trim(),
            country: 'India',
          },
        }),
      });
      const payload = (await response.json()) as ApiResponse;
      if (!response.ok || !payload.data?.whatsappUrl)
        throw new Error(payload.details || payload.error || 'Could not place your order.');
      sessionStorage.removeItem('duggu-order-key');
      clear();
      window.location.assign(payload.data.whatsappUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place your order.');
      setSubmitting(false);
    }
  }
  if (loading)
    return (
      <main role="status" className="text-muted-foreground mx-auto max-w-xl px-4 py-16 text-center">
        Checking your account…
      </main>
    );
  if (!items.length)
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="text-foreground text-2xl font-semibold">Your cart is empty</h1>
        <Link className="text-primary font-semibold" href="/products">
          Browse products
        </Link>
      </main>
    );
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link
        href="/cart"
        className="text-muted-foreground hover:text-primary text-sm font-semibold transition-colors"
      >
        ← Back to cart
      </Link>
      <div className="border-border bg-card grid grid-cols-3 gap-2 rounded-2xl border p-3 sm:p-4">
        {['Your cart', 'Delivery', 'Studio confirmation'].map((step, index) => (
          <div key={step} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${index === 1 ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}
            >
              {index + 1}
            </span>
            <span
              className={`text-[10px] font-semibold sm:text-xs ${index === 1 ? 'text-foreground' : 'text-muted-foreground'}`}
            >
              {step}
            </span>
          </div>
        ))}
      </div>
      <header className="border-border bg-secondary/70 rounded-[26px] border px-5 py-6 sm:px-7">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.2em]">Almost there</p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium">Delivery details</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
          Submitting creates a pending order, then opens WhatsApp with your order request. Payment
          is confirmed separately by the store.
        </p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <form
          onSubmit={submit}
          className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7"
        >
          {error && (
            <p
              role="alert"
              className="border-destructive/20 bg-destructive/10 text-destructive rounded-xl border p-3 text-sm"
            >
              {error}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">Full name</span>
              <input
                name="fullName"
                required
                maxLength={120}
                defaultValue={user?.displayName ?? ''}
                className={fieldClass}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Phone (include country code)
              </span>
              <input
                name="phone"
                type="tel"
                required
                placeholder="+919876543210"
                pattern="\+?[1-9][0-9]{7,14}"
                className={fieldClass}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">Address</span>
              <input name="addressLine1" required maxLength={200} className={fieldClass} />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Apartment / landmark (optional)
              </span>
              <input name="addressLine2" maxLength={200} className={fieldClass} />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">City</span>
              <input name="city" required className={fieldClass} />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">State</span>
              <input name="state" required className={fieldClass} />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">PIN code</span>
              <input
                name="pincode"
                required
                inputMode="numeric"
                pattern="[0-9]{6}"
                className={fieldClass}
              />
            </label>
          </div>
          <button
            disabled={submitting || loading}
            className="bg-primary text-primary-foreground flex min-h-12 w-full items-center justify-center rounded-xl px-5 font-semibold hover:brightness-95 disabled:opacity-60"
          >
            {submitting ? 'Preparing your WhatsApp order…' : 'Place order and continue to WhatsApp'}
          </button>
        </form>
        <aside className="border-border bg-card rounded-[26px] border p-5 shadow-sm sm:p-6 lg:sticky lg:top-28">
          <h2 className="text-foreground font-serif text-xl font-semibold">Your order</h2>
          <div className="divide-border mt-3 divide-y">
            {items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId}`}
                className="flex justify-between gap-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="text-foreground truncate font-semibold">{item.productName}</p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {item.variantName} · Qty {item.quantity}
                  </p>
                </div>
                <span className="text-foreground shrink-0 font-semibold">
                  {formatPriceWithDecimals(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="border-border mt-2 flex items-center justify-between border-t pt-4">
            <span className="text-foreground font-semibold">Estimated total</span>
            <span className="text-foreground text-lg font-bold">
              {formatPriceWithDecimals(
                items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
              )}
            </span>
          </div>
          <p className="text-muted-foreground mt-3 text-xs leading-5">
            Submitting creates a pending order. Payment is confirmed separately by the studio.
          </p>
        </aside>
      </div>
    </main>
  );
}
