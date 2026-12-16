# Project Control — clean username-login setup

This setup keeps the existing Project Control data and the separate `Website/` Company Profile untouched. Login uses **username + password** in the browser; Supabase Auth continues to verify the password against the email stored privately in `public.profiles.email`.

## 1. Database prerequisite

In Supabase Dashboard → SQL Editor, run the SQL in:
`supabase/migrations/202612160001_username_login.sql`

The Admin profile must have:
- `id`: exactly the matching Supabase Auth user UUID
- `username`: for example `Admin`
- `email`: the email address of that same Auth user
- `active`: `true`
- `role`: `admin`

Do not put passwords or service-role keys in this table or in the website.

## 2. Deploy the Edge Function

Install Supabase CLI, sign in, then from this `Project-Control` folder run:

```sh
supabase link --project-ref qzsvhmmgkwxubztuhsjc
supabase functions deploy username-login
```

The function is configured with `verify_jwt = false` because it must accept a username before the user has an Auth session. It validates the username and password server-side. Configure/retain these Supabase Edge Function secrets in the project environment:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Supabase normally supplies the project values to Edge Functions. If any are absent, set them in Supabase Dashboard → Edge Functions → Secrets. **Never add the service-role key to GitHub source code or the browser.**

## 3. Test

Open the Project Control GitHub Pages URL, enter `Admin` in the username field and the existing Auth password. Expected:
- Wrong credentials: a clear invalid-credentials message.
- Correct credentials: Supabase creates a session, then the app checks the active profile and loads projects.
- Password reset: enter the username; the function sends the reset email to the profile's registered email without displaying that address.

## 4. Important boundaries

- This is not a password reset or user recreation. Existing Auth users and project records are preserved.
- Company Profile under `Website/` is not modified.
- Username login is not active until the Edge Function has been deployed.
- Rotate the Admin password because it was visible in a screenshot shared in the chat.
