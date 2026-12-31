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
    cursor = payload.hasMore ? (payload.nextCursor ?? null) : null;
    if (cursor && cursors.has(cursor))
      throw new Error('The catalogue returned a repeated page cursor.');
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
  if (status === 'published') return 'border-accent-foreground/20 bg-accent text-accent-foreground';
  if (status === 'archived') return 'border-border bg-muted text-muted-foreground';
  return 'border-brand-honey/30 bg-brand-honey/10 text-foreground';
}

function ProductStock({ product, detail }: { product: Product; detail?: ProductDetail }) {
  if (product.type !== 'tracked_inventory') {
    return <span className="text-muted-foreground text-sm">Made to order</span>;
  }
  if (!detail) return <span className="text-muted-foreground text-sm">Loading stock…</span>;

  const stock = getAvailableStock(detail.variants ?? []);
  const lowStockAt = Math.min(
    ...detail.variants
      .filter((variant) => variant.isActive !== false)
      .map((variant) => variant.lowStockThreshold ?? 5)
  );
  const isLow =
    detail.variants.length > 0 && stock <= (Number.isFinite(lowStockAt) ? lowStockAt : 5);

  return (
    <span
      className={isLow ? 'text-foreground text-sm font-medium' : 'text-muted-foreground text-sm'}
    >
      {stock} available{isLow ? ' · Low' : ''}
    </span>
  );
}

