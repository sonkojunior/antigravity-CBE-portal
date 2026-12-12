-- =====================================================================
-- Kenyan CBC School Portal - Supabase schema (run once in SQL Editor)
-- =====================================================================
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  role              text not null check (role in ('admin','teacher','student')),
  status            text not null default 'active' check (status in ('active','disabled')),
  full_name         text not null,
  email             text,
  staff_id          text unique,                 -- TSC / staff number (teachers)
  admission_no      text unique,                 -- students
  assigned_grades   text[] not null default '{}',
  assigned_subjects uuid[] not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.students (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid unique references auth.users(id) on delete set null,
  admission_no text not null unique,
  full_name    text not null,
  grade        text not null,
  stream       text,
  created_at   timestamptz not null default now()
);
create index students_grade_idx on public.students(grade);

create table public.subjects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,
  grades     text[] not null default '{}',      -- empty = offered in every grade
  created_at timestamptz not null default now()
);

-- Single-row table (id = 1)
create table public.grading_config (
  id             smallint primary key default 1 check (id = 1),
  cat1_weight    numeric(5,2) not null default 15,
  cat2_weight    numeric(5,2) not null default 15,
  exam_weight    numeric(5,2) not null default 50,
  project_weight numeric(5,2) not null default 20,
  cat1_max       numeric(6,2) not null default 100 check (cat1_max > 0),
  cat2_max       numeric(6,2) not null default 100 check (cat2_max > 0),
  exam_max       numeric(6,2) not null default 100 check (exam_max > 0),
  project_max    numeric(6,2) not null default 100 check (project_max > 0),
  updated_at     timestamptz not null default now(),
  constraint weights_sum_100 check (cat1_weight + cat2_weight + exam_weight + project_weight = 100)
);
insert into public.grading_config (id) values (1);

create table public.assessments (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.students(id) on delete cascade,
  subject_id      uuid not null references public.subjects(id) on delete restrict,
  term            smallint not null check (term between 1 and 3),
  year            smallint not null check (year between 2000 and 2100),
  cat1            numeric(6,2) check (cat1 >= 0),
  cat2            numeric(6,2) check (cat2 >= 0),
  exam            numeric(6,2) check (exam >= 0),
  project         numeric(6,2) check (project >= 0),
  total           numeric(5,2),                 -- weighted %, computed by trigger
  points          smallint,                     -- 1..4, computed by trigger
  level           text check (level in ('EE','ME','AE','BE')),
  published       boolean not null default false,
  published_at    timestamptz,
  -- No hard FK cascade: deleting a teacher keeps their marks (name snapshot retained)
  entered_by      uuid references public.profiles(id) on delete set null,
  entered_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (student_id, subject_id, term, year)
);
create index assessments_lookup_idx on public.assessments(subject_id, term, year);

create table public.project_portfolios (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students(id) on delete cascade,
  subject_id       uuid references public.subjects(id) on delete set null,
  term             smallint not null check (term between 1 and 3),
  year             smallint not null check (year between 2000 and 2100),
  title            text not null,
  competency_strand text,
  remarks          text,
  score            numeric(6,2) check (score >= 0),
  evidence_url     text,
  evidence_path    text,                        -- object path inside 'evidence' bucket
  created_by       uuid references public.profiles(id) on delete set null,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index portfolios_student_idx on public.project_portfolios(student_id, year, term);

-- ---------------------------------------------------------------------
-- HELPER FUNCTIONS (security definer so RLS policies can read profiles safely)
-- ---------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;

create or replace function public.is_active_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher' and status = 'active');
$$;

create or replace function public.is_active_student() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'student' and status = 'active');
$$;

create or replace function public.my_student_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from students where user_id = auth.uid();
$$;

create or replace function public.my_grades() returns text[]
language sql stable security definer set search_path = public as $$
  select assigned_grades from profiles where id = auth.uid();
$$;

-- Active teacher assigned to this student's grade AND this subject?
create or replace function public.teacher_can(p_student uuid, p_subject uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from profiles p
    join students s on s.id = p_student
    where p.id = auth.uid() and p.role = 'teacher' and p.status = 'active'
      and s.grade = any (p.assigned_grades)
      and (p_subject is null or p_subject = any (p.assigned_subjects))
  );
$$;

-- ---------------------------------------------------------------------
-- TRIGGERS
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_updated   before update on public.profiles           for each row execute function public.set_updated_at();
create trigger portfolios_updated before update on public.project_portfolios for each row execute function public.set_updated_at();

-- Authoritative grading: total, points and CBC level are ALWAYS computed here.
-- (Mirrors lib/grading.ts; clients can never submit their own total/level.)
create or replace function public.compute_assessment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c public.grading_config%rowtype;
  t numeric;
