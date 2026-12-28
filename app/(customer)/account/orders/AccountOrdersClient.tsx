'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, LoaderCircle, PackageCheck } from 'lucide-react';
import { formatPrice } from '@/lib/utils/formatting';

interface CustomerOrder {
  id: string;
  status: string;
  paymentStatus: string;
  total: number;
  createdAt: string | null;
  items: Array<{ productName: string; variantName: string; quantity: number }>;
}

export default function AccountOrdersClient() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/orders?limit=50', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as { data?: CustomerOrder[]; error?: string };
        if (!response.ok) throw new Error(payload.error || 'Could not load your orders.');
        setOrders(payload.data ?? []);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load your orders.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header className="border-border bg-secondary rounded-3xl border p-6 sm:p-8">
        <p className="text-primary text-xs font-bold uppercase tracking-[0.18em]">Made for you</p>
        <h1 className="text-foreground mt-2 font-serif text-3xl font-medium">Your orders</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Follow each request from the studio’s confirmation through payment and delivery.
        </p>
      </header>
      {error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-xl p-4 text-sm">
          {error}
        </p>
      )}
      {loading ? (
        <div
          role="status"
          className="text-muted-foreground flex min-h-40 items-center justify-center gap-2 text-sm"
        >
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading your orders…
        </div>
      ) : orders.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border p-8 text-center shadow-sm sm:p-12">
          <span className="bg-secondary text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
            <PackageCheck className="h-6 w-6" />
          </span>
          <h2 className="text-foreground mt-5 font-serif text-2xl">No orders yet</h2>
          <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm leading-6">
            When you submit an order request, it will appear here. It stays pending until the studio
            confirms it with you.
          </p>
          <Link
            href="/products"
            className="bg-primary text-primary-foreground mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold hover:brightness-95"
          >
            Browse the collection <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order.id}
              className="border-border bg-card rounded-2xl border p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
                    Order {order.id.slice(-10)}
                  </p>
                  <h2 className="text-foreground mt-1 font-serif text-xl">
                    {order.items.length} {order.items.length === 1 ? 'piece' : 'pieces'}
                  </h2>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {order.createdAt
                      ? new Date(order.createdAt).toLocaleDateString()
                      : 'Date unavailable'}
                  </p>
                </div>
                <span className="bg-secondary text-foreground rounded-full px-3 py-1.5 text-xs font-bold capitalize">
                  {order.status.replaceAll('_', ' ')}
                </span>
              </div>
              <p className="text-muted-foreground mt-4 text-sm leading-6">
                {order.items
                  .map((item) => `${item.productName} · ${item.variantName} × ${item.quantity}`)
                  .join('  /  ')}
              </p>
              <div className="border-border mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p className="text-muted-foreground text-sm">
                  Payment:{' '}
                  <span className="text-foreground font-semibold capitalize">
                    {order.paymentStatus}
                  </span>
                </p>
                <p className="text-foreground font-semibold">{formatPrice(order.total)}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
