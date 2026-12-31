'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  Flower2,
  LayoutDashboard,
  Package,
  Plus,
  ShoppingBag,
  Tags,
  UserRound,
} from 'lucide-react';
import { ThemeSwitcher } from '@/components/theme-switcher';

const links = [
  { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/admin/products', label: 'Products', Icon: Package },
  { href: '/admin/categories', label: 'Categories', Icon: Tags },
  { href: '/admin/orders', label: 'Orders', Icon: ShoppingBag },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-[calc(100vh-76px)] flex-col">
      <header className="border-border bg-background/90 sticky top-[76px] z-30 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="bg-primary text-primary-foreground flex h-10 w-10 items-center justify-center rounded-2xl shadow-sm">
              <Flower2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="text-foreground block font-serif text-base font-semibold">
                Duggu Arts
              </span>
              <span className="text-muted-foreground block text-[9px] font-bold uppercase tracking-[0.18em]">
                Studio desk
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/admin"
              className="border-border bg-card text-foreground hover:border-primary/40 hover:text-primary hidden min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition sm:inline-flex"
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" /> Dashboard
            </Link>
            <Link
              href="/admin/products"
              className="bg-primary text-primary-foreground hidden min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition hover:brightness-95 sm:inline-flex"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" /> Manage products
            </Link>
            <Link
              href="/admin/products/new"
              aria-label="Add product"
              title="Add product"
              className="border-border bg-card text-foreground hover:border-primary/40 hover:text-primary inline-flex h-9 w-9 items-center justify-center rounded-full border transition"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Link>
            <ThemeSwitcher />
            <Link
              href="/account/profile"
              className="border-border bg-card text-foreground hover:border-primary/40 hover:text-primary hidden min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition sm:inline-flex"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Profile
            </Link>
            <Link
              href="/"
              aria-label="Return to store"
              title="Return to store"
              className="text-muted-foreground hover:text-primary hidden h-9 w-9 items-center justify-center rounded-full transition sm:inline-flex"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col md:flex-row">
        <aside className="border-border bg-card/70 border-b p-3 md:w-60 md:shrink-0 md:border-b-0 md:border-r md:p-5">
          <p className="text-muted-foreground hidden px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.18em] md:block">
            Store management
          </p>
          <nav
            aria-label="Admin sidebar"
            className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
          >
            {links.map(({ href, label, Icon }) => {
              const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors ${active ? 'bg-primary/10 text-primary ring-primary/10 ring-1 ring-inset' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
            <Link
              href="/admin/products/new"
              className="border-border text-foreground hover:border-primary/40 hover:text-primary inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl border border-dashed px-3 text-sm font-semibold transition md:mt-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add product
            </Link>
          </nav>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
