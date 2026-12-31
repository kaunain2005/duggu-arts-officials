'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Check, Loader2, PackagePlus } from 'lucide-react';

interface CategoryOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface CategoryListResponse {
  data?: CategoryOption[];
  hasMore?: boolean;
  nextCursor?: string | null;
  error?: string;
}

interface ProductCreateResponse {
  data?: { id: string };
  error?: string;
  details?: string;
}

async function loadCategories(signal: AbortSignal): Promise<CategoryOption[]> {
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
    const payload = (await response.json()) as CategoryListResponse;
    if (!response.ok) throw new Error(payload.error || 'Could not load categories.');
    categories.push(...(payload.data ?? []));
    cursor = payload.hasMore ? (payload.nextCursor ?? null) : null;
    if (cursor && visited.has(cursor))
      throw new Error('The category list returned a repeated page cursor.');
    if (cursor) visited.add(cursor);
  } while (cursor);

  return categories.filter((category) => category.isActive);
}

export default function AdminProductCreateClient() {
  const router = useRouter();
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal)
      .then(setCategories)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setCategoriesError(cause instanceof Error ? cause.message : 'Could not load categories.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const formData = new FormData(event.currentTarget);
    const priceInRupees = Number(formData.get('basePrice'));
    const salePriceInput = String(formData.get('salePrice') ?? '').trim();
    const tags = String(formData.get('tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    const body = {
      name: String(formData.get('name') ?? '').trim(),
      slug: String(formData.get('slug') ?? '').trim() || undefined,
      description: String(formData.get('description') ?? '').trim(),
      shortDescription: String(formData.get('shortDescription') ?? '').trim() || undefined,
      categoryId: String(formData.get('categoryId') ?? ''),
      type: String(formData.get('type') ?? 'made_to_order'),
      status: String(formData.get('status') ?? 'draft'),
      basePrice: Math.round(priceInRupees * 100),
      ...(salePriceInput && { salePrice: Math.round(Number(salePriceInput) * 100) }),
      sku: String(formData.get('sku') ?? '').trim() || undefined,
      tags,
      isFeatured: formData.get('isFeatured') === 'on',
    };

    try {
      const response = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as ProductCreateResponse;
      if (!response.ok) {
        throw new Error(payload.details || payload.error || 'Could not create product.');
      }
      router.push('/admin/products');
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not create product. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-7 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link
        href="/admin/products"
        className="text-muted-foreground hover:text-primary inline-flex items-center gap-2 text-sm font-medium transition"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to products
      </Link>

      <header className="border-primary/15 from-primary/10 via-background to-secondary rounded-[28px] border bg-gradient-to-br p-6 shadow-sm sm:p-8">
        <p className="text-primary mb-2 text-xs font-bold uppercase tracking-[0.22em]">
          Store management
        </p>
        <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
          Add a product
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6 sm:text-base">
          Add the product details customers need to discover your handmade work.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div
            role="alert"
            className="border-destructive/20 bg-destructive/10 text-destructive flex items-start gap-2 rounded-2xl border p-4 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {categoriesError && (
          <div
            role="alert"
            className="border-brand-honey/30 bg-brand-honey/10 text-foreground flex items-start gap-2 rounded-2xl border p-4 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{categoriesError}</span>
          </div>
        )}

        <section className="border-border bg-card space-y-5 rounded-[26px] border p-5 shadow-sm sm:p-7">
          <div className="border-border flex items-start gap-3 border-b pb-4">
            <div className="bg-secondary text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
              <PackagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-foreground font-semibold">Product details</h2>
              <p className="text-muted-foreground mt-0.5 text-sm">
                Name, description, and catalogue placement.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Product name <span className="text-primary">*</span>
              </span>
              <input
                name="name"
                required
                maxLength={160}
                placeholder="e.g. Pink Garden Rose Bouquet"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Description <span className="text-primary">*</span>
              </span>
              <textarea
                name="description"
                required
                rows={5}
                maxLength={10000}
                placeholder="Describe how this piece is made and what makes it special."
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 w-full resize-y rounded-xl border px-3 py-2.5 text-sm leading-6 outline-none transition focus:ring-2"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Short description
              </span>
              <input
                name="shortDescription"
                maxLength={280}
                placeholder="A brief line for catalogue cards (optional)"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>

            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Category <span className="text-primary">*</span>
              </span>
              <select
                name="categoryId"
                required
                defaultValue=""
                disabled={categoriesLoading || categories.length === 0}
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 disabled:opacity-60"
              >
                <option value="" disabled>
                  {categoriesLoading ? 'Loading categories…' : 'Choose a category'}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {!categoriesLoading && !categoriesError && categories.length === 0 && (
                <span className="text-foreground mt-1 block text-xs">
                  Create an active category before adding a product.
                </span>
              )}
            </label>

            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Product type
              </span>
              <select
                name="type"
                defaultValue="made_to_order"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              >
                <option value="made_to_order">Made to order</option>
                <option value="tracked_inventory">Tracked inventory</option>
              </select>
              <span className="text-muted-foreground mt-1 block text-xs">
                Variants and stock can be added after product setup.
              </span>
            </label>

            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">SKU</span>
              <input
                name="sku"
                maxLength={100}
                placeholder="Optional product code"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>

            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">URL slug</span>
              <input
                name="slug"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                placeholder="Auto-generated from product name"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">Tags</span>
              <input
                name="tags"
                placeholder="roses, birthday, handmade (comma separated)"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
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
                Price (₹) <span className="text-primary">*</span>
              </span>
              <input
                name="basePrice"
                type="number"
                required
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Sale price (₹)
              </span>
              <input
                name="salePrice"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="Optional"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none transition focus:ring-2"
              />
            </label>

            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Publication status
              </span>
              <select
                name="status"
                defaultValue="draft"
                className="border-border bg-muted focus:border-ring focus:bg-card focus:ring-ring/20 h-11 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2"
              >
                <option value="draft">Save as draft</option>
                <option value="published">Publish product</option>
              </select>
            </label>

            <label className="border-border bg-muted flex min-h-11 items-center gap-3 rounded-xl border px-3">
              <input name="isFeatured" type="checkbox" className="accent-primary h-4 w-4" />
              <span className="text-foreground text-sm font-medium">Feature this product</span>
            </label>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            href="/admin/products"
            className="border-border text-muted-foreground hover:bg-muted inline-flex min-h-11 items-center justify-center rounded-xl border px-5 text-sm font-semibold transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || categoriesLoading || categories.length === 0}
            className="bg-primary text-primary-foreground focus:ring-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? 'Saving product…' : 'Create product'}
          </button>
        </div>
      </form>
    </main>
  );
}
