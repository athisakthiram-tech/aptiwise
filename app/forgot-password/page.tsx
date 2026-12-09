import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ForgotPasswordForm } from '@/components/forgot-password-form';
import { createClient } from '@/lib/supabase/server';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = {
  title: 'Forgot Password',
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 sm:p-9">
        <div className="mb-7 flex items-center gap-3">
          <BrandMark />
          <span className="text-xl font-semibold text-slate-950">AptiWise</span>
        </div>
        <h1 className="text-2xl font-semibold text-slate-950">
          Reset your password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Enter your account email and we’ll send a secure recovery link if the
          account exists.
        </p>
        <ForgotPasswordForm />
        <p className="mt-6 text-center text-sm text-slate-500">
          <Link
            className="font-medium text-teal-700 hover:underline"
            href="/login"
          >
            Back to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
