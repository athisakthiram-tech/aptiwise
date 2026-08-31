import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireAdvisor() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect('/login');
  const { data: profile } = await supabase.from('profiles').select('id, full_name, created_at').eq('id', user.id).maybeSingle();
  return { supabase, user, profile };
}
