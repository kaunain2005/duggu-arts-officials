// src/app/(customer)/layout.tsx
'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LogOut,
  LayoutDashboard,
  User,
  Package,
  Heart,
  Settings,
  Menu,
  X,
  Flower2,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils/formatting';
import { CustomerContent } from './CustomerContent';
import { ThemeSwitcher } from '@/components/theme-switcher';

const navigation = [
  { name: 'Dashboard', href: '/account', icon: LayoutDashboard },
  { name: 'Profile', href: '/account/profile', icon: User },
  { name: 'Addresses', href: '/account/addresses', icon: Settings },
  { name: 'Orders', href: '/account/orders', icon: Package },
  { name: 'Wishlist', href: '/account/wishlist', icon: Heart },
];

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Always render the exact same DOM structure for Instant Navigation
  // No conditional rendering that changes the component tree
  return (
    <div className="bg-background min-h-screen">
      {/* Desktop sidebar - ALWAYS rendered for Instant Navigation */}
      <aside className="border-border bg-card/95 fixed inset-y-0 left-0 z-30 hidden w-[17rem] flex-col border-r shadow-[12px_0_42px_-36px_var(--foreground)] backdrop-blur-xl md:flex">
        <div className="flex h-full flex-col">
          {/* Header */}
          <div className="border-border flex-shrink-0 border-b p-5">
            <Link
              href="/"
              className="group inline-flex items-center gap-3"
              aria-label="Duggu Arts home"
            >
              <span className="bg-primary text-primary-foreground flex h-11 w-11 items-center justify-center rounded-2xl shadow-sm transition-transform duration-200 group-hover:-rotate-6">
                <Flower2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="text-foreground block font-serif text-xl font-semibold">
                  Duggu Arts
                </span>
                <span className="text-muted-foreground mt-0.5 block text-[9px] font-bold uppercase tracking-[0.18em]">
                  My account
                </span>
              </span>
            </Link>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Account navigation">
            {navigation.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'text-muted-foreground hover:bg-muted hover:text-foreground flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors',
                  pathname === item.href &&
                    'bg-primary/10 text-primary ring-primary/10 ring-1 ring-inset'
                )}
                aria-current={pathname === item.href ? 'page' : undefined}
              >
                <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>{item.name}</span>
              </Link>
            ))}
          </nav>

          {/* Footer with Theme Switcher and User Area */}
          <div className="border-border flex flex-shrink-0 flex-col gap-3 border-t p-4">
            {/* Theme Switcher */}
            <div className="flex items-center justify-between gap-3 px-2 py-1">
              <span className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
                Theme
              </span>
              <ThemeSwitcher />
            </div>

            {/* Auth-dependent user area - rendered by CustomerContent */}
            <div
              id="auth-user-area"
              className="border-border bg-background flex min-h-[68px] items-center gap-3 rounded-2xl border px-1 py-2"
            >
              <div className="bg-muted h-8 w-8 animate-pulse rounded-full" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="bg-muted h-4 w-24 animate-pulse rounded" />
                <div className="bg-muted mt-1 h-3 w-32 animate-pulse rounded" />
              </div>
            </div>

            {/* Logout Button - Always visible when authenticated */}
            <button
              id="auth-logout-btn"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex hidden min-h-10 w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile menu button */}
      <button
        onClick={() => setMobileMenuOpen(true)}
        className="border-border bg-background/90 text-foreground fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-2xl border shadow-lg backdrop-blur md:hidden"
        aria-label="Open menu"
        aria-expanded={mobileMenuOpen}
        aria-controls="mobile-sidebar"
      >
        <Menu className="text-foreground h-6 w-6" />
      </button>

      {/* Mobile sidebar overlay */}
      {mobileMenuOpen && (
        <div
          id="mobile-sidebar"
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
        >
          <div
            className="bg-card border-border fixed inset-y-0 left-0 w-64 border-r shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-border flex items-center justify-between border-b p-4">
              <h2 className="text-foreground text-lg font-semibold">My Account</h2>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="hover:bg-muted text-muted-foreground rounded-lg p-2"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-2 p-4" aria-label="Mobile account navigation">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className="text-muted-foreground hover:text-foreground hover:bg-muted flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.name}</span>
                </Link>
              ))}
            </nav>
            {/* Mobile Theme Switcher */}
            <div className="border-border border-t px-4 py-4">
              <div className="mb-3 flex items-center gap-3">
                <span className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
                  Theme
                </span>
                <ThemeSwitcher />
              </div>
            </div>
            {/* Mobile User Area */}
            <div
              id="mobile-auth-user-area"
              className="border-border bg-background mx-4 mt-3 flex min-h-[68px] items-center gap-3 rounded-2xl border px-1 py-2"
            >
              <div className="bg-muted h-8 w-8 animate-pulse rounded-full" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="bg-muted h-4 w-24 animate-pulse rounded" />
                <div className="bg-muted mt-1 h-3 w-32 animate-pulse rounded" />
              </div>
            </div>
            {/* Mobile Logout Button */}
            <button
              id="mobile-auth-logout-btn"
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 mx-4 mb-4 flex hidden min-h-10 w-[calc(100%-2rem)] items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main content - ALWAYS rendered for Instant Navigation */}
      <main className="min-h-screen pt-16 md:ml-[17rem] md:pt-0" id="main-content" role="main">
        <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
          {/* CustomerContent handles all auth-dependent rendering */}
          <CustomerContent mobileMenuOpen={mobileMenuOpen}>{children}</CustomerContent>
        </div>
      </main>
    </div>
  );
}
