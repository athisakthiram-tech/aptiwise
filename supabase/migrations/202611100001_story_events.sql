-- Policy Story usage tracking.
-- One row per story action, so the owner can see which agents play stories, make videos and share them.
-- Stores no customer names, phone numbers or amounts: only the agent (when logged in), the action
-- and the story settings. Written only by the trusted server (/api/story/event) with the service role.

create table public.story_events (
  id bigint generated always as identity primary key,
  advisor_id uuid references auth.users(id) on delete cascade,
  event text not null check (event in ('played', 'video_made', 'shared', 'downloaded')),
  goal text check (goal in ('edu', 'marriage', 'retire', 'home', 'family')),
  lang text check (lang in ('ta', 'en')),
  voice text check (voice in ('off', 'male', 'female')),
  music text check (music in ('gentle', 'festive', 'file', 'off')),
  created_at timestamptz not null default now()
);

comment on table public.story_events is
  'Policy Story usage events. advisor_id is null for visitors who are not logged in. No customer data. Only trusted server roles may read or write.';

create index story_events_advisor_created_idx on public.story_events (advisor_id, created_at desc);
create index story_events_created_idx on public.story_events (created_at desc);

alter table public.story_events enable row level security;
-- No policies: advisors and anonymous visitors cannot read or write this table directly.
revoke all on table public.story_events from anon, authenticated;
