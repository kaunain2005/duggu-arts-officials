'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Check, Loader2, PackageCheck } from 'lucide-react';
import type { Product, ProductImage, ProductVariant } from '@/lib/types';
import AdminProductVariantsClient from './AdminProductVariantsClient';
import AdminProductImagesClient from './AdminProductImagesClient';

interface ProductDetail extends Product {
  variants: ProductVariant[];
  images: ProductImage[];
}

interface CategoryOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface ResponsePayload<T> {
  data?: T;
  error?: string;
  details?: string;
}

async function loadActiveCategories(signal: AbortSignal): Promise<CategoryOption[]> {
  const categories: CategoryOption[] = [];
  const visited = new Set<string>();
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({ limit: '100', sortBy: 'name', sortOrder: 'asc' });
    if (cursor) params.set('cursor', cursor);
    const response = await fetch(`/api/admin/categories?${params.toString()}`, {
      signal,
      cache: 'no-store',
    });
    const payload = (await response.json()) as ResponsePayload<CategoryOption[]> & {
      hasMore?: boolean;
      nextCursor?: string | null;
    };
    if (!response.ok || !payload.data)
      throw new Error(payload.error || 'Could not load categories.');
    categories.push(...payload.data);
    cursor = payload.hasMore ? (payload.nextCursor ?? null) : null;
    if (cursor && visited.has(cursor))
      throw new Error('The category list returned a repeated page cursor.');
    if (cursor) visited.add(cursor);
  } while (cursor);
  return categories.filter((category) => category.isActive);
}