function ProductPhoto({ image, name }: { image?: ProductImage; name: string }) {
  if (!image?.url) {
    return (
      <div className="bg-secondary border-primary/15 text-primary/70 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border">
        <ImageIcon className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="border-border bg-muted relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border">
      <Image
        src={image.url}
        alt={image.alt || name}
        fill
        sizes="56px"
        className="object-cover"
        unoptimized
      />
    </div>
  );
}

function ProductActions({
  productId,
  onDelete,
  deleting,
}: {
  productId: string;
  onDelete: (productId: string) => void;
  deleting: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Link
        href={`/admin/products/${encodeURIComponent(productId)}/edit`}
        aria-label="Edit product"
        className="border-border text-muted-foreground hover:border-primary/30 hover:text-primary inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition"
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
        className="border-primary/30 text-primary hover:bg-secondary inline-flex h-9 w-9 items-center justify-center rounded-xl border transition disabled:cursor-wait disabled:opacity-60"
      >
        {deleting ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        )}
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
    if (
      !product ||
      !window.confirm(
        `Delete “${product.name}”? This cannot be undone. Products with orders, inventory, or referenced images may be protected by the server.`
      )
    )
      return;
    setDeletingProductId(productId);
    setActionNotice(null);
    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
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
        if (!controller.signal.aborted)
          setCategoryError(cause instanceof Error ? cause.message : 'Could not load categories.');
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
    return products.filter(
      (product) =>
        product.name.toLocaleLowerCase().includes(query) ||
        (product.sku ?? '').toLocaleLowerCase().includes(query)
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
    Promise.all(
      ids.map(async (id) => {
        const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        const payload = (await response.json()) as { data?: ProductDetail; error?: string };
        if (!response.ok || !payload.data)
          throw new Error(payload.error || 'Could not load product details.');
        return [id, payload.data] as const;
      })
    )
      .then((entries) =>
        setDetails((previous) => ({ ...previous, ...Object.fromEntries(entries) }))
      )
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load product details.');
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
      <Link
        href="/admin"
        className="text-muted-foreground hover:text-primary inline-flex items-center gap-2 text-sm font-medium transition"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Admin dashboard
      </Link>

      <section className="border-primary/15 from-primary/10 via-background to-secondary overflow-hidden rounded-[28px] border bg-gradient-to-br p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-primary mb-2 text-xs font-bold uppercase tracking-[0.22em]">
              Store management
            </p>
            <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
              Product catalogue
            </h1>
            <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6 sm:text-base">
              Keep your handmade collection, pricing, and availability in one place.
            </p>
          </div>
          <Link
            href="/admin/products/new"
            className="bg-primary text-primary-foreground focus:ring-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold shadow-sm transition hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Catalogue summary">
        <div className="border-border bg-card rounded-2xl border p-4 shadow-sm">
          <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Products
          </p>
          <p className="text-foreground mt-1 text-2xl font-semibold">
            {loading ? '—' : products.length}
          </p>
        </div>
        <div className="border-border bg-card rounded-2xl border p-4 shadow-sm">
          <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Published
          </p>
          <p className="text-accent-foreground mt-1 text-2xl font-semibold">
            {loading ? '—' : publishedCount}
          </p>
        </div>
        <div className="border-border bg-card rounded-2xl border p-4 shadow-sm">
          <p className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            Current view
          </p>
          <p className="text-primary mt-1 text-2xl font-semibold">
            {loading ? '—' : filteredProducts.length}
          </p>
        </div>
      </section>

      <section className="border-border bg-card rounded-[26px] border shadow-sm">
        <div className="border-border border-b p-4 sm:p-5">
          <div className="grid gap-3 lg:grid-cols-[minmax(16rem,1fr)_14rem_12rem_auto] lg:items-end">
            <label className="block">
              <span className="text-muted-foreground mb-1.5 block text-xs font-semibold uppercase tracking-wide">
                Search products
              </span>
              <span className="relative block">
                <Search
                  className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name or SKU"
                  className="border-border bg-muted text-foreground placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border pl-10 pr-3 text-sm outline-none transition focus:ring-2"
                />
              </span>
            </label>
            <label className="block">
              <span className="text-muted-foreground mb-1.5 block text-xs font-semibold uppercase tracking-wide">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={categoryLoading}
                className="border-border bg-muted text-foreground focus:border-ring focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 disabled:opacity-60"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-muted-foreground mb-1.5 block text-xs font-semibold uppercase tracking-wide">
                Publication
              </span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="border-border bg-muted text-foreground focus:border-ring focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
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
              className="border-border text-muted-foreground hover:border-primary/30 hover:text-primary inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
          {categoryError && (
            <p className="text-foreground mt-3 text-sm">
              Category filters unavailable: {categoryError}
            </p>
          )}
        </div>

        {error && !loading && (
          <div
            role="alert"
            className="border-destructive/20 bg-destructive/10 text-destructive m-4 flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className={`m-4 rounded-2xl border p-4 text-sm ${actionNotice.includes('was deleted') ? 'border-accent-foreground/20 bg-accent text-accent-foreground' : 'border-destructive/20 bg-destructive/10 text-destructive'}`}
          >
            {actionNotice}
          </div>
        )}

        {loading ? (
          <div
            className="text-muted-foreground flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-sm"
            role="status"
          >
            <Loader2 className="text-primary h-7 w-7 animate-spin" aria-hidden="true" />
            Loading your catalogue…
          </div>
        ) : !error && filteredProducts.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="bg-secondary text-primary/70 mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
              <PackageCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-foreground text-lg font-semibold">
              {products.length === 0 ? 'No products yet' : 'No matching products'}
            </h2>
            <p className="text-muted-foreground mt-1 max-w-md text-sm leading-6">
              {products.length === 0
                ? 'Your catalogue is ready for its first handmade product.'
                : 'Try another name, SKU, category, or publication status.'}
            </p>
            {products.length === 0 && (
              <Link
                href="/admin/products/new"
                className="text-primary hover:text-primary-foreground mt-5 text-sm font-semibold"
              >
                Add your first product
              </Link>
            )}
          </div>
        ) : (
          !error && (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[860px] text-left">
                  <thead className="bg-muted text-muted-foreground text-[11px] font-bold uppercase tracking-wider">
                    <tr>
                      <th scope="col" className="px-5 py-3.5">
                        Product
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Price
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Stock
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {visibleProducts.map((product) => {
                      const detail = details[product.id];
                      const image =
                        detail?.images?.find((item) => item.isPrimary) ?? detail?.images?.[0];
                      return (
                        <tr key={product.id} className="hover:bg-secondary/30 transition">
                          <td className="px-5 py-4">
                            <div className="flex min-w-60 items-center gap-3">
                              <ProductPhoto image={image} name={product.name} />
                              <div className="min-w-0">
                                <p className="text-foreground truncate text-sm font-semibold">
                                  {product.name}
                                </p>
                                <p className="text-muted-foreground mt-0.5 text-xs">
                                  SKU: {product.sku || '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="text-muted-foreground px-4 py-4 text-sm">
                            {product.categoryName ||
                              categoryNameById.get(product.categoryId) ||
                              'Uncategorised'}
                          </td>
                          <td className="text-foreground px-4 py-4 text-sm font-semibold">
                            {formatPrice(product.salePrice ?? product.basePrice)}
                          </td>
                          <td className="px-4 py-4">
                            <ProductStock product={product} detail={detail} />
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusClass(product.status)}`}
                            >
                              {product.status}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex justify-end">
                              <ProductActions
                                productId={product.id}
                                onDelete={handleDeleteProduct}
                                deleting={deletingProductId === product.id}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="divide-border divide-y md:hidden">
                {visibleProducts.map((product) => {
                  const detail = details[product.id];
                  const image =
                    detail?.images?.find((item) => item.isPrimary) ?? detail?.images?.[0];
                  return (
                    <article key={product.id} className="space-y-4 p-4">
                      <div className="flex items-center gap-3">
                        <ProductPhoto image={image} name={product.name} />
                        <div className="min-w-0 flex-1">
                          <h2 className="text-foreground truncate text-sm font-semibold">
                            {product.name}
                          </h2>
                          <p className="text-muted-foreground mt-0.5 truncate text-xs">
                            SKU: {product.sku || '—'}
                          </p>
                          <p className="text-muted-foreground mt-1 text-xs">
                            {product.categoryName ||
                              categoryNameById.get(product.categoryId) ||
                              'Uncategorised'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold capitalize ${statusClass(product.status)}`}
                        >
                          {product.status}
                        </span>
                      </div>
                      <div className="border-border flex items-center justify-between gap-3 border-t pt-3">
                        <div>
                          <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                            Price
                          </p>
                          <p className="text-foreground mt-0.5 text-sm font-semibold">
                            {formatPrice(product.salePrice ?? product.basePrice)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                            Stock
                          </p>
                          <ProductStock product={product} detail={detail} />
                        </div>
                        <ProductActions
                          productId={product.id}
                          onDelete={handleDeleteProduct}
                          deleting={deletingProductId === product.id}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>

              {detailsLoading && (
                <p className="sr-only" role="status">
                  Loading product photos and stock details
                </p>
              )}
              <div className="border-border flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <p className="text-muted-foreground text-xs sm:text-sm">
                  Showing {filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} of{' '}
                  {filteredProducts.length} products
                </p>
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={currentPage <= 1}
                    className="border-border text-muted-foreground hover:bg-muted inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                  </button>
                  <span className="text-muted-foreground min-w-16 text-center text-xs font-medium">
                    {currentPage} / {pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                    disabled={currentPage >= pageCount}
                    className="border-border text-muted-foreground hover:bg-muted inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )
        )}
      </section>
    </main>
  );
}
