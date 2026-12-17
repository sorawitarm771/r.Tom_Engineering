-- Private storage for the single Google Drive refresh token used by MrTom Project Control.
-- Apply in Supabase SQL Editor. The table is not accessible to anon/authenticated clients.
create table if not exists public.google_drive_credentials (
  id integer primary key check (id = 1),
  refresh_token text not null,
  google_email text not null,
  updated_at timestamptz not null default now()
);

alter table public.google_drive_credentials enable row level security;

revoke all on table public.google_drive_credentials from anon, authenticated;
grant all on table public.google_drive_credentials to service_role;

comment on table public.google_drive_credentials is
  'Private Google OAuth refresh token storage. Access only from google-drive-auth Edge Function using service_role.';
