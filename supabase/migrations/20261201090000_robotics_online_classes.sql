-- Online classes: a teacher (signed in) opens a class with a short code; students join from a
-- link or QR without an account, pick their name and save their code for each lesson.
-- Students never touch the tables directly: every student action goes through a security-definer
-- RPC that checks the class code or the student's secret token (only its SHA-256 is stored).
begin;

create table robotics.robotics_classes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 code text not null unique check(code ~ '^[A-HJ-NP-Z2-9]{6}$'),
 name text not null check(char_length(btrim(name)) between 1 and 100),
 course text not null default 'Basic' check(course in ('Basic','Advanced','Intensive')),
 lesson integer not null default 1 check(lesson between 1 and 60),
 platform text not null default 'vexgo' check(platform in ('vexgo','vexiq','lego')),
 roster text[] not null default '{}' check(cardinality(roster)<=200),
 open boolean not null default true,
 notice text not null default '' check(char_length(notice)<=500),
 timer_end timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table robotics.robotics_classes enable row level security;
revoke all on robotics.robotics_classes from anon,authenticated;
grant select,update,delete on robotics.robotics_classes to authenticated;
create policy robotics_classes_owner on robotics.robotics_classes for all to authenticated
 using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));

create table robotics.robotics_class_students (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references robotics.robotics_classes(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 1 and 60),
 token_hash text not null unique,
 help_at timestamptz, help_note text not null default '' check(char_length(help_note)<=200),
 joined_at timestamptz not null default now(), seen_at timestamptz not null default now()
);
create unique index robotics_class_students_name on robotics.robotics_class_students(class_id,lower(name));
alter table robotics.robotics_class_students enable row level security;
revoke all on robotics.robotics_class_students from anon,authenticated;
grant select,delete on robotics.robotics_class_students to authenticated;
grant update(help_at,help_note) on robotics.robotics_class_students to authenticated;
create policy robotics_class_students_owner on robotics.robotics_class_students for all to authenticated
 using(exists(select 1 from robotics.robotics_classes c where c.id=class_id and c.owner_id=(select auth.uid())));

create table robotics.robotics_class_work (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references robotics.robotics_classes(id) on delete cascade,
 student_id uuid not null references robotics.robotics_class_students(id) on delete cascade,
 lesson integer not null check(lesson between 1 and 60),
 code text not null check(octet_length(code)<=20000),
 submitted boolean not null default false,
 feedback text not null default '' check(char_length(feedback)<=1000),
 stars smallint not null default 0 check(stars between 0 and 3),
 reviewed_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(student_id,lesson)
);
create index robotics_class_work_class on robotics.robotics_class_work(class_id);
alter table robotics.robotics_class_work enable row level security;
revoke all on robotics.robotics_class_work from anon,authenticated;
grant select on robotics.robotics_class_work to authenticated;
grant update(feedback,stars,reviewed_at) on robotics.robotics_class_work to authenticated;
create policy robotics_class_work_owner on robotics.robotics_class_work for select to authenticated
 using(exists(select 1 from robotics.robotics_classes c where c.id=class_id and c.owner_id=(select auth.uid())));
create policy robotics_class_work_review on robotics.robotics_class_work for update to authenticated
 using(exists(select 1 from robotics.robotics_classes c where c.id=class_id and c.owner_id=(select auth.uid())))
 with check(exists(select 1 from robotics.robotics_classes c where c.id=class_id and c.owner_id=(select auth.uid())));

create function robotics.robotics_class_touch() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if new.owner_id<>old.owner_id or new.code<>old.code then raise exception 'ROBOTICS_IMMUTABLE_IDENTITY'; end if;
 new.updated_at=now(); new.created_at=old.created_at; return new;
end; $$;
revoke all on function robotics.robotics_class_touch() from public;
create trigger robotics_class_touch before update on robotics.robotics_classes for each row execute function robotics.robotics_class_touch();

-- Teacher: open a class and get its code.
create function robotics.robotics_create_class(p_name text,p_roster text[],p_platform text,p_course text,p_lesson integer)
returns robotics.robotics_classes language plpgsql security definer set search_path = '' as $$
declare created robotics.robotics_classes; alphabet constant text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; tries integer:=0;
begin
 if auth.uid() is null then raise exception 'ROBOTICS_SIGN_IN_REQUIRED'; end if;
 if (select count(*) from robotics.robotics_classes where owner_id=auth.uid())>=100 then raise exception 'ROBOTICS_CLASS_LIMIT'; end if;
 loop
  c:=(select string_agg(substr(alphabet,1+floor(random()*32)::int,1),'') from generate_series(1,6));
  exit when not exists(select 1 from robotics.robotics_classes where code=c);
  tries:=tries+1; if tries>20 then raise exception 'ROBOTICS_CODE_EXHAUSTED'; end if;
 end loop;
 insert into robotics.robotics_classes(owner_id,code,name,roster,platform,course,lesson)
  values(auth.uid(),c,btrim(p_name),coalesce((select array_agg(distinct btrim(x)) from unnest(p_roster) x where char_length(btrim(x)) between 1 and 60),'{}'),p_platform,p_course,p_lesson)
  returning * into created;
 return created;
end; $$;
revoke all on function robotics.robotics_create_class(text,text[],text,text,integer) from public;
grant execute on function robotics.robotics_create_class(text,text[],text,text,integer) to authenticated;

