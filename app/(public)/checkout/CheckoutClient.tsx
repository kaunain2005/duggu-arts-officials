'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/contexts/CartContext';

interface ApiResponse {
  error?: string;
  details?: string;
  data?: { whatsappUrl: string };
}
const fieldClass =
  'h-11 w-full rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20';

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
    <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10 sm:px-6">
      <Link href="/cart" className="text-primary text-sm font-semibold">
        ← Back to cart
      </Link>
      <header>
        <h1 className="text-foreground text-3xl font-semibold">Delivery details</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Submitting creates a pending order, then opens WhatsApp with your order request. Payment
          is confirmed separately by the store.
        </p>
      </header>
      <form
        onSubmit={submit}
        className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7"
      >
        {error && (
          <p
            role="alert"
            className="border-primary/30 bg-secondary text-primary-foreground rounded-xl border p-3 text-sm"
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
    </main>
  );
}
