-- Username login prerequisites for Project Control.
-- Safe to run more than once in Supabase SQL Editor.
alter table public.profiles add column if not exists email text;
create unique index if not exists profiles_email_lower_idx
  on public.profiles (lower(email))
  where email is not null;

-- Keep the Auth email mapped to the profile; only authenticated staff can read profiles.
grant select on public.profiles to authenticated;
