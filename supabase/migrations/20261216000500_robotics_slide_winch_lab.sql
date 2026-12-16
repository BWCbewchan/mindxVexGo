-- Extend explicitly collaborative lessons to support the new winch lab.
create or replace function public.robotics_slide_guard_semib02() returns trigger
language plpgsql security definer set search_path='' as $$
declare p jsonb; i jsonb; k text; v integer;
begin
 if new.slug <> 'semib-02' then return new; end if;
 for p in select value from jsonb_array_elements(new.content->'pages') loop
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'bg','') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Invalid slide background'; end if;
  if p ? 'lab' and (
    jsonb_typeof(p->'lab') is distinct from 'object'
    or coalesce(p->'lab'->>'id','') !~ '^[123]$'
    or jsonb_typeof(p->'lab'->'solution') is distinct from 'boolean'
    or (p->'lab' ? 'challenge' and coalesce(p->'lab'->>'challenge','') not in ('semib02-corner','semib02-straight','semib02-zigzag','semib03-winch'))
    or (p->'lab' ? 'starterXml' and (jsonb_typeof(p->'lab'->'starterXml') is distinct from 'string' or length(p->'lab'->>'starterXml')>48000))
  ) then raise exception 'Invalid slide lab'; end if;
  for i in select value from jsonb_array_elements(p->'items') loop
   if jsonb_typeof(i) is distinct from 'object' then raise exception 'Invalid slide item'; end if;
   foreach k in array array['x','y','w','h'] loop
    if jsonb_typeof(i->k) is distinct from 'number' or abs((i->>k)::numeric)>20000 then raise exception 'Invalid item geometry'; end if;
   end loop;
   foreach k in array array['text','name','source','video','youtube','image','svgCode','cad','fill','color','align','vector','credit'] loop
    if i ? k and jsonb_typeof(i->k) is distinct from 'string' then raise exception 'Invalid item attribute'; end if;
   end loop;
   if i ? 'image' and coalesce(i->>'image','') !~ '^(@[0-9]{1,5}|data:image/(png|jpeg|webp|svg\+xml|gif);|/(slide-kit|slides|assembly|mindx)/[a-zA-Z0-9_.\-/]+)' then raise exception 'Invalid slide image'; end if;
   if i ? 'groups' and jsonb_typeof(i->'groups') is distinct from 'array' then raise exception 'Invalid groups'; end if;
   if i ? 'countdown' and (jsonb_typeof(i->'countdown') is distinct from 'object' or jsonb_typeof(i->'countdown'->'name') is distinct from 'string' or jsonb_typeof(i->'countdown'->'seconds') is distinct from 'number') then raise exception 'Invalid countdown'; end if;
  end loop;
 end loop;
 select revision into v from public.robotics_slide_catalog where slug='semib-02';
 insert into public.robotics_slide_shared_history(slug,revision,content) values(new.slug,v,new.content)
 on conflict(slug,revision) do nothing;
 return new;
end;
$$;
create or replace function public.robotics_slide_guard_semib03() returns trigger
language plpgsql security definer set search_path='' as $$
declare p jsonb; i jsonb; k text; v integer;
begin
 if new.slug <> 'semib-03' then return new; end if;
 for p in select value from jsonb_array_elements(new.content->'pages') loop
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'bg','') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Invalid slide background'; end if;
  if p ? 'lab' and (
    jsonb_typeof(p->'lab') is distinct from 'object'
    or coalesce(p->'lab'->>'id','') !~ '^[123]$'
    or jsonb_typeof(p->'lab'->'solution') is distinct from 'boolean'
    or (p->'lab' ? 'challenge' and coalesce(p->'lab'->>'challenge','') not in ('semib02-corner','semib02-straight','semib02-zigzag','semib03-winch'))
    or (p->'lab' ? 'starterXml' and (jsonb_typeof(p->'lab'->'starterXml') is distinct from 'string' or length(p->'lab'->>'starterXml')>48000))
  ) then raise exception 'Invalid slide lab'; end if;
  for i in select value from jsonb_array_elements(p->'items') loop
   if jsonb_typeof(i) is distinct from 'object' then raise exception 'Invalid slide item'; end if;
   foreach k in array array['x','y','w','h'] loop
    if jsonb_typeof(i->k) is distinct from 'number' or abs((i->>k)::numeric)>20000 then raise exception 'Invalid item geometry'; end if;
   end loop;
   foreach k in array array['text','name','source','video','youtube','image','svgCode','cad','fill','color','align','vector','credit'] loop
    if i ? k and jsonb_typeof(i->k) is distinct from 'string' then raise exception 'Invalid item attribute'; end if;
   end loop;
   if i ? 'image' and coalesce(i->>'image','') !~ '^(@[0-9]{1,5}|data:image/(png|jpeg|webp|svg\+xml|gif);|/(slide-kit|slides|assembly|mindx)/[a-zA-Z0-9_.\-/]+)' then raise exception 'Invalid slide image'; end if;
   if i ? 'groups' and jsonb_typeof(i->'groups') is distinct from 'array' then raise exception 'Invalid groups'; end if;
   if i ? 'countdown' and (jsonb_typeof(i->'countdown') is distinct from 'object' or jsonb_typeof(i->'countdown'->'name') is distinct from 'string' or jsonb_typeof(i->'countdown'->'seconds') is distinct from 'number') then raise exception 'Invalid countdown'; end if;
  end loop;
 end loop;
 select revision into v from public.robotics_slide_catalog where slug='semib-03';
 insert into public.robotics_slide_shared_history(slug,revision,content) values(new.slug,v,new.content)
 on conflict(slug,revision) do nothing;
 return new;
end;
$$;
