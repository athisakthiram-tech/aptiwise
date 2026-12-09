import { type EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { siteUrl } from '@/lib/site';

const allowedDestinations = new Set(['/dashboard', '/expenses', '/reset-password']);
const allowedOtpTypes = new Set<EmailOtpType>([
  'email',
  'email_change',
  'invite',
  'magiclink',
  'recovery',
  'signup',
]);

const fragmentBridge = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Confirming your AptiWise account</title>
  </head>
  <body>
    <main><p>Confirming your AptiWise account…</p></main>
    <script>
      (() => {
        const parameters = new URLSearchParams(window.location.hash.slice(1));
        const accessToken = parameters.get('access_token');
        const refreshToken = parameters.get('refresh_token');
        const flowType = parameters.get('type');
        history.replaceState(null, '', window.location.pathname + window.location.search);

        if (!accessToken || !refreshToken) {
          window.location.replace('/login?error=confirmation');
          return;
        }

        fetch('/auth/confirm', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken, refreshToken, flowType }),
        })
          .then((response) => {
            window.location.replace(
              response.ok && flowType === 'recovery'
                ? '/reset-password'
                : response.ok
                  ? (['/dashboard', '/expenses'].includes(new URLSearchParams(window.location.search).get('next')) ? new URLSearchParams(window.location.search).get('next') : '/dashboard')
                  : '/login?error=confirmation',
            );
          })
          .catch(() => window.location.replace('/login?error=confirmation'));
      })();
    </script>
  </body>
</html>`;

const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; style-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function privateRedirect(destination: URL) {
  const response = NextResponse.redirect(destination);
  Object.entries(privateHeaders).forEach(([name, value]) =>
    response.headers.set(name, value),
  );
  return response;
}

export async function GET(request: NextRequest) {
  const redirectOrigin =
    process.env.NODE_ENV === 'production' ? siteUrl : new URL(request.url).origin;
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const requestedType = request.nextUrl.searchParams.get('type');
  const type =
    requestedType && allowedOtpTypes.has(requestedType as EmailOtpType)
      ? (requestedType as EmailOtpType)
      : null;
  const code = request.nextUrl.searchParams.get('code');
  const requestedNext = request.nextUrl.searchParams.get('next');
  const next =
    requestedNext && allowedDestinations.has(requestedNext)
      ? requestedNext
      : type === 'recovery'
        ? '/reset-password'
        : '/dashboard';
  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return privateRedirect(new URL(next, redirectOrigin));
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) return privateRedirect(new URL(next, redirectOrigin));
  } else if (!tokenHash && !code) {
    return new NextResponse(fragmentBridge, {
      headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const errorCode = next === '/reset-password' ? 'recovery' : 'confirmation';
  return privateRedirect(
    new URL(`/login?error=${errorCode}`, redirectOrigin),
  );
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin !== new URL(siteUrl).origin)
    return NextResponse.json(
      { error: 'invalid_confirmation' },
      { status: 403, headers: privateHeaders },
    );

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_confirmation' },
      { status: 400, headers: privateHeaders },
    );
  }

  const { accessToken, refreshToken } = (payload ?? {}) as Record<
    string,
    unknown
  >;
  if (
    typeof accessToken !== 'string' ||
    typeof refreshToken !== 'string' ||
    accessToken.length < 20 ||
    accessToken.length > 8192 ||
    refreshToken.length < 20 ||
    refreshToken.length > 4096
  )
    return NextResponse.json(
      { error: 'invalid_confirmation' },
      { status: 400, headers: privateHeaders },
    );

  const supabase = await createClient();
  const { error: sessionError } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (sessionError)
    return NextResponse.json(
      { error: 'invalid_confirmation' },
      { status: 401, headers: privateHeaders },
    );

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'invalid_confirmation' },
      { status: 401, headers: privateHeaders },
    );
  }

  return NextResponse.json({ confirmed: true }, { headers: privateHeaders });
}
