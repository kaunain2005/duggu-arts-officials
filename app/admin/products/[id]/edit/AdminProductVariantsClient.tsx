'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, PackagePlus, Pencil, Trash2 } from 'lucide-react';
import type { ProductVariant } from '@/lib/types';

interface ApiPayload<T> {
  data?: T;
  error?: string;
  details?: string;
}

type VariantFormValues = {
  name: string;
  sku: string;
  price: string;
  salePrice: string;
  stock: string;
  lowStockThreshold: string;
  isActive: boolean;
};

const emptyForm: VariantFormValues = {
  name: '',
  sku: '',
  price: '',
  salePrice: '',
  stock: '0',
  lowStockThreshold: '5',
  isActive: true,
};

const inputClass =
  'h-11 w-full rounded-xl border border-border bg-muted px-3 text-sm outline-none focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/20';

function rupees(paise: number) {
  return (paise / 100).toFixed(2);
}

export default function AdminProductVariantsClient({ productId }: { productId: string }) {
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VariantFormValues>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadVariants = useCallback(
    async (signal?: AbortSignal) => {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/variants`,
        { cache: 'no-store', signal }
      );
      const payload = (await response.json()) as ApiPayload<ProductVariant[]>;
      if (!response.ok || !payload.data)
        throw new Error(payload.error || 'Could not load variants.');
      setVariants(payload.data);
    },
    [productId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadVariants(controller.signal)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load variants.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadVariants]);

  function startEdit(variant: ProductVariant) {
    setError(null);
    setNotice(null);
    setEditingId(variant.id);
    setForm({
      name: variant.name,
      sku: variant.sku ?? '',
      price: rupees(variant.price),
      salePrice: variant.salePrice === undefined ? '' : rupees(variant.salePrice),
      stock: String(variant.stock),
      lowStockThreshold: String(variant.lowStockThreshold),
      isActive: variant.isActive,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const body = {
      name: form.name.trim(),
      ...(form.sku.trim() && { sku: form.sku.trim() }),
      price: Math.round(Number(form.price) * 100),
      ...(form.salePrice.trim() && { salePrice: Math.round(Number(form.salePrice) * 100) }),
      stock: Number(form.stock),
      lowStockThreshold: Number(form.lowStockThreshold),
      isActive: form.isActive,
    };

    try {
      const url = `/api/admin/products/${encodeURIComponent(productId)}/variants${editingId ? `/${encodeURIComponent(editingId)}` : ''}`;
      const response = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as ApiPayload<ProductVariant>;
      if (!response.ok)
        throw new Error(payload.details || payload.error || 'Could not save this variant.');
      await loadVariants();
      setNotice(editingId ? 'Variant updated.' : 'Variant added.');
      setEditingId(null);
      setForm(emptyForm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this variant.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(variant: ProductVariant) {
    if (
      !window.confirm(
        `Delete “${variant.name}”? Variants with stock or linked images cannot be deleted.`
      )
    )
      return;
    setDeletingId(variant.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variant.id)}`,
        { method: 'DELETE' }
      );
      const payload = (await response.json()) as ApiPayload<unknown>;
      if (!response.ok) throw new Error(payload.error || 'Could not delete this variant.');
      await loadVariants();
      setNotice('Variant deleted.');
      if (editingId === variant.id) cancelEdit();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this variant.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7">
      <div className="border-border border-b pb-4">
        <h2 className="text-foreground font-semibold">Variants and inventory</h2>
        <p className="text-muted-foreground mt-0.5 text-sm">
          Manage variant SKUs, prices, availability, and stock. Prices are in rupees.
        </p>
      </div>
      {error && (
        <div
          role="alert"
          className="border-destructive/20 bg-destructive/10 text-destructive flex items-start gap-2 rounded-2xl border p-4 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="border-accent-foreground/20 bg-accent text-accent-foreground rounded-xl border px-4 py-3 text-sm"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <div role="status" className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading variants…
        </div>
      ) : variants.length === 0 ? (
        <p className="bg-muted text-muted-foreground rounded-xl px-4 py-5 text-sm">
          No variants yet. Add one below.
        </p>
      ) : (
        <div className="space-y-3">
          {variants.map((variant) => (
            <article
              key={variant.id}
              className="border-border flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-foreground font-semibold">{variant.name}</h3>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${variant.isActive ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}`}
                  >
                    {variant.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 text-sm">
                  SKU: {variant.sku || '—'} · ₹{rupees(variant.salePrice ?? variant.price)} · Stock:{' '}
                  {variant.stock}
                  {variant.reservedStock ? ` (${variant.reservedStock} reserved)` : ''} · Low stock
                  at {variant.lowStockThreshold}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(variant)}
                  className="border-border text-foreground hover:bg-muted inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(variant)}
                  disabled={deletingId === variant.id}
                  className="border-primary/30 text-primary hover:bg-secondary inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {deletingId === variant.id ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-muted space-y-4 rounded-2xl p-4 sm:p-5">
        <h3 className="text-foreground flex items-center gap-2 font-semibold">
          <PackagePlus className="text-primary h-4 w-4" aria-hidden="true" />
          {editingId ? 'Edit variant' : 'Add variant'}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">Variant name</span>
            <input
              required
              maxLength={150}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className={inputClass}
              placeholder="e.g. Small, Red, Set of 2"
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">SKU</span>
            <input
              maxLength={100}
              value={form.sku}
              onChange={(event) => setForm({ ...form, sku: event.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">Price (INR)</span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">
              Sale price (INR)
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.salePrice}
              onChange={(event) => setForm({ ...form, salePrice: event.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">
              Stock quantity
            </span>
            <input
              required
              type="number"
              min="0"
              step="1"
              value={form.stock}
              onChange={(event) => setForm({ ...form, stock: event.target.value })}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-foreground mb-1.5 block text-sm font-semibold">
              Low stock threshold
            </span>
            <input
              required
              type="number"
              min="0"
              step="1"
              value={form.lowStockThreshold}
              onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })}
              className={inputClass}
            />
          </label>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="text-foreground flex min-h-10 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              className="accent-primary h-4 w-4"
            />
            Available for purchase
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="border-border text-muted-foreground hover:bg-card min-h-10 rounded-xl border px-4 text-sm font-semibold"
              >
                Cancel edit
              </button>
            )}
            <button
              type="submit"
              disabled={saving || loading}
              className="bg-primary text-primary-foreground inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
              )}
              {saving ? 'Saving…' : editingId ? 'Save variant' : 'Add variant'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
