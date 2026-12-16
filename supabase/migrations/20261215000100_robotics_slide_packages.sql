create table public.robotics_slide_packages (
 token_hash text primary key, payload text, created_at timestamptz not null default now()
);
alter table public.robotics_slide_packages enable row level security;
revoke all on public.robotics_slide_packages from public, anon, authenticated;
create function public.robotics_slide_read(ticket text) returns text language sql stable security definer set search_path='' as $$
 select payload from public.robotics_slide_packages where token_hash=encode(sha256(convert_to(ticket,'UTF8')),'hex')
$$;
create function public.robotics_slide_fill(ticket text, body text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.robotics_slide_packages set payload=body where token_hash=encode(sha256(convert_to(ticket,'UTF8')),'hex') and payload is null and length(body) between 1 and 8000000;
 return found;
end $$;
revoke all on function public.robotics_slide_read(text), public.robotics_slide_fill(text,text) from public;
grant execute on function public.robotics_slide_read(text), public.robotics_slide_fill(text,text) to anon,authenticated;