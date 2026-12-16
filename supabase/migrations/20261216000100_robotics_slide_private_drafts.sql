-- Private Slide Studio drafts. Public lesson catalog is not changed.
create table public.robotics_slide_drafts (
  id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck jsonb not null,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id),
  constraint robotics_slide_drafts_shape check (
    jsonb_typeof(deck) = 'object'
    and deck ? 'title' and jsonb_typeof(deck->'title') = 'string'
    and length(deck->>'title') between 1 and 180
    and case when jsonb_typeof(deck->'pages') = 'array'
      then jsonb_array_length(deck->'pages') between 1 and 150 else false end
    and octet_length(deck::text) <= 12000000
  )
);
create index robotics_slide_drafts_recent on public.robotics_slide_drafts (owner_id, updated_at desc);
alter table public.robotics_slide_drafts enable row level security;
revoke all on table public.robotics_slide_drafts from public, anon, authenticated;
grant select, insert (id, deck), update (deck, revision, updated_at) on public.robotics_slide_drafts to authenticated;
create policy robotics_slide_drafts_read on public.robotics_slide_drafts for select to authenticated
  using ((select auth.uid()) = owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
create policy robotics_slide_drafts_create on public.robotics_slide_drafts for insert to authenticated
  with check ((select auth.uid()) = owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
create policy robotics_slide_drafts_update on public.robotics_slide_drafts for update to authenticated
  using ((select auth.uid()) = owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false)
  with check ((select auth.uid()) = owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
