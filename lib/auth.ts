import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireAdvisor() {
  const supabase = await createClient();
  // This is the single authoritative identity check for the request. getUser()
  // validates the token with Supabase Auth before its ID is used by RLS queries.
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect('/login?next=/dashboard');
  const metadataName = user.user_metadata?.full_name;
  const profile =
    typeof metadataName === 'string' && metadataName.trim()
      ? { id: user.id, full_name: metadataName.trim() }
      : null;
  return { supabase, user, profile };
}

/** Any logged-in user (the expense tracker). */
export async function requireUser(next: '/expenses' | '/dashboard' = '/expenses') {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${next}`);
  const metadataName = user.user_metadata?.full_name;
  const name = typeof metadataName === 'string' ? metadataName.trim() : '';
  return { supabase, user, name };
}
