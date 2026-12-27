create table public.robotics_hub_sessions (
 id uuid primary key,
 version uuid not null,
 payload jsonb,
 updated_at timestamptz not null default now()
);
alter table public.robotics_hub_sessions enable row level security;
revoke all on public.robotics_hub_sessions from public, anon, authenticated;
grant select,insert,update on public.robotics_hub_sessions to anon;
create policy hub_server_only on public.robotics_hub_sessions for all to anon
using ((select encode(sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-brain-relay','UTF8')),'hex'))='1e5b94ce2f5bd14ebb43bf8b0ce3acf8fd507446c4020957b75c36acdee437cd')
with check ((select encode(sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-brain-relay','UTF8')),'hex'))='1e5b94ce2f5bd14ebb43bf8b0ce3acf8fd507446c4020957b75c36acdee437cd');
notify pgrst,'reload schema';
