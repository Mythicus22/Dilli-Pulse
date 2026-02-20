import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Citizens can view all /citizen routes without logging in
  if (pathname === '/citizen' || pathname.startsWith('/citizen/')) {
    return NextResponse.next();
  }

  // Authorities MUST be authenticated to access any /authority route
  if (pathname === '/authority' || pathname.startsWith('/authority/')) {
    const token = request.cookies.get('authorityToken')?.value;
    if (!token) {
      const signInUrl = new URL('/auth/authority/sign-in', request.url);
      signInUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(signInUrl);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/authority/:path*', '/citizen/:path*', '/authority', '/citizen'],
};
