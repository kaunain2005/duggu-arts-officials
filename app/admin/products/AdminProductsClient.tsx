'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Product, ProductImage, ProductVariant } from '@/lib/types';
import { formatPrice } from '@/lib/utils/formatting';

interface CategoryOption {
  id: string;
  name: string;
}

interface ProductDetail extends Product {
  variants: ProductVariant[];
  images: ProductImage[];
}

interface ApiListResponse<T> {
  data?: T[];
  hasMore?: boolean;
  nextCursor?: string | null;
  error?: string;
}

const PAGE_SIZE = 12;

async function fetchAllPages<T>(endpoint: string, signal: AbortSignal): Promise<T[]> {
  const records: T[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;

  do {
    const url = new URL(endpoint, window.location.origin);
    url.searchParams.set('limit', '100');
    url.searchParams.set('sortBy', 'name');
    url.searchParams.set('sortOrder', 'asc');
    if (cursor) url.searchParams.set('cursor', cursor);

    const response = await fetch(url, { signal, cache: 'no-store' });
    const payload = (await response.json()) as ApiListResponse<T>;
    if (!response.ok) throw new Error(payload.error || 'Could not load the catalogue.');

    records.push(...(payload.data ?? []));
    cursor = payload.hasMore ? payload.nextCursor ?? null : null;
    if (cursor && cursors.has(cursor)) throw new Error('The catalogue returned a repeated page cursor.');
    if (cursor) cursors.add(cursor);
  } while (cursor);

  return records;
}

function getAvailableStock(variants: ProductVariant[]): number {
  return variants.reduce((total, variant) => {
    if (variant.isActive === false) return total;
    return total + Math.max(0, (variant.stock ?? 0) - (variant.reservedStock ?? 0));
  }, 0);
}

function statusClass(status: Product['status']): string {
  if (status === 'published') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'archived') return 'border-stone-200 bg-stone-100 text-stone-600';
  return 'border-amber-200 bg-amber-50 text-amber-700';
}

function ProductStock({ product, detail }: { product: Product; detail?: ProductDetail }) {
  if (product.type !== 'tracked_inventory') {
    return <span className="text-sm text-stone-500">Made to order</span>;
  }
  if (!detail) return <span className="text-sm text-stone-400">Loading stock…</span>;

  const stock = getAvailableStock(detail.variants ?? []);
  const lowStockAt = Math.min(...detail.variants.filter((variant) => variant.isActive !== false).map((variant) => variant.lowStockThreshold ?? 5));
  const isLow = detail.variants.length > 0 && stock <= (Number.isFinite(lowStockAt) ? lowStockAt : 5);

  return (
    <span className={isLow ? 'text-sm font-medium text-amber-700' : 'text-sm text-stone-600'}>
      {stock} available{isLow ? ' · Low' : ''}
    </span>
  );
}

function ProductPhoto({ image, name }: { image?: ProductImage; name: string }) {
  if (!image?.url) {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-rose-100 bg-rose-50 text-rose-300">
        <ImageIcon className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-stone-100 bg-stone-50">
      <Image src={image.url} alt={image.alt || name} fill sizes="56px" className="object-cover" unoptimized />
    </div>
  );
}

