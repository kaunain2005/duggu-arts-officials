'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Check, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Category, CategoryType } from '@/lib/types';

interface Payload<T> {
  data?: T;
  error?: string;
  details?: string;
  hasMore?: boolean;
  nextCursor?: string | null;
}

type CategoryForm = { name: string; slug: string; description: string; type: CategoryType; isActive: boolean };
const blankForm: CategoryForm = { name: '', slug: '', description: '', type: 'flowers', isActive: true };
const inputClass = 'h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100';

export default function AdminCategoriesClient() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CategoryForm>(blankForm);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCategories = useCallback(async (signal?: AbortSignal) => {
    const records: Category[] = [];
    let cursor: string | null = null;
    const seen = new Set<string>();
    do {
      const params = new URLSearchParams({ limit: '100', sortBy: 'name', sortOrder: 'asc' });
      if (cursor) params.set('cursor', cursor);
      const response = await fetch(`/api/admin/categories?${params}`, { cache: 'no-store', signal });
      const payload = (await response.json()) as Payload<Category[]>;
      if (!response.ok || !payload.data) throw new Error(payload.error || 'Could not load categories.');
      records.push(...payload.data);
      cursor = payload.hasMore ? payload.nextCursor ?? null : null;
      if (cursor && seen.has(cursor)) throw new Error('The category list returned a repeated cursor.');
      if (cursor) seen.add(cursor);
    } while (cursor);
    setCategories(records);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load categories.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [loadCategories]);

  function startEdit(category: Category) {
    setEditingId(category.id);
    setForm({ name: category.name, slug: category.slug, description: category.description ?? '', type: category.type, isActive: category.isActive });
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const body = editingId
        ? { name: form.name.trim(), ...(form.slug.trim() && { newSlug: form.slug.trim() }), description: form.description.trim(), type: form.type, isActive: form.isActive }
        : { name: form.name.trim(), ...(form.slug.trim() && { slug: form.slug.trim() }), description: form.description.trim(), type: form.type, isActive: form.isActive };
      const response = await fetch(editingId ? `/api/admin/categories/${encodeURIComponent(editingId)}` : '/api/admin/categories', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as Payload<{ id: string }>;
      if (!response.ok) throw new Error(payload.details || payload.error || 'Could not save category.');
      await loadCategories();
      setNotice(editingId ? 'Category updated.' : 'Category created.');
      setEditingId(null);
      setForm(blankForm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save category.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(category: Category) {
    if (category.productCount > 0) {
      setError(`“${category.name}” still has ${category.productCount} product(s). Reassign those products before deleting this category.`);
      return;
    }
    if (!window.confirm(`Delete category “${category.name}”? This cannot be undone.`)) return;
    setBusyId(category.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: 'DELETE' });
      const payload = (await response.json()) as Payload<unknown>;
      if (!response.ok) throw new Error(payload.error || 'Could not delete category.');
      await loadCategories();
      setNotice('Category deleted.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete category.');
    } finally {
      setBusyId(null);
    }
  }

  const filtered = categories.filter((category) => `${category.name} ${category.slug}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link href="/admin/products" className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-rose-700"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to products</Link>
      <header className="rounded-[28px] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-6 shadow-sm sm:p-8"><p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-rose-500">Store management</p><h1 className="text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">Categories</h1><p className="mt-2 text-sm text-stone-600">Organize the handmade catalogue and control which categories are available.</p></header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="overflow-hidden rounded-[26px] border border-stone-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold text-stone-900">All categories</h2><p className="text-sm text-stone-500">{categories.length} total</p></div><div className="flex gap-2"><input aria-label="Search categories" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or slug" className={`${inputClass} min-w-0 sm:w-56`} /><button type="button" onClick={() => { setLoading(true); setError(null); void loadCategories().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load categories.')).finally(() => setLoading(false)); }} disabled={loading} aria-label="Refresh categories" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /></button></div></div>
          {error && <div role="alert" className="m-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</div>}
          {notice && <p role="status" className="m-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}
          {loading ? <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-stone-500"><Loader2 className="h-5 w-5 animate-spin text-rose-500" aria-hidden="true" />Loading categories…</div> : filtered.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">{categories.length ? 'No categories match your search.' : 'No categories yet.'}</p> : <div className="divide-y divide-stone-100">{filtered.map((category) => <article key={category.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-stone-900">{category.name}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${category.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'}`}>{category.isActive ? 'Active' : 'Inactive'}</span></div><p className="mt-1 text-xs text-stone-500">/{category.slug} · {category.type} · {category.productCount} products</p></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => startEdit(category)} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</button><button type="button" onClick={() => void handleDelete(category)} disabled={busyId === category.id || category.productCount > 0} title={category.productCount > 0 ? 'Reassign products before deleting' : 'Delete category'} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40">{busyId === category.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}Delete</button></div></article>)}</div>}
        </section>
        <form onSubmit={handleSubmit} className="h-fit space-y-4 rounded-[26px] border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="border-b border-stone-100 pb-4"><h2 className="font-semibold text-stone-900">{editingId ? 'Edit category' : 'Add category'}</h2><p className="mt-1 text-sm text-stone-500">The slug is generated from the name when left blank.</p></div>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Name</span><input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Slug</span><input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={inputClass} placeholder="handmade-bouquets" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Description</span><textarea rows={3} maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-stone-700">Type</span><select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as CategoryType })} className={inputClass}><option value="flowers">Flowers</option><option value="bouquets">Bouquets</option><option value="crafts">Crafts</option><option value="other">Other</option></select></label>
          <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-stone-700"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4 accent-rose-600" />Active in catalogue</label>
          <div className="flex gap-2">{editingId && <button type="button" onClick={() => { setEditingId(null); setForm(blankForm); }} className="min-h-10 flex-1 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-600">Cancel</button>}<button type="submit" disabled={saving} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : editingId ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}{saving ? 'Saving…' : editingId ? 'Save category' : 'Add category'}</button></div>
        </form>
      </div>
    </main>
  );
}
