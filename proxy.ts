import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/api/') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
  ) {
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');
    let requestSource: string | null = origin;

    if (!requestSource && referer) {
      try {
        requestSource = new URL(referer).origin;
      } catch {
        requestSource = null;
      }
    }

    if (requestSource !== request.nextUrl.origin) {
      return NextResponse.json({ error: 'Cross-origin request denied' }, { status: 403 });
    }
  }

  const protectedPaths = ['/account', '/admin'];
  const isProtected = protectedPaths.some((path) => pathname.startsWith(path));

  if (isProtected) {
    const sessionCookie = request.cookies.get('session')?.value;

    if (!sessionCookie) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*', '/account/:path*', '/admin/:path*'],
};
