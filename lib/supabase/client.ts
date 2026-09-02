import { createBrowserClient } from '@supabase/ssr';
import { getSupabaseEnv } from './env';
import { authCookieOptions } from './cookies';

export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient(url, publishableKey, {
    cookieOptions: authCookieOptions,
  });
}
