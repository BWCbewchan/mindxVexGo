-- Gate the legacy Slide Studio catalog and RPCs behind a server-assigned editor role.
-- Applies only to Slide Studio; no lesson rows or draft contents are changed.
create schema if not exists robotics_slide_internal;
revoke all on schema robotics_slide_internal from public, anon, authenticated;

create function robotics_slide_internal.editor_allowed() returns boolean
language sql stable set search_path='' as $body$
 select (select auth.uid()) is not null
   and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)
   and coalesce((select auth.jwt()->'app_metadata'->>'slide_studio_role')='editor',false)
$body$;
revoke all on function robotics_slide_internal.editor_allowed() from public, anon, authenticated;

drop policy published_slides on public.robotics_slide_catalog;
revoke all on public.robotics_slide_catalog from public, anon;
create policy slide_catalog_editors on public.robotics_slide_catalog for select to authenticated
 using ((select auth.uid()) is not null
   and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)
   and coalesce((select auth.jwt()->'app_metadata'->>'slide_studio_role')='editor',false));
create policy slide_private_editor_required on public.robotics_slide_drafts as restrictive for all to authenticated
 using (coalesce((select auth.jwt()->'app_metadata'->>'slide_studio_role')='editor',false))
 with check (coalesce((select auth.jwt()->'app_metadata'->>'slide_studio_role')='editor',false));

alter function public.robotics_slide_read(text) set schema robotics_slide_internal;
alter function public.robotics_slide_fill(text,text) set schema robotics_slide_internal;
alter function public.robotics_slide_current(text) set schema robotics_slide_internal;
alter function public.robotics_slide_commit(text,integer,jsonb) set schema robotics_slide_internal;

revoke all on all functions in schema robotics_slide_internal from public, anon, authenticated;

create function public.robotics_slide_read(ticket text) returns text
language plpgsql stable security definer set search_path='' as $body$
begin
 if not robotics_slide_internal.editor_allowed() then raise insufficient_privilege using message='Slide Studio login required'; end if;
 return robotics_slide_internal.robotics_slide_read(ticket);
end $body$;
create function public.robotics_slide_fill(ticket text, body text) returns boolean
language plpgsql security definer set search_path='' as $body$
begin
 if not robotics_slide_internal.editor_allowed() then raise insufficient_privilege using message='Slide Studio login required'; end if;
 return robotics_slide_internal.robotics_slide_fill(ticket,body);
end $body$;
create function public.robotics_slide_current(target text) returns jsonb
language plpgsql stable security definer set search_path='' as $body$
begin
 if not robotics_slide_internal.editor_allowed() then raise insufficient_privilege using message='Slide Studio login required'; end if;
 return robotics_slide_internal.robotics_slide_current(target);
end $body$;
create function public.robotics_slide_commit(target text, expected integer, draft jsonb) returns boolean
language plpgsql security definer set search_path='' as $body$
begin
 if not robotics_slide_internal.editor_allowed() then raise insufficient_privilege using message='Slide Studio login required'; end if;
 return robotics_slide_internal.robotics_slide_commit(target,expected,draft);
end $body$;
revoke all on function public.robotics_slide_read(text),public.robotics_slide_fill(text,text),public.robotics_slide_current(text),public.robotics_slide_commit(text,integer,jsonb) from public, anon;
grant execute on function public.robotics_slide_read(text),public.robotics_slide_fill(text,text),public.robotics_slide_current(text),public.robotics_slide_commit(text,integer,jsonb) to authenticated;
