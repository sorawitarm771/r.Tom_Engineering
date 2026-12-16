-- Mr.Tom Engineering / Project Control
-- Run in Supabase SQL Editor. Do not expose service_role keys in the browser.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  job_title text,
  role text not null default 'employee' check (role in ('admin','employee')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text,
  status text not null default 'วางแผน',
  progress integer not null default 0 check (progress between 0 and 100),
  start_date date,
  end_date date,
  description text,
  owners uuid[] not null default '{}',
  is_public boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_activity (
  id bigint generated always as identity primary key,
  project_id uuid references public.projects(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists projects_updated_at_idx on public.projects(updated_at desc);
create index if not exists project_activity_created_at_idx on public.project_activity(created_at desc);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_activity enable row level security;

-- Helper functions avoid recursive profile policies.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.active = true
  limit 1
$$;

create or replace function public.current_user_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.active = true
  )
$$;

revoke all on function public.current_user_role() from public;
revoke all on function public.current_user_active() from public;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.current_user_active() to authenticated;

-- Public users see only explicitly published project summary fields via this table.
create table if not exists public.public_project_summaries (
  project_id uuid primary key references public.projects(id) on delete cascade,
  title text not null,
  category text,
  status text not null,
  progress integer not null default 0 check (progress between 0 and 100),
  summary text,
  updated_at timestamptz not null default now()
);
alter table public.public_project_summaries enable row level security;
drop policy if exists "public can read published summaries" on public.public_project_summaries;
create policy "public can read published summaries"
on public.public_project_summaries for select to anon, authenticated
using (true);

-- Profiles: active users can see the directory; users can update only their own non-role fields.
drop policy if exists "active users read profiles" on public.profiles;
create policy "active users read profiles"
on public.profiles for select to authenticated
using (public.current_user_active());

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()) and active = true)
with check (id = (select auth.uid()) and active = true and role = public.current_user_role());

drop policy if exists "admins manage profiles" on public.profiles;
create policy "admins manage profiles"
on public.profiles for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Authenticated active employees can read internal projects.
drop policy if exists "active employees read projects" on public.projects;
create policy "active employees read projects"
on public.projects for select to authenticated
using (public.current_user_active());

drop policy if exists "employees create projects" on public.projects;
create policy "employees create projects"
on public.projects for insert to authenticated
with check (public.current_user_active() and created_by = (select auth.uid()));

drop policy if exists "employees update projects" on public.projects;
create policy "employees update projects"
on public.projects for update to authenticated
using (public.current_user_active())
with check (public.current_user_active());

drop policy if exists "admins delete projects" on public.projects;
create policy "admins delete projects"
on public.projects for delete to authenticated
using (public.current_user_role() = 'admin');

-- Activity: active employees can append; admins can review all entries.
drop policy if exists "active employees append activity" on public.project_activity;
create policy "active employees append activity"
on public.project_activity for insert to authenticated
with check (public.current_user_active() and actor_id = (select auth.uid()));

drop policy if exists "admins read activity" on public.project_activity;
create policy "admins read activity"
on public.project_activity for select to authenticated
using (public.current_user_role() = 'admin');

-- Only admins may manage the public summaries.
drop policy if exists "admins manage public summaries" on public.public_project_summaries;
create policy "admins manage public summaries"
on public.public_project_summaries for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- IMPORTANT: Create the first Admin profile manually after creating the first Auth user.
-- Never allow client-side signup to choose the role.

-- Explicit Data API grants. RLS policies above remain the row-level security boundary.
grant usage on schema public to anon, authenticated;
grant select on public.public_project_summaries to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant insert, update, delete, select on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert on public.project_activity to authenticated;
grant usage, select on sequence public.project_activity_id_seq to authenticated;


-- Email is the Supabase Auth sign-in identifier for each profile.
alter table public.profiles add column if not exists email text;
create unique index if not exists profiles_email_lower_idx on public.profiles (lower(email)) where email is not null;