export default function AdminProductEditClient({ productId }: { productId: string }) {
  const router = useRouter();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
        signal: controller.signal,
        cache: 'no-store',
      }).then(async (response) => {
        const payload = (await response.json()) as ResponsePayload<ProductDetail>;
        if (!response.ok || !payload.data)
          throw new Error(payload.error || 'Could not load this product.');
        return payload.data;
      }),
      loadActiveCategories(controller.signal),
    ])
      .then(([loadedProduct, loadedCategories]) => {
        setProduct(loadedProduct);
        setCategories(
          loadedCategories.some((category) => category.id === loadedProduct.categoryId)
            ? loadedCategories
            : [
                ...loadedCategories,
                {
                  id: loadedProduct.categoryId,
                  name: loadedProduct.categoryName || 'Current inactive category',
                  isActive: false,
                },
              ]
        );
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load product details.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [productId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !product) return;
    setSubmitting(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    const submittedCategoryId = String(formData.get('categoryId') ?? '');
    const submittedSku = String(formData.get('sku') ?? '').trim();
    const submittedSalePrice = String(formData.get('salePrice') ?? '').trim();
    const body = {
      name: String(formData.get('name') ?? '').trim(),
      slug: String(formData.get('slug') ?? '').trim(),
      description: String(formData.get('description') ?? '').trim(),
      shortDescription: String(formData.get('shortDescription') ?? '').trim(),
      ...(submittedCategoryId !== product.categoryId && { categoryId: submittedCategoryId }),
      type: String(formData.get('type') ?? 'made_to_order'),
      status: String(formData.get('status') ?? 'draft'),
      basePrice: Math.round(Number(formData.get('basePrice')) * 100),
      salePrice: submittedSalePrice
        ? Math.round(Number(submittedSalePrice) * 100)
        : product.salePrice,
      sku: submittedSku || product.sku,
      tags: String(formData.get('tags') ?? '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      isFeatured: formData.get('isFeatured') === 'on',
    };

    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as ResponsePayload<unknown>;
      if (!response.ok)
        throw new Error(payload.details || payload.error || 'Could not save product changes.');
      router.push('/admin/products');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save product changes.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !product) {
    return (
      <main
        className="text-muted-foreground mx-auto flex min-h-[50vh] max-w-5xl flex-col items-center justify-center gap-3 px-4 text-sm sm:px-6 lg:px-8"
        role={loading ? 'status' : undefined}
      >
        {loading ? (
          <>
            <Loader2 className="text-primary h-7 w-7 animate-spin" aria-hidden="true" />
            Loading product…
          </>
        ) : (
          <>
            <div
              role="alert"
              className="border-destructive/20 bg-destructive/10 text-destructive rounded-2xl border p-5"
            >
              {error || 'Product not found.'}
            </div>
            <Link href="/admin/products" className="text-primary font-semibold">
              Back to products
            </Link>
          </>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-7 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link
        href="/admin/products"
        className="text-muted-foreground hover:text-primary inline-flex items-center gap-2 text-sm font-medium transition"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to products
      </Link>
      <header className="border-primary/15 from-primary/10 via-background to-secondary rounded-[28px] border bg-gradient-to-br p-6 shadow-sm sm:p-8">
        <p className="text-primary mb-2 text-xs font-bold uppercase tracking-[0.22em]">
          Store management
        </p>
        <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
          Edit product
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Update details for <span className="text-foreground font-semibold">{product.name}</span>.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div
            role="alert"
            className="border-destructive/20 bg-destructive/10 text-destructive flex items-start gap-2 rounded-2xl border p-4 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <section className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7">
          <div className="border-border flex items-center gap-3 border-b pb-4">
            <div className="bg-secondary text-primary flex h-10 w-10 items-center justify-center rounded-2xl">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-foreground font-semibold">Product details</h2>
              <p className="text-muted-foreground text-sm">Core catalogue information.</p>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Product name
              </span>
              <input
                name="name"
                required
                defaultValue={product.name}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Description
              </span>
              <textarea
                name="description"
                required
                rows={5}
                defaultValue={product.description}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 w-full rounded-xl border px-3 py-2.5 text-sm leading-6 outline-none focus:ring-2"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Short description
              </span>
              <input
                name="shortDescription"
                defaultValue={product.shortDescription ?? ''}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">Category</span>
              <select
                name="categoryId"
                required
                defaultValue={product.categoryId}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Product type
              </span>
              <select
                name="type"
                defaultValue={product.type}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              >
                <option value="made_to_order">Made to order</option>
                <option value="tracked_inventory">Tracked inventory</option>
              </select>
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">SKU</span>
              <input
                name="sku"
                defaultValue={product.sku ?? ''}
                maxLength={100}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
              <span className="text-muted-foreground mt-1 block text-xs">
                Leave blank to keep the current SKU.
              </span>
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">URL slug</span>
              <input
                name="slug"
                defaultValue={product.slug}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">Tags</span>
              <input
                name="tags"
                defaultValue={product.tags.join(', ')}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
            </label>
          </div>
        </section>

        <section className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7">
          <div className="border-border border-b pb-4">
            <h2 className="text-foreground font-semibold">Pricing and publishing</h2>
            <p className="text-muted-foreground mt-0.5 text-sm">Prices are entered in rupees.</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Price (INR)
              </span>
              <input
                name="basePrice"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={(product.basePrice / 100).toFixed(2)}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Sale price (INR)
              </span>
              <input
                name="salePrice"
                type="number"
                min="0"
                step="0.01"
                defaultValue={
                  product.salePrice === undefined ? '' : (product.salePrice / 100).toFixed(2)
                }
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              />
              <span className="text-muted-foreground mt-1 block text-xs">
                Leave blank to keep the current sale price.
              </span>
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Publication status
              </span>
              <select
                name="status"
                defaultValue={product.status}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="border-border bg-muted flex min-h-11 items-center gap-3 rounded-xl border px-3">
              <input
                name="isFeatured"
                type="checkbox"
                defaultChecked={product.isFeatured}
                className="accent-primary h-4 w-4"
              />
              <span className="text-foreground text-sm font-medium">Feature this product</span>
            </label>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            href="/admin/products"
            className="border-border text-muted-foreground hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-xl border px-5 text-sm font-semibold"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="bg-primary text-primary-foreground focus:ring-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? 'Saving changes…' : 'Save changes'}
          </button>
        </div>
      </form>
      <AdminProductVariantsClient productId={productId} />
      <AdminProductImagesClient productId={productId} categoryId={product.categoryId} />
    </main>
  );
}
