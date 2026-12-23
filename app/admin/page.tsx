import 'server-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Package, ShoppingBag, Tags } from 'lucide-react';
import { requireAdmin } from '@/lib/firebase/auth';

export const instant = false;
export default async function AdminPage() {
  try { await requireAdmin(); }
  catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') redirect('/login?redirect=%2Fadmin');
    if (error instanceof Error && error.message === 'FORBIDDEN') redirect('/');
    throw error;
  }
  const links = [
    { href: '/admin/orders', title: 'Orders', description: 'Review WhatsApp order requests and update progress and payment.', Icon: ShoppingBag },
    { href: '/admin/products', title: 'Products', description: 'Manage product details, variants, inventory, and images.', Icon: Package },
    { href: '/admin/categories', title: 'Categories', description: 'Manage catalogue categories and visibility.', Icon: Tags },
  ];
  return <main className="mx-auto w-full max-w-5xl space-y-7 px-4 py-10 sm:px-6"><header><p className="text-xs font-bold uppercase tracking-[0.22em] text-rose-500">Store management</p><h1 className="mt-2 text-3xl font-semibold text-stone-900">Admin dashboard</h1></header><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{links.map(({ href, title, description, Icon }) => <Link key={href} href={href} className="rounded-[24px] border border-stone-200 bg-white p-5 shadow-sm transition hover:border-rose-200 hover:shadow-md"><Icon className="h-6 w-6 text-rose-600" aria-hidden="true" /><h2 className="mt-4 font-semibold text-stone-900">{title}</h2><p className="mt-1 text-sm leading-6 text-stone-500">{description}</p></Link>)}</div></main>;
}
