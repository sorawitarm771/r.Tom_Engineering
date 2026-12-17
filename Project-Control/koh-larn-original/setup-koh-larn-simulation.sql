-- Koh Larn HMI shared simulation state
-- Run once in Supabase SQL Editor for project lvrtrepndcfukioywrmk.
create table if not exists public.koh_larn_simulation_state (
  id text primary key,
  state jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.koh_larn_simulation_state enable row level security;

grant select, insert, update on public.koh_larn_simulation_state to authenticated;

drop policy if exists "Koh Larn users can read simulation state" on public.koh_larn_simulation_state;
create policy "Koh Larn users can read simulation state"
on public.koh_larn_simulation_state
for select to authenticated
using (true);

drop policy if exists "Koh Larn users can insert simulation state" on public.koh_larn_simulation_state;
create policy "Koh Larn users can insert simulation state"
on public.koh_larn_simulation_state
for insert to authenticated
with check (true);

drop policy if exists "Koh Larn users can update simulation state" on public.koh_larn_simulation_state;
create policy "Koh Larn users can update simulation state"
on public.koh_larn_simulation_state
for update to authenticated
using (true)
with check (true);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'koh_larn_simulation_state'
  ) then
    alter publication supabase_realtime add table public.koh_larn_simulation_state;
  end if;
end $$;
