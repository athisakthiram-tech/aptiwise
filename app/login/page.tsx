import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { afterLogin, EXPENSES_HOME, LAST_APP_COOKIE, safeNext } from '@/lib/app-routing';
import { AuthForm } from '@/components/auth-form';
import { createClient } from '@/lib/supabase/server';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = {
  title: 'Login',
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const next = safeNext(params.next);
  if (user) redirect(afterLogin(next, (await cookies()).get(LAST_APP_COOKIE)?.value));
  // aptiwise.org is the insurance app, so a plain /login or /signup is for agents; only /expenses links show the expense wording.
  const agent = next !== EXPENSES_HOME;
  const notice =
    params.reset === 'success'
      ? 'Password updated. Sign in with your new password.'
      : undefined;
  const errorNotice =
    params.error === 'recovery'
      ? 'That recovery link is invalid or has expired. Request a new one.'
      : params.error === 'confirmation'
        ? 'That confirmation link is invalid or has expired.'
        : undefined;
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 sm:p-9">
        <div className="mb-7 flex items-center gap-3">
          <BrandMark />
          <span className="text-xl font-semibold text-slate-950">AptiWise</span>
        </div>
        <h1 className="text-2xl font-semibold text-slate-950">
          {agent ? 'Your advisor workspace' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {agent ? 'Securely manage your leads and follow-ups.' : 'Log in to your expense chat and insurance tools.'}
        </p>
        {errorNotice ? (
          <p
            className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
            role="alert"
          >
            {errorNotice}
          </p>
        ) : null}
        <AuthForm notice={notice} next={next} />
        <p className="mt-6 text-center text-xs text-slate-400">
          Your account data is private to you.
        </p>
      </section>
    </main>
  );
}
