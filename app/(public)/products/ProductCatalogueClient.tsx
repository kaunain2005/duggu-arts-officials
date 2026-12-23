'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';

interface StoreProduct { id: string; slug: string; name: string; description: string; basePrice: number; variants: Array<{ id: string; name: string; price: number; salePrice?: number }>; images: Array<{ url: string; alt?: string; isPrimary: boolean }>; }

export default function ProductCatalogueClient() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { addItem, items } = useCart();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/products?limit=50&sortBy=name&sortOrder=asc', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(payload.error || 'Could not load products.'); setProducts(payload.data ?? []); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load products.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  return <main className="mx-auto w-full max-w-6xl space-y-7 px-4 py-10 sm:px-6 lg:px-8"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.22em] text-rose-500">Made with care</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">Handmade flowers & gifts</h1><p className="mt-2 text-sm text-stone-600">Thoughtful handmade pieces for your favourite moments.</p></div><Link href="/cart" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-700 hover:border-rose-200 hover:text-rose-700"><ShoppingBag className="h-4 w-4" aria-hidden="true" />Cart ({items.reduce((sum, item) => sum + item.quantity, 0)})</Link></header>{error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}{loading ? <p role="status" className="py-12 text-center text-sm text-stone-500">Loading handmade products…</p> : products.length === 0 ? <p className="rounded-2xl bg-stone-50 p-10 text-center text-sm text-stone-500">New handmade pieces are on the way.</p> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => { const variant = product.variants[0]; const image = product.images.find((item) => item.isPrimary) ?? product.images[0]; return <article key={product.id} className="overflow-hidden rounded-[24px] border border-stone-200 bg-white shadow-sm"><Link href={`/products/${encodeURIComponent(product.slug)}`} className="block"><div className="relative aspect-[4/3] bg-rose-50">{image?.url && <Image src={image.url} alt={image.alt || product.name} fill sizes="(max-width: 640px) 100vw, 50vw" unoptimized className="object-cover" />}</div><div className="p-4"><h2 className="font-semibold text-stone-900">{product.name}</h2><p className="mt-1 line-clamp-2 text-sm text-stone-500">{product.description}</p><p className="mt-3 text-sm font-semibold text-stone-800">₹{((variant?.salePrice ?? variant?.price ?? product.basePrice) / 100).toFixed(2)}</p></div></Link>{variant && <button type="button" onClick={() => addItem({ productId: product.id, variantId: variant.id, productName: product.name, productSlug: product.slug, variantName: variant.name, unitPrice: variant.salePrice ?? variant.price, imageUrl: image?.url })} className="m-4 mt-0 min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700">Add to cart</button>}</article>; })}</div>}</main>;
}
