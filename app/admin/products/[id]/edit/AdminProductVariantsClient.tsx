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
  name: '', sku: '', price: '', salePrice: '', stock: '0', lowStockThreshold: '5', isActive: true,
};

const inputClass = 'h-11 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm outline-none focus:border-rose-300 focus:bg-white focus:ring-2 focus:ring-rose-100';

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

  const loadVariants = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/variants`, { cache: 'no-store', signal });
    const payload = (await response.json()) as ApiPayload<ProductVariant[]>;
    if (!response.ok || !payload.data) throw new Error(payload.error || 'Could not load variants.');
    setVariants(payload.data);
  }, [productId]);

  useEffect(() => {
    const controller = new AbortController();
    loadVariants(controller.signal)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load variants.');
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
      if (!response.ok) throw new Error(payload.details || payload.error || 'Could not save this variant.');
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
    if (!window.confirm(`Delete “${variant.name}”? Variants with stock or linked images cannot be deleted.`)) return;
    setDeletingId(variant.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variant.id)}`, { method: 'DELETE' });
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
    <section className="space-y-5 rounded-[26px] border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="border-b border-stone-100 pb-4">
        <h2 className="font-semibold text-stone-900">Variants and inventory</h2>
        <p className="mt-0.5 text-sm text-stone-500">Manage variant SKUs, prices, availability, and stock. Prices are in rupees.</p>
      </div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</div>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {loading ? <div role="status" className="flex items-center gap-2 py-4 text-sm text-stone-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading variants…</div> : variants.length === 0 ? <p className="rounded-xl bg-stone-50 px-4 py-5 text-sm text-stone-500">No variants yet. Add one below.</p> : (
        <div className="space-y-3">
          {variants.map((variant) => (
            <article key={variant.id} className="flex flex-col gap-3 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-stone-900">{variant.name}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${variant.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'}`}>{variant.isActive ? 'Active' : 'Inactive'}</span></div>
                <p className="mt-1 text-sm text-stone-500">SKU: {variant.sku || '—'} · ₹{rupees(variant.salePrice ?? variant.price)} · Stock: {variant.stock}{variant.reservedStock ? ` (${variant.reservedStock} reserved)` : ''} · Low stock at {variant.lowStockThreshold}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => startEdit(variant)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"><Pencil className="h-4 w-4" aria-hidden="true" />Edit</button>
                <button type="button" onClick={() => void handleDelete(variant)} disabled={deletingId === variant.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"><Trash2 className="h-4 w-4" aria-hidden="true" />{deletingId === variant.id ? 'Deleting…' : 'Delete'}</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl bg-stone-50 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-semibold text-stone-900"><PackagePlus className="h-4 w-4 text-rose-600" aria-hidden="true" />{editingId ? 'Edit variant' : 'Add variant'}</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Variant name</span><input required maxLength={150} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} placeholder="e.g. Small, Red, Set of 2" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">SKU</span><input maxLength={100} value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} className={inputClass} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Price (INR)</span><input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} className={inputClass} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Sale price (INR)</span><input type="number" min="0" step="0.01" value={form.salePrice} onChange={(event) => setForm({ ...form, salePrice: event.target.value })} className={inputClass} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Stock quantity</span><input required type="number" min="0" step="1" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} className={inputClass} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Low stock threshold</span><input required type="number" min="0" step="1" value={form.lowStockThreshold} onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })} className={inputClass} /></label>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-stone-700"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-rose-600" />Available for purchase</label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {editingId && <button type="button" onClick={cancelEdit} className="min-h-10 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-600 hover:bg-white">Cancel edit</button>}
            <button type="submit" disabled={saving || loading} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <PackagePlus className="h-4 w-4" aria-hidden="true" />}{saving ? 'Saving…' : editingId ? 'Save variant' : 'Add variant'}</button>
          </div>
        </div>
      </form>
    </section>
  );
}
