'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { afterLogin, LAST_APP_COOKIE } from '@/lib/app-routing';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { siteUrl } from '@/lib/site';

export type AuthState = {
  error?: string;
  success?: string;
  signupComplete?: boolean;
  submittedEmail?: string;
};

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(8).max(128),
});
const resetPasswordSchema = z
  .object({
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

function loginError(code?: string) {
  if (code === 'email_not_confirmed')
    return 'Confirm your email before signing in. Check your inbox for the confirmation message.';
  if (
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit'
  )
    return 'Too many sign-in attempts. Please wait a few minutes and try again.';
  if (code === 'invalid_credentials')
    return 'The email or password is incorrect.';
  return 'Sign in is temporarily unavailable. Please try again.';
}

export async function login(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { error: 'Enter a valid email and password.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: loginError(error.code) };
  redirect(afterLogin(formData.get('next'), (await cookies()).get(LAST_APP_COOKIE)?.value));
}

export async function signup(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success)
    return {
      error:
        'Enter your full name, a valid email, and a password of at least 8 characters.',
    };
  const destination = afterLogin(formData.get('next'), (await cookies()).get(LAST_APP_COOKIE)?.value);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: new URL(`/auth/confirm?next=${destination}`, siteUrl).toString(),
    },
  });
  if (error) {
    if (error.code === 'over_email_send_rate_limit')
      return {
        error: 'Please wait before requesting another confirmation email.',
      };
    return {
      error: 'Account creation is temporarily unavailable. Please try again.',
    };
  }
  if (data.session) redirect(destination);
  return {
    signupComplete: true,
    submittedEmail: parsed.data.email,
  };
}

export async function resendVerification(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = emailSchema.safeParse(formData.get('email'));
  if (!parsed.success) return { error: 'Enter a valid email address.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: parsed.data,
    options: {
      emailRedirectTo: new URL('/auth/confirm', siteUrl).toString(),
    },
  });

  if (
    error &&
    error.code !== 'over_email_send_rate_limit' &&
    error.code !== 'email_not_confirmed'
  ) {
    return {
      error: 'Verification email is temporarily unavailable. Please try again.',
    };
  }

  return {
    success:
      "If this email is awaiting verification, we've sent another verification link.",
  };
}

export async function requestPasswordReset(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = emailSchema.safeParse(formData.get('email'));
  if (!parsed.success) return { error: 'Enter a valid email address.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: new URL(
      '/auth/confirm?next=/reset-password',
      siteUrl,
    ).toString(),
  });
  if (error?.code === 'over_email_send_rate_limit')
    return {
      error: 'Please wait before requesting another password reset email.',
    };
  if (error)
    return {
      error: 'Password reset is temporarily unavailable. Please try again.',
    };
  return {
    success:
      'If an account exists for this email, a password reset message will arrive shortly.',
  };
}

export async function updatePassword(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message ?? 'Review both passwords.',
    };
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user)
    return {
      error: 'This recovery link is invalid or has expired. Request a new one.',
    };
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error?.code === 'weak_password')
    return { error: 'Choose a stronger password and try again.' };
  if (error)
    return {
      error: 'Your password could not be updated. Request a new recovery link.',
    };
  await supabase.auth.signOut({ scope: 'global' });
  redirect('/login?reset=success');
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
