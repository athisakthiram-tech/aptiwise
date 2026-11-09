import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';
import { createClient } from '@/lib/supabase/server';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = { title: 'Create Account', robots: { index: false, follow: false } };

export default async function SignupPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/40 sm:p-9"><div className="mb-7 flex items-center gap-3"><BrandMark /><span className="text-xl font-semibold text-slate-950">AptiWise</span></div><h1 className="text-2xl font-semibold text-slate-950">Create your advisor account</h1><p className="mt-2 text-sm text-slate-500">Start organizing leads and follow-ups securely.</p><AuthForm initialMode="signup" /><p className="mt-6 text-center text-xs text-slate-400">Your account data is private to you.</p></section></main>;
}
