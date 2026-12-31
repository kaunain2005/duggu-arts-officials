'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Flower2, Heart, ShoppingBag, Sparkles } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';

interface PublicProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  shortDescription?: string;
  basePrice: number;
  type: 'made_to_order' | 'tracked_inventory';
  variants: Array<{
    id: string;
    name: string;
    price: number;
    salePrice?: number;
    availableStock?: number;
    leadTimeDays?: number;
  }>;
  images: Array<{ id: string; url: string; alt?: string; isPrimary: boolean }>;
}

export default function ProductDetailClient({ slug }: { slug: string }) {
  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [variantId, setVariantId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const { addItem } = useCart();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/products/${encodeURIComponent(slug)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        const payload = (await response.json()) as { data?: PublicProduct; error?: string };
        if (!response.ok || !payload.data) throw new Error(payload.error || 'Product not found.');
        setProduct(payload.data);
        setVariantId(payload.data.variants[0]?.id ?? '');
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load this product.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);

  if (loading)
    return (
      <main
        role="status"
        className="text-muted-foreground mx-auto max-w-5xl px-4 py-16 text-center text-sm"
      >
        Loading product…
      </main>
    );
  if (error || !product)
    return (
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-16 text-center">
        <p role="alert" className="text-primary text-sm">
          {error || 'Product not found.'}
        </p>
        <Link href="/products" className="text-primary font-semibold">
          Back to products
        </Link>
      </main>
    );
  const variant = product.variants.find((item) => item.id === variantId);
  const image = product.images.find((item) => item.isPrimary) ?? product.images[0];
  const price = variant?.salePrice ?? variant?.price ?? product.basePrice;
  const soldOut = product.type === 'tracked_inventory' && (variant?.availableStock ?? 0) < 1;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link
        href="/products"
        className="text-muted-foreground hover:text-primary inline-flex items-center gap-2 text-sm font-semibold transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All products
      </Link>
      <div className="grid gap-6 lg:grid-cols-[1.08fr_.92fr] lg:items-start lg:gap-10">
        <div className="border-border bg-secondary relative aspect-square overflow-hidden rounded-[30px] border shadow-sm">
          {image?.url && (
            <Image
              src={image.url}
              alt={image.alt || product.name}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              unoptimized
              className="object-cover"
            />
          )}
          {!image?.url && (
            <div className="text-primary/40 flex h-full items-center justify-center">
              <Flower2 className="h-24 w-24" strokeWidth={1} aria-hidden="true" />
            </div>
          )}
          <span className="border-border bg-background/90 text-foreground absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold shadow-sm backdrop-blur">
            <Sparkles className="text-primary h-3.5 w-3.5" aria-hidden="true" /> Made by hand
          </span>
        </div>
        <section className="border-border bg-card space-y-5 rounded-[30px] border p-5 shadow-sm sm:p-7 lg:sticky lg:top-28 lg:p-8">
          <div>
            <p className="text-primary text-xs font-bold uppercase tracking-[0.2em]">
              Handmade by Duggu Arts
            </p>
            <h1 className="text-foreground mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              {product.name}
            </h1>
            <p className="text-muted-foreground mt-3 text-base leading-7">
              {product.shortDescription || product.description}
            </p>
          </div>
          <p className="text-foreground text-2xl font-semibold">₹{(price / 100).toFixed(2)}</p>
          <span className="bg-accent text-accent-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
            {soldOut
              ? 'Currently unavailable'
              : product.type === 'made_to_order'
                ? 'Made to order'
                : 'Ready to send'}
          </span>
          {product.variants.length > 0 ? (
            <label className="block">
              <span className="text-foreground mb-1.5 block text-sm font-semibold">
                Choose an option
              </span>
              <select
                value={variantId}
                onChange={(event) => {
                  setVariantId(event.target.value);
                  setAdded(false);
                }}
                className="border-input bg-background h-12 w-full rounded-xl border px-3 text-sm transition-colors"
              >
                {product.variants.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                    {product.type === 'tracked_inventory' &&
                    typeof option.availableStock === 'number'
                      ? ` · ${option.availableStock} available`
                      : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="bg-brand-honey/10 text-foreground rounded-xl p-3 text-sm">
              This item is not available to order right now.
            </p>
          )}
          {variant?.leadTimeDays && (
            <p className="text-muted-foreground text-sm">
              Estimated making time: {variant.leadTimeDays} days.
            </p>
          )}
          <button
            type="button"
            disabled={!variant || soldOut}
            onClick={() => {
              if (!variant) return;
              addItem({
                productId: product.id,
                variantId: variant.id,
                productName: product.name,
                productSlug: product.slug,
                variantName: variant.name,
                unitPrice: variant.salePrice ?? variant.price,
                imageUrl: image?.url,
              });
              setAdded(true);
            }}
            className="bg-primary text-primary-foreground inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold shadow-sm transition hover:-translate-y-0.5 hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            {soldOut ? 'Out of stock' : added ? 'Added to cart' : 'Add to cart'}
          </button>
          {added && (
            <Link href="/cart" className="text-primary block text-center text-sm font-semibold">
              View cart and continue
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
