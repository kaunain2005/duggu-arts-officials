'use client';
// src/app/(customer)/CustomerContent.tsx
import { ReactNode, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import Link from 'next/link';
import { LayoutDashboard } from 'lucide-react';

function buildUserAreaHTML(
  user: ReturnType<typeof import('@/hooks/useAuth').useAuth>['user'],
  profile: ReturnType<typeof import('@/hooks/useAuth').useAuth>['profile']
): string {
  const displayName = profile?.displayName || user?.displayName || 'User';
  const email = profile?.email || user?.email || '';
  const photoURL = profile?.photoURL || user?.photoURL || null;
  const initial = (displayName || email || 'U')[0].toUpperCase();

  return `
    <div class="flex items-center gap-3 px-3 py-2">
      <div class="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10">
        ${photoURL ? `<img data-profile-avatar src="${photoURL}" alt="" class="h-full w-full rounded-full object-cover" loading="lazy" referrerpolicy="no-referrer" />` : ''}
        <span data-profile-avatar-fallback class="text-primary font-medium ${photoURL ? 'hidden' : ''}">${initial}</span>
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-sm font-medium text-foreground truncate">${displayName}</p>
        <p class="text-xs text-muted-foreground truncate">${email}</p>
      </div>
    </div>
  `;
}

function attachAvatarFallback(container: HTMLElement | null) {
  const image = container?.querySelector<HTMLImageElement>('[data-profile-avatar]');
  const fallback = container?.querySelector<HTMLElement>('[data-profile-avatar-fallback]');
  if (!image || !fallback) return;

  image.addEventListener(
    'error',
    () => {
      image.remove();
      fallback.classList.remove('hidden');
    },
    { once: true }
  );
}

function buildSkeletonHTML(): string {
  return `
    <div class="animate-pulse w-8 h-8 rounded-full bg-muted" aria-hidden="true" />
    <div class="flex-1 min-w-0">
      <div class="animate-pulse h-4 w-24 bg-muted rounded" />
      <div class="animate-pulse h-3 w-32 bg-muted rounded mt-1" />
    </div>
  `;
}

export function CustomerContent({
  children,
  mobileMenuOpen,
}: {
  children: ReactNode;
  mobileMenuOpen: boolean;
}) {
  const { user, profile, logout, loading } = useAuth();

  // Update the auth-dependent user area in the desktop sidebar
  useEffect(() => {
    const userArea = document.getElementById('auth-user-area');
    const logoutBtn = document.getElementById('auth-logout-btn');

    if (!userArea || !logoutBtn) return;

    if (loading) {
      userArea.innerHTML = buildSkeletonHTML();
      logoutBtn.classList.add('hidden');
      return;
    }

    if (!user) {
      userArea.innerHTML = buildSkeletonHTML();
      logoutBtn.classList.add('hidden');
      return;
    }

    // User is authenticated - render profile with Firebase Auth fallback
    userArea.innerHTML = buildUserAreaHTML(user, profile);
    attachAvatarFallback(userArea);
    logoutBtn.classList.remove('hidden');
  }, [loading, user, profile]);

  // Update the mobile auth user area
  useEffect(() => {
    const mobileUserArea = document.getElementById('mobile-auth-user-area');
    const mobileLogoutBtn = document.getElementById('mobile-auth-logout-btn');

    if (!mobileUserArea || !mobileLogoutBtn) return;

    if (loading) {
      mobileUserArea.innerHTML = `
        <div class="animate-pulse w-8 h-8 rounded-full bg-muted" aria-hidden="true" />
        <div class="flex-1 min-w-0">
          <div class="animate-pulse h-4 w-24 bg-muted rounded" />
          <div class="animate-pulse h-3 w-32 bg-muted rounded mt-1" />
        </div>
      `;
      mobileLogoutBtn.classList.add('hidden');
      return;
    }

    if (!user) {
      mobileUserArea.innerHTML = `
        <div class="animate-pulse w-8 h-8 rounded-full bg-muted" aria-hidden="true" />
        <div class="flex-1 min-w-0">
          <div class="animate-pulse h-4 w-24 bg-muted rounded" />
          <div class="animate-pulse h-3 w-32 bg-muted rounded mt-1" />
        </div>
      `;
      mobileLogoutBtn.classList.add('hidden');
      return;
    }

    // User is authenticated - render profile with Firebase Auth fallback
    const displayName = profile?.displayName || user?.displayName || 'User';
    const email = profile?.email || user?.email || '';
    const photoURL = profile?.photoURL || user?.photoURL || null;
    const initial = (displayName || email || 'U')[0].toUpperCase();

    mobileUserArea.innerHTML = `
      <div class="flex items-center gap-3 px-3 py-2">
        <div class="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10">
          ${photoURL ? `<img data-profile-avatar src="${photoURL}" alt="" class="h-full w-full rounded-full object-cover" loading="lazy" referrerpolicy="no-referrer" />` : ''}
          <span data-profile-avatar-fallback class="text-primary font-medium ${photoURL ? 'hidden' : ''}">${initial}</span>
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium text-foreground truncate">${profile?.displayName || user?.displayName || 'User'}</p>
          <p class="text-xs text-muted-foreground truncate">${user?.email}</p>
        </div>
      </div>
    `;
    attachAvatarFallback(mobileUserArea);
    mobileLogoutBtn.classList.remove('hidden');
  }, [loading, user, profile, mobileMenuOpen]);

  // Attach logout handlers
  useEffect(() => {
    const logoutBtn = document.getElementById('auth-logout-btn');
    const mobileLogoutBtn = document.getElementById('mobile-auth-logout-btn');

    if (logoutBtn) {
      logoutBtn.onclick = logout;
    }
    if (mobileLogoutBtn) {
      mobileLogoutBtn.onclick = logout;
    }
  }, [logout, loading, user]);

  // Render the content area based on auth state
  if (loading) {
    return (
      <div
        className="flex min-h-[400px] items-center justify-center"
        role="status"
        aria-label="Loading account"
      >
        <div className="flex flex-col items-center gap-3">
          <div
            className="border-primary h-8 w-8 animate-spin rounded-full border-4 border-t-transparent"
            aria-hidden="true"
          />
          <span className="text-muted-foreground">Loading your account...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[400px] items-center justify-center px-2 py-8">
        <div className="border-border bg-card mx-auto max-w-md rounded-[28px] border p-7 text-center shadow-sm sm:p-9">
          <div className="bg-secondary text-primary mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
            <LayoutDashboard className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-foreground mb-2 font-serif text-2xl font-medium">Please sign in</h1>
          <p className="text-muted-foreground mb-6">
            Access your account dashboard, orders, and settings.
          </p>
          <Link
            href="/login?redirect=/account"
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full px-6 py-3 font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2"
          >
            Sign in to your account
          </Link>
        </div>
      </div>
    );
  }

  // Authenticated content
  return <>{children}</>;
}
