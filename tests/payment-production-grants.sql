-- Read-only grants/RLS verification; no customer/payment rows are returned.
select p.proname as function_name,
  not has_function_privilege('anon',p.oid,'EXECUTE') as anon_denied,
  not has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_denied,
  has_function_privilege('service_role',p.oid,'EXECUTE') as service_role_allowed,
  p.prosecdef as security_definer,
  p.proconfig as fixed_function_settings
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='apply_cashfree_webhook_event';

select c.relname as table_name,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as rls_forced,
  not has_table_privilege('anon',c.oid,'SELECT') as anon_read_denied,
  not has_table_privilege('authenticated',c.oid,'INSERT') as authenticated_insert_denied,
  not has_table_privilege('authenticated',c.oid,'UPDATE') as authenticated_update_denied,
  not has_table_privilege('authenticated',c.oid,'DELETE') as authenticated_delete_denied
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('subscriptions','payment_webhook_applications','payment_webhook_events','payment_subscription_attempts')
order by c.relname;
