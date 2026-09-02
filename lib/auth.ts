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
  if (error || !user) redirect('/login');
  const metadataName = user.user_metadata?.full_name;
  const profile =
    typeof metadataName === 'string' && metadataName.trim()
      ? { id: user.id, full_name: metadataName.trim() }
      : null;
  return { supabase, user, profile };
}