begin
  select * into c from public.grading_config where id = 1;

  if new.cat1    > c.cat1_max    then raise exception 'CAT 1 mark exceeds maximum of %', c.cat1_max; end if;
  if new.cat2    > c.cat2_max    then raise exception 'CAT 2 mark exceeds maximum of %', c.cat2_max; end if;
  if new.exam    > c.exam_max    then raise exception 'Main Exam mark exceeds maximum of %', c.exam_max; end if;
  if new.project > c.project_max then raise exception 'Project mark exceeds maximum of %', c.project_max; end if;

  if new.cat1 is null and new.cat2 is null and new.exam is null and new.project is null then
    new.total := null; new.points := null; new.level := null;
  else
    t := coalesce(new.cat1, 0)    / c.cat1_max    * c.cat1_weight
       + coalesce(new.cat2, 0)    / c.cat2_max    * c.cat2_weight
       + coalesce(new.exam, 0)    / c.exam_max    * c.exam_weight
       + coalesce(new.project, 0) / c.project_max * c.project_weight;
    new.total  := round(t, 2);
    new.level  := case when new.total >= 80 then 'EE'
                       when new.total >= 60 then 'ME'
                       when new.total >= 40 then 'AE'
                       else 'BE' end;
    new.points := case new.level when 'EE' then 4 when 'ME' then 3 when 'AE' then 2 else 1 end;
  end if;

  -- Tamper-proof audit fields (service-role calls have auth.uid() = null and are left alone)
  if auth.uid() is not null then
    new.entered_by := auth.uid();
    select full_name into new.entered_by_name from public.profiles where id = auth.uid();
  end if;

  if new.published and new.published_at is null then new.published_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;

create trigger assessments_compute
  before insert or update on public.assessments
  for each row execute function public.compute_assessment();

create or replace function public.stamp_portfolio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    select full_name into new.created_by_name from public.profiles where id = auth.uid();
  end if;
  return new;
end $$;
create trigger portfolios_stamp before insert on public.project_portfolios
  for each row execute function public.stamp_portfolio();

-- Re-grade every stored assessment after admin changes weights / max marks
create or replace function public.recompute_all_assessments() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.assessments set cat1 = cat1;   -- fires compute_assessment()
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.students           enable row level security;
alter table public.subjects           enable row level security;
alter table public.grading_config     enable row level security;
alter table public.assessments        enable row level security;
alter table public.project_portfolios enable row level security;

-- profiles: read own row; admins manage all. (Users can NEVER update their own role/status.)
create policy profiles_self_select  on public.profiles for select using (id = auth.uid());
create policy profiles_admin_all    on public.profiles for all    using (public.is_admin()) with check (public.is_admin());

-- students
create policy students_admin_all      on public.students for all
  using (public.is_admin()) with check (public.is_admin());
create policy students_teacher_select on public.students for select
  using (public.is_active_teacher() and grade = any (public.my_grades()));
create policy students_self_select    on public.students for select
  using (user_id = auth.uid() and public.is_active_student());

-- subjects: any signed-in user can read; admins write
create policy subjects_read      on public.subjects for select to authenticated using (true);
create policy subjects_admin_all on public.subjects for all
  using (public.is_admin()) with check (public.is_admin());

-- grading_config: read for signed-in users; admins update
create policy grading_read         on public.grading_config for select to authenticated using (true);
create policy grading_admin_update on public.grading_config for update
  using (public.is_admin()) with check (public.is_admin());

-- assessments
create policy assess_admin_all      on public.assessments for all
  using (public.is_admin()) with check (public.is_admin());
create policy assess_teacher_select on public.assessments for select
  using (public.teacher_can(student_id, subject_id));
create policy assess_teacher_insert on public.assessments for insert
  with check (public.teacher_can(student_id, subject_id));
create policy assess_teacher_update on public.assessments for update
  using (public.teacher_can(student_id, subject_id))
  with check (public.teacher_can(student_id, subject_id));
create policy assess_student_select on public.assessments for select
  using (student_id = public.my_student_id() and published and public.is_active_student());
-- (teachers cannot delete marks; only admins via assess_admin_all)

-- project portfolios
create policy port_admin_all      on public.project_portfolios for all
  using (public.is_admin()) with check (public.is_admin());
create policy port_teacher_select on public.project_portfolios for select
  using (public.teacher_can(student_id, subject_id));
create policy port_teacher_insert on public.project_portfolios for insert
  with check (public.teacher_can(student_id, subject_id));
create policy port_teacher_update on public.project_portfolios for update
  using (public.teacher_can(student_id, subject_id))
  with check (public.teacher_can(student_id, subject_id));
create policy port_teacher_delete on public.project_portfolios for delete
  using (public.teacher_can(student_id, subject_id));
create policy port_student_select on public.project_portfolios for select
  using (student_id = public.my_student_id() and public.is_active_student());

-- ---------------------------------------------------------------------
-- STORAGE: private 'evidence' bucket (4 MB limit keeps uploads inside Vercel's body limit)
-- Object path convention: <student_id>/<uuid>-<filename>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('evidence', 'evidence', false, 4194304)
on conflict (id) do nothing;

create policy evidence_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and (public.is_admin() or public.is_active_teacher()));
create policy evidence_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and (public.is_admin() or public.is_active_teacher()));
create policy evidence_read on storage.objects for select to authenticated
  using (
    bucket_id = 'evidence' and (
      public.is_admin() or public.is_active_teacher()
      or (public.is_active_student() and (storage.foldername(name))[1] = public.my_student_id()::text)
    )
  );

-- ---------------------------------------------------------------------
-- FIRST ADMIN (run AFTER creating a user in Authentication > Users):
--   insert into public.profiles (id, role, full_name, email)
--   values ('<auth-user-uuid>', 'admin', 'School Administrator', 'admin@yourschool.ac.ke');
-- ---------------------------------------------------------------------
