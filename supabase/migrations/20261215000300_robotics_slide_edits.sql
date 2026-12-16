alter table public.robotics_slide_catalog add column revision integer not null default 0;
create table public.robotics_slide_edits(slug text primary key references public.robotics_slide_catalog(slug), content jsonb not null);
alter table public.robotics_slide_edits enable row level security;
revoke all on public.robotics_slide_edits from public,anon,authenticated;
create function public.robotics_slide_current(target text) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('revision',c.revision,'content',e.content) from public.robotics_slide_catalog c left join public.robotics_slide_edits e using(slug) where slug=target
$$;
create function public.robotics_slide_commit(target text, expected integer, draft jsonb) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if draft is null or octet_length(draft::text)>4000000 or jsonb_typeof(draft->'pages') is distinct from 'array' or jsonb_array_length(draft->'pages') not between 1 and 200 or jsonb_typeof(draft->'title') is distinct from 'string' or length(trim(draft->>'title')) not between 1 and 150 then raise exception 'Invalid deck';end if;
 if exists(select from jsonb_array_elements(draft->'pages') p where jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items')>500) then raise exception 'Invalid slide';end if;
 update public.robotics_slide_catalog set revision=revision+1,pages=jsonb_array_length(draft->'pages'),title=draft->>'title' where slug=target and revision=expected;
 if not found then return false;end if;
 insert into public.robotics_slide_edits values(target,draft) on conflict(slug) do update set content=excluded.content;
 return true;
end $$;
revoke all on function public.robotics_slide_current(text), public.robotics_slide_commit(text,integer,jsonb) from public;
grant execute on function public.robotics_slide_current(text), public.robotics_slide_commit(text,integer,jsonb) to anon,authenticated;