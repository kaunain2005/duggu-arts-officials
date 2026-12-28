import 'server-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Package, Plus, ShoppingBag, Tags } from 'lucide-react';
import { requireAdmin } from '@/lib/firebase/auth';

export const instant = false;
export default async function AdminPage() {
  await connection();
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED')
      redirect('/login?redirect=%2Fadmin');
    if (error instanceof Error && error.message === 'FORBIDDEN') redirect('/');
    throw error;
  }
  const links = [
    {
      href: '/admin/orders',
      title: 'Orders',
      description: 'Review WhatsApp order requests and update progress and payment.',
      Icon: ShoppingBag,
    },
    {
      href: '/admin/products',
      title: 'Products',
      description: 'Manage product details, variants, inventory, and images.',
      Icon: Package,
    },
    {
      href: '/admin/categories',
      title: 'Categories',
      description: 'Manage catalogue categories and visibility.',
      Icon: Tags,
    },
  ];
  return (
    <main className="mx-auto w-full max-w-5xl space-y-7 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-primary text-xs font-bold uppercase tracking-[0.22em]">
            Store management
          </p>
          <h1 className="text-foreground mt-2 text-3xl font-semibold">Admin dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/products"
            className="border-border bg-card text-foreground hover:border-primary/40 inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition"
          >
            <Package className="text-primary h-4 w-4" aria-hidden="true" /> Manage products
          </Link>
          <Link
            href="/admin/products/new"
            className="bg-primary text-primary-foreground inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold transition hover:brightness-95"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add product
          </Link>
        </div>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(({ href, title, description, Icon }) => (
          <Link
            key={href}
            href={href}
            className="border-border bg-card hover:border-primary/30 rounded-[24px] border p-5 shadow-sm transition hover:shadow-md"
          >
            <Icon className="text-primary h-6 w-6" aria-hidden="true" />
            <h2 className="text-foreground mt-4 font-semibold">{title}</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-6">{description}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
