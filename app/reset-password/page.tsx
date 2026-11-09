import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ResetPasswordForm } from '@/components/reset-password-form';
import { createClient } from '@/lib/supabase/server';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = {
  title: 'Choose New Password',
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect('/login?error=recovery');
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 sm:p-9">
        <div className="mb-7 flex items-center gap-3">
          <BrandMark />
          <span className="text-xl font-semibold text-slate-950">AptiWise</span>
        </div>
        <h1 className="text-2xl font-semibold text-slate-950">
          Choose a new password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Use at least 8 characters. After updating, sign in again on your
          devices.
        </p>
        <ResetPasswordForm />
      </section>
    </main>
  );
}
