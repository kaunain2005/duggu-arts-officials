'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  Flower2,
  Menu,
  MessageCircle,
  Package,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/contexts/CartContext';
import { ThemeSwitcher } from '@/components/theme-switcher';

const links = [{ href: '/products', label: 'Shop' }];

export default function StorefrontHeader() {
  const pathname = usePathname();
  const { user, profile, loading } = useAuth();
  const { items } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [claimRole, setClaimRole] = useState<string | null>(null);
  const [failedAvatarURL, setFailedAvatarURL] = useState<string | null>(null);
  const [showFloatingChat, setShowFloatingChat] = useState(false);
  const cartCount = items.reduce((count, item) => count + item.quantity, 0);
  const isAdmin =
    profile?.isAdmin === true ||
    profile?.role === 'admin' ||
    profile?.role === 'manager' ||
    claimRole === 'admin' ||
    claimRole === 'manager';
  const accountHref = isAdmin ? '/admin' : '/account';
  const accountLabel = isAdmin ? 'Admin dashboard' : 'My account';
  const avatarURL = profile?.photoURL || user?.photoURL || null;

  useEffect(() => {
    let active = true;
    if (!user) {
      setClaimRole(null);
      return;
    }
    user
      .getIdTokenResult(true)
      .then(({ claims }) => {
        if (active) setClaimRole(typeof claims.role === 'string' ? claims.role : null);
      })
      .catch(() => {
        if (active) setClaimRole(null);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    try {
      setShowFloatingChat(window.localStorage.getItem('duggu-chat-in-navbar') !== 'true');
    } catch {
      setShowFloatingChat(true);
    }
  }, []);

  function dismissFloatingChat() {
    try {
      window.localStorage.setItem('duggu-chat-in-navbar', 'true');
    } catch {
      // The button still moves the icon for this visit when storage is unavailable.
    }
    setShowFloatingChat(false);
  }

  return (
    <header className="border-border/80 bg-background/90 sticky top-0 z-40 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-3"
          aria-label="Duggu Arts home"
        >
          <span className="bg-primary text-primary-foreground relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[17px] shadow-[0_7px_20px_-9px_var(--primary)] transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
            <Flower2 className="h-[21px] w-[21px]" strokeWidth={1.7} aria-hidden="true" />
            <span className="border-background bg-brand-sage absolute -right-1 -top-1 h-3 w-3 rounded-full border-2" />
          </span>
          <span className="min-w-0">
            <span className="text-foreground block truncate font-serif text-[19px] font-semibold leading-5 tracking-tight">
              Duggu Arts
            </span>
            <span className="text-muted-foreground mt-0.5 block text-[9px] font-bold uppercase tracking-[0.19em]">
              Objects for keeping
            </span>
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="border-border/80 bg-card/60 absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full border p-1 md:flex"
        >
          {links.map((link) => {
            const active =
              link.href === '/products' ? pathname.startsWith('/products') : pathname === '/';
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${active ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeSwitcher />
          <button
            type="button"
            disabled
            aria-label="Chat support coming soon"
            title="Chat support coming soon"
            className="border-border bg-card/70 text-foreground inline-flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-full border opacity-80"
          >
            <MessageCircle className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <Link
            href="/cart"
            className="text-foreground hover:border-border hover:bg-card group relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-transparent transition"
            aria-label={`Shopping bag, ${cartCount} items`}
          >
            <ShoppingBag
              className="h-[18px] w-[18px] transition-transform group-hover:-rotate-6"
              aria-hidden="true"
            />
            {cartCount > 0 && (
              <span className="bg-primary text-primary-foreground absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold">
                {cartCount}
              </span>
            )}
          </Link>
          {loading ? (
            <span role="status" className="sr-only">
              Loading account
            </span>
          ) : user ? (
            <div className="hidden items-center gap-2 sm:flex">
              {isAdmin && (
                <Link
                  href="/admin/products"
                  className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-bold transition hover:brightness-95"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  <span>Manage products</span>
                </Link>
              )}
              <Link
                href={accountHref}
                className="border-border bg-card/60 text-foreground hover:border-primary/40 hover:text-primary inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition"
              >
                {avatarURL && failedAvatarURL !== avatarURL ? (
                  <Image
                    src={avatarURL}
                    alt=""
                    width={24}
                    height={24}
                    unoptimized
                    className="h-6 w-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarURL(avatarURL)}
                  />
                ) : (
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{accountLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <Link
              href="/login"
              className="bg-primary text-primary-foreground hidden h-10 items-center rounded-full px-4 text-xs font-bold transition hover:brightness-95 sm:inline-flex"
            >
              Sign in
            </Link>
          )}
          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="border-border bg-card/60 text-foreground hover:bg-card inline-flex h-10 w-10 items-center justify-center rounded-full border transition md:hidden"
          >
            {menuOpen ? (
              <X className="h-[18px] w-[18px]" />
            ) : (
              <Menu className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-border bg-background border-t px-4 py-3 md:hidden"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="text-foreground hover:bg-muted rounded-xl px-3 py-3 text-sm font-semibold transition"
              >
                {link.label}
              </Link>
            ))}
            <div className="border-border mt-1 flex items-center justify-between border-t px-3 pt-3">
              {user ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Link
                    onClick={() => setMenuOpen(false)}
                    href={accountHref}
                    className="text-primary text-sm font-bold"
                  >
                    {accountLabel}
                  </Link>
                  {isAdmin && (
                    <Link
                      onClick={() => setMenuOpen(false)}
                      href="/admin/products"
                      className="text-foreground text-sm font-semibold"
                    >
                      Manage products
                    </Link>
                  )}
                </div>
              ) : (
                <Link
                  onClick={() => setMenuOpen(false)}
                  href="/login"
                  className="text-primary text-sm font-bold"
                >
                  Sign in to your account
                </Link>
              )}
              <Link
                href="/contact"
                onClick={() => setMenuOpen(false)}
                className="text-muted-foreground text-xs font-semibold"
              >
                Need a hand?
              </Link>
            </div>
          </div>
        </nav>
      )}
      {showFloatingChat &&
        createPortal(
          <div className="fixed bottom-5 right-4 z-50 flex items-start gap-1.5 md:hidden">
            <button
              type="button"
              disabled
              aria-label="Chat support coming soon"
              title="Chat support coming soon"
              className="bg-primary text-primary-foreground inline-flex h-12 w-12 cursor-not-allowed items-center justify-center rounded-full opacity-90 shadow-[0_8px_28px_-10px_var(--primary)]"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={dismissFloatingChat}
              aria-label="Move chat icon to the navigation bar"
              title="Move to navigation bar"
              className="border-border bg-card text-foreground hover:text-primary inline-flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>,
          document.body
        )}
    </header>
  );
}
