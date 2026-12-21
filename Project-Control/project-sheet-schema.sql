-- Project Sheet tables for Mr.Tom Engineering Project Control
create table if not exists public.project_sheet_groups (
  name text primary key,
  created_at timestamptz not null default now()
);
create table if not exists public.project_sheet_tasks (
  id text primary key,
  group_name text not null references public.project_sheet_groups(name) on update cascade on delete restrict,
  details text not null,
  contact text not null default '',
  status text not null default 'กำลังดำเนินการ',
  summary text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  followup_history jsonb not null default '[]'::jsonb
);
alter table public.project_sheet_groups enable row level security;
alter table public.project_sheet_tasks enable row level security;
drop policy if exists "Authenticated users can manage Project Sheet groups" on public.project_sheet_groups;
create policy "Authenticated users can manage Project Sheet groups" on public.project_sheet_groups for all to authenticated using (true) with check (true);
drop policy if exists "Authenticated users can manage Project Sheet tasks" on public.project_sheet_tasks;
create policy "Authenticated users can manage Project Sheet tasks" on public.project_sheet_tasks for all to authenticated using (true) with check (true);
do $$ begin
  alter publication supabase_realtime add table public.project_sheet_groups;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.project_sheet_tasks;
exception when duplicate_object then null;
end $$;
