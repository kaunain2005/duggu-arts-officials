'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, RefreshCw } from 'lucide-react';

type OrderStatus = 'pending' | 'awaiting_confirmation' | 'confirmed' | 'preparing' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled';
type OrderProgress = 'pending' | 'in_progress' | 'done' | 'cancelled';

interface OrderRow {
  id: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  status: OrderStatus;
  paymentStatus: 'pending' | 'paid';
  total: number;
  shippingAddress: { addressLine1: string; addressLine2?: string; city: string; state: string; pincode: string };
  items: Array<{ productName: string; variantName: string; quantity: number }>;
}

interface Payload {
  data?: OrderRow[] | OrderRow;
  error?: string;
  hasMore?: boolean;
  nextCursor?: string | null;
  details?: string;
}

const progressFor = (status: OrderStatus): OrderProgress => {
  if (status === 'delivered') return 'done';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'pending' || status === 'awaiting_confirmation') return 'pending';
  return 'in_progress';
};
const selectClass = 'min-h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100';

export default function AdminOrdersClient() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (next: string | null, signal?: AbortSignal) => {
    const params = new URLSearchParams({ limit: '30' });
    if (next) params.set('cursor', next);
    const response = await fetch(`/api/admin/orders?${params}`, { cache: 'no-store', signal });
    const payload = await response.json() as Payload;
    if (!response.ok || !Array.isArray(payload.data)) throw new Error(payload.error || 'Could not load orders.');
    setOrders(payload.data);
    setNextCursor(payload.hasMore ? payload.nextCursor ?? null : null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(cursor, controller.signal)
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load orders.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cursor, load]);

  async function update(order: OrderRow, body: { progress?: OrderProgress; paymentStatus?: 'pending' | 'paid' }) {
    setBusy(order.id);
    setError('');
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await response.json() as Payload;
      if (!response.ok) throw new Error(payload.details || payload.error || 'Could not update order.');
      await load(cursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update order.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 hover:text-rose-700"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Admin dashboard</Link>
      <header className="rounded-[28px] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-6 shadow-sm">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-rose-500">Store management</p>
        <h1 className="text-3xl font-semibold tracking-tight text-stone-900">Orders</h1>
        <p className="mt-2 text-sm text-stone-600">Set order progress and payment independently. Opening WhatsApp never marks an order paid.</p>
      </header>
      {error && <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />{error}</p>}
      <section className="overflow-hidden rounded-[26px] border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-100 p-4">
          <h2 className="font-semibold text-stone-900">Recent orders</h2>
          <button type="button" onClick={() => { setLoading(true); setError(''); void load(cursor).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load orders.')).finally(() => setLoading(false)); }} disabled={loading} aria-label="Refresh orders" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-stone-600 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /></button>
        </div>
        {loading ? <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-stone-500"><Loader2 className="h-5 w-5 animate-spin text-rose-500" aria-hidden="true" />Loading orders…</div>
          : orders.length === 0 ? <p className="p-10 text-center text-sm text-stone-500">No orders yet.</p>
            : <div className="divide-y divide-stone-100">{orders.map((order) => (
              <article key={order.id} className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="font-semibold text-stone-900">{order.userName} <span className="font-normal text-stone-500">· {order.id.slice(-10)}</span></h3><p className="mt-1 text-sm text-stone-500">{order.userEmail} · {order.userPhone}</p><p className="mt-2 text-xs leading-5 text-stone-500">{order.items.map((item) => `${item.productName} / ${item.variantName} × ${item.quantity}`).join(' · ')}</p><p className="mt-2 text-xs leading-5 text-stone-500">Deliver to: {order.shippingAddress.addressLine1}{order.shippingAddress.addressLine2 ? `, ${order.shippingAddress.addressLine2}` : ''}, {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}</p></div>
                  <p className="text-lg font-semibold text-stone-900">₹{(order.total / 100).toFixed(2)}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-stone-600">Order progress<select aria-label={`Progress for order ${order.id}`} value={progressFor(order.status)} disabled={busy === order.id} onChange={(event) => void update(order, { progress: event.target.value as OrderProgress })} className={selectClass}><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></label>
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-stone-600">Payment<select aria-label={`Payment for order ${order.id}`} value={order.paymentStatus} disabled={busy === order.id} onChange={(event) => void update(order, { paymentStatus: event.target.value as 'pending' | 'paid' })} className={selectClass}><option value="pending">Unpaid</option><option value="paid">Paid</option></select></label>
                </div>
              </article>
            ))}</div>}
        {nextCursor && !loading && <div className="border-t border-stone-100 p-4 text-center"><button type="button" onClick={() => { setCursor(nextCursor); setLoading(true); setError(''); }} className="text-sm font-semibold text-rose-700">Load more orders</button></div>}
      </section>
    </main>
  );
}
