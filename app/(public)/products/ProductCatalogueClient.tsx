'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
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
    <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-primary text-xs font-bold uppercase tracking-[0.22em]">
            Made with care
          </p>
          <h1 className="text-foreground mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Handmade flowers & gifts
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">
            Thoughtful handmade pieces for your favourite moments.
          </p>
        </div>
        <Link
          href="/cart"
          className="border-border text-foreground hover:border-primary/30 hover:text-primary inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Cart ({items.reduce((sum, item) => sum + item.quantity, 0)})
        </Link>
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
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const variant = product.variants[0];
            const image = product.images.find((item) => item.isPrimary) ?? product.images[0];
            return (
              <article
                key={product.id}
                className="border-border bg-card overflow-hidden rounded-[24px] border shadow-sm"
              >
                <Link href={`/products/${encodeURIComponent(product.slug)}`} className="block">
                  <div className="bg-secondary relative aspect-[4/3]">
                    {image?.url && (
                      <Image
                        src={image.url}
                        alt={image.alt || product.name}
                        fill
                        sizes="(max-width: 640px) 100vw, 50vw"
                        unoptimized
                        className="object-cover"
                      />
                    )}
                  </div>
                  <div className="p-4">
                    <h2 className="text-foreground font-semibold">{product.name}</h2>
                    <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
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
                    className="bg-primary text-primary-foreground m-4 mt-0 min-h-10 rounded-xl px-4 text-sm font-semibold hover:brightness-95"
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
