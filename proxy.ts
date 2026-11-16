import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { authCookieOptions } from '@/lib/supabase/cookies';
import { appForPath, LAST_APP_COOKIE } from '@/lib/app-routing';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  // Validate with Supabase Auth and persist any refreshed cookies before a
  // Server Component performs its own authoritative identity check.
  await supabase.auth.getUser();
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  // Remember which app (expenses or insurance agent) was used last, for after login
  const app = appForPath(request.nextUrl.pathname);
  if (app && request.cookies.get(LAST_APP_COOKIE)?.value !== app)
    response.cookies.set(LAST_APP_COOKIE, app, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true, secure: request.nextUrl.protocol === 'https:' });
  return response;
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/expenses/:path*',
    '/leads/:path*',
    '/follow-ups/:path*',
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
  ],
};