function ProductActions({ productId, onDelete, deleting }: { productId: string; onDelete: (productId: string) => void; deleting: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <Link
        href={`/admin/products/${encodeURIComponent(productId)}/edit`}
        aria-label="Edit product"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-600 transition hover:border-rose-200 hover:text-rose-700"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        Edit
      </Link>
      <button
        type="button"
        onClick={() => onDelete(productId)}
        disabled={deleting}
        title="Delete product"
        aria-label="Delete product"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-700 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60"
      >
        {deleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function AdminProductsClient() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [details, setDetails] = useState<Record<string, ProductDetail>>({});
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  async function handleDeleteProduct(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product || !window.confirm(`Delete “${product.name}”? This cannot be undone. Products with orders, inventory, or referenced images may be protected by the server.`)) return;
    setDeletingProductId(productId);
    setActionNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, { method: 'DELETE' });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not delete this product.');
      setActionNotice(`“${product.name}” was deleted.`);
      setReload((value) => value + 1);
    } catch (cause) {
      setActionNotice(cause instanceof Error ? cause.message : 'Could not delete this product.');
    } finally {
      setDeletingProductId(null);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    setCategoryLoading(true);
    setCategoryError(null);
    fetchAllPages<CategoryOption>('/api/admin/categories', controller.signal)
      .then(setCategories)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setCategoryError(cause instanceof Error ? cause.message : 'Could not load categories.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoryLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (categoryId) params.set('categoryId', categoryId);
    if (status) params.set('status', status);
    setLoading(true);
    setError(null);
    setPage(1);

    fetchAllPages<Product>(`/api/admin/products?${params.toString()}`, controller.signal)
      .then((items) => {
        setProducts(items);
        setDetails({});
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setProducts([]);
          setError(cause instanceof Error ? cause.message : 'Could not load products.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [categoryId, status, reload]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      product.name.toLocaleLowerCase().includes(query) || (product.sku ?? '').toLocaleLowerCase().includes(query)
    );
  }, [products, search]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleProducts = useMemo(
    () => filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredProducts, currentPage]
  );
  const visibleProductIds = visibleProducts.map((product) => product.id).join('|');

  useEffect(() => {
    const ids = visibleProductIds ? visibleProductIds.split('|') : [];
    if (ids.length === 0) {
      setDetailsLoading(false);
      return;
    }

    const controller = new AbortController();
    setDetailsLoading(true);
    Promise.all(ids.map(async (id) => {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      const payload = (await response.json()) as { data?: ProductDetail; error?: string };
      if (!response.ok || !payload.data) throw new Error(payload.error || 'Could not load product details.');
      return [id, payload.data] as const;
    }))
      .then((entries) => setDetails((previous) => ({ ...previous, ...Object.fromEntries(entries) })))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load product details.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailsLoading(false);
      });

    return () => controller.abort();
  }, [visibleProductIds, reload]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const categoryNameById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );
  const publishedCount = products.filter((product) => product.status === 'published').length;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-rose-700">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Admin dashboard
      </Link>

      <section className="overflow-hidden rounded-[28px] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-rose-500">Store management</p>
            <h1 className="text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">Product catalogue</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-base">
              Keep your handmade collection, pricing, and availability in one place.
            </p>
          </div>
          <Link
            href="/admin/products/new"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Catalogue summary">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Products</p>
          <p className="mt-1 text-2xl font-semibold text-stone-900">{loading ? '—' : products.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Published</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">{loading ? '—' : publishedCount}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Current view</p>
          <p className="mt-1 text-2xl font-semibold text-rose-700">{loading ? '—' : filteredProducts.length}</p>
        </div>
      </section>

      <section className="rounded-[26px] border border-stone-200 bg-white shadow-sm">
        <div className="border-b border-stone-100 p-4 sm:p-5">
          <div className="grid gap-3 lg:grid-cols-[minmax(16rem,1fr)_14rem_12rem_auto] lg:items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">Search products</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search by name or SKU"
                  className="h-11 w-full rounded-xl border border-stone-200 bg-stone-50 pl-10 pr-3 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-rose-300 focus:bg-white focus:ring-2 focus:ring-rose-100"
                />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">Category</span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={categoryLoading}
                className="h-11 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm text-stone-800 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100 disabled:opacity-60"
              >
                <option value="">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">Publication</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="h-11 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm text-stone-800 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
              >
                <option value="">All statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-600 transition hover:border-rose-200 hover:text-rose-700 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
          {categoryError && <p className="mt-3 text-sm text-amber-700">Category filters unavailable: {categoryError}</p>}
        </div>

        {error && !loading && (
          <div role="alert" className="m-4 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />{error}</span>
            <button type="button" onClick={() => setReload((value) => value + 1)} className="font-semibold underline underline-offset-2">Try again</button>
          </div>
        )}

        {actionNotice && <div role="status" className={`m-4 rounded-2xl border p-4 text-sm ${actionNotice.includes('was deleted') ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>{actionNotice}</div>}

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-sm text-stone-500" role="status">
            <Loader2 className="h-7 w-7 animate-spin text-rose-500" aria-hidden="true" />
            Loading your catalogue…
          </div>
        ) : !error && filteredProducts.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-400"><PackageCheck className="h-7 w-7" aria-hidden="true" /></div>
            <h2 className="text-lg font-semibold text-stone-900">{products.length === 0 ? 'No products yet' : 'No matching products'}</h2>
            <p className="mt-1 max-w-md text-sm leading-6 text-stone-500">
              {products.length === 0 ? 'Your catalogue is ready for its first handmade product.' : 'Try another name, SKU, category, or publication status.'}
            </p>
            {products.length === 0 && <Link href="/admin/products/new" className="mt-5 text-sm font-semibold text-rose-700 hover:text-rose-800">Add your first product</Link>}
          </div>
        ) : !error && (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] text-left">
                <thead className="bg-stone-50 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Product</th>
                    <th scope="col" className="px-4 py-3.5">Category</th>
                    <th scope="col" className="px-4 py-3.5">Price</th>
                    <th scope="col" className="px-4 py-3.5">Stock</th>
                    <th scope="col" className="px-4 py-3.5">Status</th>
                    <th scope="col" className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {visibleProducts.map((product) => {
                    const detail = details[product.id];
                    const image = detail?.images?.find((item) => item.isPrimary) ?? detail?.images?.[0];
                    return (
                      <tr key={product.id} className="transition hover:bg-rose-50/30">
                        <td className="px-5 py-4">
                          <div className="flex min-w-60 items-center gap-3">
                            <ProductPhoto image={image} name={product.name} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-stone-900">{product.name}</p>
                              <p className="mt-0.5 text-xs text-stone-500">SKU: {product.sku || '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-sm text-stone-600">{product.categoryName || categoryNameById.get(product.categoryId) || 'Uncategorised'}</td>
                        <td className="px-4 py-4 text-sm font-semibold text-stone-800">{formatPrice(product.salePrice ?? product.basePrice)}</td>
                        <td className="px-4 py-4"><ProductStock product={product} detail={detail} /></td>
                        <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusClass(product.status)}`}>{product.status}</span></td>
                        <td className="px-4 py-4"><div className="flex justify-end"><ProductActions productId={product.id} onDelete={handleDeleteProduct} deleting={deletingProductId === product.id} /></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-stone-100 md:hidden">
              {visibleProducts.map((product) => {
                const detail = details[product.id];
                const image = detail?.images?.find((item) => item.isPrimary) ?? detail?.images?.[0];
                return (
                  <article key={product.id} className="space-y-4 p-4">
                    <div className="flex items-center gap-3">
                      <ProductPhoto image={image} name={product.name} />
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-semibold text-stone-900">{product.name}</h2>
                        <p className="mt-0.5 truncate text-xs text-stone-500">SKU: {product.sku || '—'}</p>
                        <p className="mt-1 text-xs text-stone-500">{product.categoryName || categoryNameById.get(product.categoryId) || 'Uncategorised'}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold capitalize ${statusClass(product.status)}`}>{product.status}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-stone-100 pt-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Price</p>
                        <p className="mt-0.5 text-sm font-semibold text-stone-800">{formatPrice(product.salePrice ?? product.basePrice)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Stock</p>
                        <ProductStock product={product} detail={detail} />
                      </div>
                      <ProductActions productId={product.id} onDelete={handleDeleteProduct} deleting={deletingProductId === product.id} />
                    </div>
                  </article>
                );
              })}
            </div>

            {detailsLoading && <p className="sr-only" role="status">Loading product photos and stock details</p>}
            <div className="flex flex-col gap-3 border-t border-stone-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs text-stone-500 sm:text-sm">
                Showing {filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length} products
              </p>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1} className="inline-flex h-9 items-center gap-1 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-600 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                </button>
                <span className="min-w-16 text-center text-xs font-medium text-stone-500">{currentPage} / {pageCount}</span>
                <button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage >= pageCount} className="inline-flex h-9 items-center gap-1 rounded-xl border border-stone-200 px-3 text-xs font-semibold text-stone-600 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40">
                  Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
