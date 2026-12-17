# Google Drive OAuth backend (MrTom Project Control)

This folder contains the backend source only. It is NOT deployed by GitHub Pages.

## 1. Apply database migration
Run `supabase/migrations/202612170001_google_drive_credentials.sql` in Supabase Dashboard > SQL Editor.

## 2. Set Edge Function secrets
In Supabase Dashboard > Edge Functions > Secrets, add:
- `GOOGLE_CLIENT_ID` = existing Google OAuth Web client ID
- `GOOGLE_CLIENT_SECRET` = OAuth client secret (never commit this value)
- `GOOGLE_DRIVE_ALLOWED_USER_ID` = Supabase Auth user UUID for the app owner
- `GOOGLE_DRIVE_OWNER_EMAIL` = `sorawitarm774@gmail.com`
- `GOOGLE_OAUTH_REDIRECT_URI` = empty string for GIS popup code flow

Supabase provides SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY to Edge Functions.

## 3. Deploy
Deploy this function from Supabase CLI:
```sh
supabase functions deploy google-drive-auth
```
Or create a function named `google-drive-auth` in Dashboard > Edge Functions and paste `index.ts`.

## API contract
POST /functions/v1/google-drive-auth
Authorization: Bearer <Supabase user access token>
apikey: <Supabase publishable/anon key>
JSON actions:
- `{"action":"exchange_code","code":"..."}` exchanges a GIS authorization code, stores refresh token server-side, and returns a short-lived access token.
- `{"action":"refresh"}` returns a new short-lived access token without exposing the refresh token.
- `{"action":"disconnect"}` deletes the stored refresh token.

Only the configured Supabase Auth user UUID is authorized. The frontend must use GIS `initCodeClient({ ux_mode: "popup", scope: "openid email https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file" })` and send the returned code to this function. Do not use the old browser access-token flow for persistent sessions.

## Important
- Keep Google OAuth consent screen in Testing only for testing. Google refresh tokens for External apps in Testing can expire after 7 days; production use may require publishing and OAuth verification.
- Do not add Client Secret, refresh token, service-role key, or access token to GitHub/frontend/localStorage.
- Existing Supabase Storage documents remain untouched.
