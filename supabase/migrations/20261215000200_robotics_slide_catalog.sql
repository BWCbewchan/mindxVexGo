create table public.robotics_slide_catalog (
 slug text primary key, folder text not null, title text not null, pages integer not null, ticket text not null unique
);
alter table public.robotics_slide_catalog enable row level security;
revoke all on public.robotics_slide_catalog from public,anon,authenticated;
grant select on public.robotics_slide_catalog to anon,authenticated;
create policy published_slides on public.robotics_slide_catalog for select to anon,authenticated using(true);