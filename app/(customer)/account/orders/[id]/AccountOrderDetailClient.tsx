'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { formatPrice } from '@/lib/utils/formatting';

interface OrderDetail {
  id: string;
  status: string;
  paymentStatus: string;
  subtotal: number;
  shipping: number;
  total: number;
  items: Array<{ productName: string; variantName: string; quantity: number; totalPrice: number }>;
  shippingAddress: {
    fullName: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    pincode: string;
  };
}

export default function AccountOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/orders/${encodeURIComponent(params.id)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as { data?: OrderDetail; error?: string };
        if (!response.ok || !payload.data)
          throw new Error(payload.error || 'Could not load this order.');
        setOrder(payload.data);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load this order.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [params.id]);

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/account/orders"
        className="text-primary inline-flex items-center gap-2 text-sm font-semibold"
      >
        <ArrowLeft className="h-4 w-4" />
        All orders
      </Link>
      {loading ? (
        <div
          role="status"
          className="text-muted-foreground flex min-h-40 items-center justify-center gap-2 text-sm"
        >
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading order…
        </div>
      ) : error || !order ? (
        <div className="border-border bg-card rounded-2xl border p-6">
          <p role="alert" className="text-destructive text-sm">
            {error || 'Order not found.'}
          </p>
        </div>
      ) : (
        <>
          <header className="border-border bg-secondary rounded-3xl border p-6 sm:p-8">
            <p className="text-primary text-xs font-bold uppercase tracking-[0.18em]">
              Order {order.id.slice(-10)}
            </p>
            <h1 className="text-foreground mt-2 font-serif text-3xl font-medium capitalize">
              {order.status.replaceAll('_', ' ')}
            </h1>
            <p className="text-muted-foreground mt-2 text-sm">
              Payment:{' '}
              <span className="text-foreground font-semibold capitalize">
                {order.paymentStatus}
              </span>
            </p>
          </header>
          <section className="border-border bg-card rounded-3xl border p-5 shadow-sm sm:p-7">
            <h2 className="text-foreground font-serif text-xl">Your pieces</h2>
            <div className="divide-border mt-4 divide-y">
              {order.items.map((item, index) => (
                <div
                  key={`${item.productName}-${item.variantName}-${index}`}
                  className="flex flex-wrap justify-between gap-3 py-3 text-sm"
                >
                  <p className="text-foreground">
                    {item.productName}{' '}
                    <span className="text-muted-foreground">
                      · {item.variantName} × {item.quantity}
                    </span>
                  </p>
                  <p className="text-foreground font-semibold">{formatPrice(item.totalPrice)}</p>
                </div>
              ))}
            </div>
            <div className="border-border mt-3 space-y-2 border-t pt-4 text-sm">
              <p className="text-muted-foreground flex justify-between">
                <span>Subtotal</span>
                <span>{formatPrice(order.subtotal)}</span>
              </p>
              <p className="text-muted-foreground flex justify-between">
                <span>Shipping</span>
                <span>{formatPrice(order.shipping)}</span>
              </p>
              <p className="border-border text-foreground flex justify-between border-t pt-3 font-semibold">
                <span>Total</span>
                <span>{formatPrice(order.total)}</span>
              </p>
            </div>
          </section>
          <section className="border-border bg-card rounded-3xl border p-5 shadow-sm sm:p-7">
            <h2 className="text-foreground font-serif text-xl">Delivery details</h2>
            <p className="text-muted-foreground mt-3 text-sm leading-6">
              {order.shippingAddress.fullName}
              <br />
              {order.shippingAddress.phone}
              <br />
              {order.shippingAddress.addressLine1}
              {order.shippingAddress.addressLine2 ? `, ${order.shippingAddress.addressLine2}` : ''}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
              {order.shippingAddress.pincode}
            </p>
          </section>
        </>
      )}
    </section>
  );
}
