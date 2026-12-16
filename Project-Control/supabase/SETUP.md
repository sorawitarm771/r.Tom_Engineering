# Supabase setup — Mr.Tom Engineering Project Control

This folder prepares the database layer. The existing Project Control page is still using browser localStorage until the integration is completed. Do not treat it as shared or secure yet.

## Project connection values already added

The supplied REST endpoint `https://qzsvhmmgkwxubztuhsjc.supabase.co/rest/v1/` identifies this project. The base Project URL is `https://qzsvhmmgkwxubztuhsjc.supabase.co` (remove `/rest/v1/`). The supplied publishable key is stored in `../supabase-config.js`, which is intended for browser use and is not a secret.

## 1) Create the Supabase project
1. Sign in at https://supabase.com and create a project.
2. Choose a strong database password and keep it in your password manager.
3. Wait for the database to finish provisioning.

## 2) Create the database schema
1. Open **SQL Editor** in the Supabase dashboard.
2. Open `schema.sql` from this folder, copy its complete contents, and paste into a new SQL query.
3. Run it and confirm there are no errors.

## 3) Create the first administrator
1. Open **Authentication → Users** and add the first user.
2. Copy that user's UUID.
3. In **Table Editor → profiles**, insert one row:
   - `id`: the Auth user's UUID
   - `username`: Admin (or your chosen admin username)
   - `display_name`: administrator's display name
   - `role`: admin
   - `active`: true
4. Create employee accounts through Authentication and add matching profiles with role `employee`.

## 4) Keys and security
- The browser may use only the Supabase Project URL and the publishable/anon key.
- Never put the `service_role` key, database password, or personal access token in HTML, JavaScript, GitHub, or chat.
- Keep Row Level Security enabled. Do not grant public access to internal project tables.
- Public visitors can read only rows intentionally inserted into `public_project_summaries`.
- The current website is not connected to this schema yet. Do not delete browser data or assume existing projects have been migrated.

## 5) What is still required
The next implementation step is to connect the login form and all project/member/activity reads and writes to Supabase, then migrate existing localStorage records after validating them. The Project URL and publishable key have now been added to `../supabase-config.js`. The next step is to implement and test the application integration. Do not send secret keys.
