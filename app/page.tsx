import Link from 'next/link';
import { ArrowRight, Flower2, HeartHandshake, ShoppingBag } from 'lucide-react';

export const metadata = { title: 'Handmade Flowers & Gifts', description: 'Handmade flowers, bouquets, and thoughtful gifts from Duggu Arts Official.' };
export const instant = false;

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-10 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:px-8 lg:py-24">
      <section className="max-w-2xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-rose-100 bg-rose-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-rose-700"><Flower2 className="h-4 w-4" aria-hidden="true" />Handmade with care</p>
        <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-6xl">Little handmade joys for the moments that matter.</h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-stone-600">Explore handmade flowers, bouquets, and thoughtful gifts made by Duggu Arts Official.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/products" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700">Explore the collection<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          <Link href="/cart" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-5 text-sm font-semibold text-stone-700 hover:border-rose-200 hover:text-rose-700"><ShoppingBag className="h-4 w-4" aria-hidden="true" />View cart</Link>
        </div>
      </section>
      <aside className="w-full max-w-sm rounded-[28px] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-7 shadow-sm lg:ml-auto">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-rose-600 shadow-sm"><HeartHandshake className="h-6 w-6" aria-hidden="true" /></div>
        <h2 className="mt-5 text-xl font-semibold text-stone-900">A personal way to order</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">Choose your handmade pieces, share your delivery details, then send your order request to us on WhatsApp. We’ll confirm the details with you.</p>
        <p className="mt-4 text-xs font-medium leading-5 text-stone-500">Payment stays unpaid until the store confirms it with you.</p>
      </aside>
    </main>
  );
}
