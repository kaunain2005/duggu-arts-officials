'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Flower2, ShoppingBag } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';

interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  basePrice: number;
  variants: Array<{ id: string; name: string; price: number; salePrice?: number }>;
  images: Array<{ url: string; alt?: string; isPrimary: boolean }>;
}

export default function ProductCatalogueClient() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { addItem, items } = useCart();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/products?limit=50&sortBy=name&sortOrder=asc', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Could not load products.');
        setProducts(payload.data ?? []);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Could not load products.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <header className="border-border bg-card relative isolate overflow-hidden rounded-[30px] border px-6 py-8 shadow-sm sm:px-9 sm:py-10">
        <div
          aria-hidden="true"
          className="bg-primary/10 absolute -right-12 -top-16 -z-10 h-64 w-64 rounded-full blur-3xl"
        />
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-primary inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em]">
              <Flower2 className="h-4 w-4" aria-hidden="true" /> Made with care
            </p>
            <h1 className="text-foreground mt-3 font-serif text-4xl font-medium tracking-tight sm:text-5xl">
              Handmade flowers & gifts
            </h1>
            <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-6 sm:text-base">
              Thoughtful handmade pieces for your favourite moments, shaped one petal at a time.
            </p>
          </div>
          <Link
            href="/cart"
            className="border-border bg-background text-foreground hover:border-primary/40 hover:text-primary inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Cart ({items.reduce((sum, item) => sum + item.quantity, 0)})
          </Link>
        </div>
      </header>
      {error && (
        <p role="alert" className="bg-secondary text-primary-foreground rounded-xl p-4 text-sm">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status" className="text-muted-foreground py-12 text-center text-sm">
          Loading handmade products…
        </p>
      ) : products.length === 0 ? (
        <p className="bg-muted text-muted-foreground rounded-2xl p-10 text-center text-sm">
          New handmade pieces are on the way.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {products.map((product) => {
            const variant = product.variants[0];
            const image = product.images.find((item) => item.isPrimary) ?? product.images[0];
            return (
              <article
                key={product.id}
                className="border-border bg-card group overflow-hidden rounded-[26px] border shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                <Link href={`/products/${encodeURIComponent(product.slug)}`} className="block">
                  <div className="bg-secondary relative aspect-[4/3] overflow-hidden">
                    {image?.url && (
                      <Image
                        src={image.url}
                        alt={image.alt || product.name}
                        fill
                        sizes="(max-width: 640px) 100vw, 50vw"
                        unoptimized
                        className="object-cover transition duration-500 group-hover:scale-[1.035]"
                      />
                    )}
                    {!image?.url && (
                      <div className="text-primary/40 flex h-full items-center justify-center">
                        <Flower2 className="h-16 w-16" strokeWidth={1} aria-hidden="true" />
                      </div>
                    )}
                    <span className="border-border/70 bg-background/85 text-foreground absolute left-3 top-3 rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] backdrop-blur">
                      Handmade
                    </span>
                  </div>
                  <div className="p-4 sm:p-5">
                    <h2 className="text-foreground font-serif text-lg font-semibold">
                      {product.name}
                    </h2>
                    <p className="text-muted-foreground mt-1.5 line-clamp-2 min-h-10 text-sm leading-5">
                      {product.description}
                    </p>
                    <p className="text-foreground mt-3 text-sm font-semibold">
                      ₹
                      {((variant?.salePrice ?? variant?.price ?? product.basePrice) / 100).toFixed(
                        2
                      )}
                    </p>
                  </div>
                </Link>
                {variant && (
                  <button
                    type="button"
                    onClick={() =>
                      addItem({
                        productId: product.id,
                        variantId: variant.id,
                        productName: product.name,
                        productSlug: product.slug,
                        variantName: variant.name,
                        unitPrice: variant.salePrice ?? variant.price,
                        imageUrl: image?.url,
                      })
                    }
                    className="bg-primary text-primary-foreground mx-4 mb-4 inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold transition hover:brightness-95 sm:mx-5 sm:mb-5"
                  >
                    Add to cart
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