-- Student: what a class code shows before joining (names to pick from).
create function robotics.robotics_class_preview(p_code text)
returns json language sql stable security definer set search_path = '' as $$
 select json_build_object('name',c.name,'course',c.course,'lesson',c.lesson,'platform',c.platform,
  'roster',(select coalesce(json_agg(n order by n),'[]'::json) from (select unnest(c.roster) n union select s.name from robotics.robotics_class_students s where s.class_id=c.id) x))
 from robotics.robotics_classes c where c.code=upper(btrim(p_code)) and c.open;
$$;
revoke all on function robotics.robotics_class_preview(text) from public;
grant execute on function robotics.robotics_class_preview(text) to anon,authenticated;

-- Student: join (or rejoin on a new device, which signs the old device out) and get a secret token.
create function robotics.robotics_class_join(p_code text,p_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare cls robotics.robotics_classes; sid uuid; token text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); n text:=btrim(p_name);
begin
 select * into cls from robotics.robotics_classes where code=upper(btrim(p_code)) and open;
 if not found then raise exception 'ROBOTICS_CLASS_NOT_FOUND'; end if;
 if char_length(n) not between 1 and 60 then raise exception 'ROBOTICS_INVALID_NAME'; end if;
 select id into sid from robotics.robotics_class_students where class_id=cls.id and lower(name)=lower(n);
 if found then
  update robotics.robotics_class_students set token_hash=encode(sha256(convert_to(token,'UTF8')),'hex'),seen_at=now() where id=sid;
 else
  if (select count(*) from robotics.robotics_class_students where class_id=cls.id)>=200 then raise exception 'ROBOTICS_CLASS_FULL'; end if;
  insert into robotics.robotics_class_students(class_id,name,token_hash) values(cls.id,n,encode(sha256(convert_to(token,'UTF8')),'hex')) returning id into sid;
 end if;
 return json_build_object('token',token,'code',cls.code);
end; $$;
revoke all on function robotics.robotics_class_join(text,text) from public;
grant execute on function robotics.robotics_class_join(text,text) to anon,authenticated;

-- Student: the class as the joined student sees it, with their saved code.
create function robotics.robotics_class_me(p_token text)
returns json language plpgsql security definer set search_path = '' as $$
declare st robotics.robotics_class_students; cls robotics.robotics_classes;
begin
 select * into st from robotics.robotics_class_students where token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex');
 if not found then return null; end if;
 select * into cls from robotics.robotics_classes where id=st.class_id;
 update robotics.robotics_class_students set seen_at=now() where id=st.id;
 return json_build_object('student',st.name,'code',cls.code,'name',cls.name,'course',cls.course,'lesson',cls.lesson,'platform',cls.platform,'open',cls.open,
  'notice',cls.notice,'timer_end',cls.timer_end,'help',st.help_at is not null,
  'work',(select coalesce(json_agg(json_build_object('lesson',w.lesson,'code',w.code,'updated_at',w.updated_at,'submitted',w.submitted,'feedback',w.feedback,'stars',w.stars) order by w.lesson),'[]'::json) from robotics.robotics_class_work w where w.student_id=st.id));
end; $$;
revoke all on function robotics.robotics_class_me(text) from public;
grant execute on function robotics.robotics_class_me(text) to anon,authenticated;

-- Student: save code for a lesson (one copy per lesson, latest wins). p_submit marks it handed in;
-- an autosave after handing in turns it back into a draft until the student hands it in again.
create function robotics.robotics_class_save_work(p_token text,p_lesson integer,p_code text,p_submit boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare st robotics.robotics_class_students; w robotics.robotics_class_work;
begin
 select * into st from robotics.robotics_class_students where token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex');
 if not found then raise exception 'ROBOTICS_NOT_JOINED'; end if;
 if not exists(select 1 from robotics.robotics_classes where id=st.class_id and open) then raise exception 'ROBOTICS_CLASS_CLOSED'; end if;
 insert into robotics.robotics_class_work(class_id,student_id,lesson,code,submitted) values(st.class_id,st.id,p_lesson,p_code,coalesce(p_submit,false))
  on conflict(student_id,lesson) do update set code=excluded.code,submitted=excluded.submitted,updated_at=now() returning * into w;
 update robotics.robotics_class_students set seen_at=now() where id=st.id;
 return json_build_object('updated_at',w.updated_at,'submitted',w.submitted);
end; $$;
revoke all on function robotics.robotics_class_save_work(text,integer,text,boolean) from public;
grant execute on function robotics.robotics_class_save_work(text,integer,text,boolean) to anon,authenticated;

-- Student: raise or lower a hand for help.
create function robotics.robotics_class_help(p_token text,p_on boolean,p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 update robotics.robotics_class_students set help_at=case when p_on then coalesce(help_at,now()) end,help_note=case when p_on then left(coalesce(btrim(p_note),''),200) else '' end,seen_at=now()
  where token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex');
 if not found then raise exception 'ROBOTICS_NOT_JOINED'; end if;
end; $$;
revoke all on function robotics.robotics_class_help(text,boolean,text) from public;
grant execute on function robotics.robotics_class_help(text,boolean,text) to anon,authenticated;

commit;
