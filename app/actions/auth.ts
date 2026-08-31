'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
export type AuthState = { error?: string; success?: string };
const credentialsSchema = z.object({ email: z.email().max(254), password: z.string().min(8).max(128) });
const signupSchema = credentialsSchema.extend({ fullName: z.string().trim().min(2).max(100) });
export async function login(_state: AuthState, formData: FormData): Promise<AuthState> { const parsed = credentialsSchema.safeParse({ email: formData.get('email'), password: formData.get('password') }); if (!parsed.success) return { error: 'Enter a valid email and a password of at least 8 characters.' }; const supabase = await createClient(); const { error } = await supabase.auth.signInWithPassword(parsed.data); if (error) return { error: 'The email or password is incorrect.' }; redirect('/dashboard'); }
export async function signup(_state: AuthState, formData: FormData): Promise<AuthState> { const parsed = signupSchema.safeParse({ fullName: formData.get('fullName'), email: formData.get('email'), password: formData.get('password') }); if (!parsed.success) return { error: 'Enter your full name, a valid email, and a password of at least 8 characters.' }; const supabase = await createClient(); const { data, error } = await supabase.auth.signUp({ email: parsed.data.email, password: parsed.data.password, options: { data: { full_name: parsed.data.fullName } } }); if (error) return { error: error.message }; if (data.session) redirect('/dashboard'); return { success: 'Check your email to confirm your account, then sign in.' }; }
export async function logout() { const supabase = await createClient(); await supabase.auth.signOut(); redirect('/login'); }
