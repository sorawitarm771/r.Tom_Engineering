// Supabase Edge Function: google-drive-auth
// OAuth Authorization Code flow for Google Drive. Never expose client_secret or refresh_token.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://sorawitarm771.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-requested-with",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
    const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
    const ALLOWED_USER_ID = Deno.env.get("GOOGLE_DRIVE_ALLOWED_USER_ID")!;
    const REDIRECT_URI = Deno.env.get("GOOGLE_OAUTH_REDIRECT_URI") ?? "https://sorawitarm771.github.io";

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY ||
        !CLIENT_ID || !CLIENT_SECRET || !ALLOWED_USER_ID) {
      return json({ error: "Server configuration is incomplete." }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Authentication required." }, 401);
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user || user.id !== ALLOWED_USER_ID) {
      return json({ error: "Not authorized to manage the Google Drive connection." }, 403);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "exchange_code") {
      if (req.headers.get("X-Requested-With") !== "XmlHttpRequest") return json({ error: "Invalid authorization request." }, 400);
      const code = String(body.code || "");
      if (!code) return json({ error: "Authorization code is required." }, 400);

      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          redirect_uri: REDIRECT_URI,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenResponse.json();
      if (!tokenResponse.ok || !tokenData.refresh_token) {
        return json({
          error: tokenData.error_description || tokenData.error || "Google did not return a refresh token. Revoke app access and authorize again.",
        }, 400);
      }

      const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = await profileResponse.json();
      const expectedEmail = (Deno.env.get("GOOGLE_DRIVE_OWNER_EMAIL") || "").toLowerCase();
      if (!profile.email || (expectedEmail && profile.email.toLowerCase() !== expectedEmail)) {
        return json({ error: "The authorized Google account does not match the configured owner account." }, 403);
      }

      const { error: saveError } = await admin.from("google_drive_credentials").upsert({
        id: 1,
        refresh_token: tokenData.refresh_token,
        google_email: profile.email,
        updated_at: new Date().toISOString(),
      });
      if (saveError) throw saveError;

      return json({ connected: true, email: profile.email, access_token: tokenData.access_token,
        expires_in: tokenData.expires_in || 3600 });
    }

    if (action === "refresh") {
      const { data: saved, error: readError } = await admin.from("google_drive_credentials")
        .select("refresh_token,google_email").eq("id", 1).maybeSingle();
      if (readError) throw readError;
      if (!saved?.refresh_token) return json({ connected: false }, 200);

      const refreshResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          refresh_token: saved.refresh_token,
          grant_type: "refresh_token",
        }),
      });
      const refreshed = await refreshResponse.json();
      if (!refreshResponse.ok) {
        if (refreshed.error === "invalid_grant") {
          await admin.from("google_drive_credentials").delete().eq("id", 1);
          return json({ connected: false, reconnect_required: true });
        }
        return json({ error: refreshed.error_description || refreshed.error || "Token refresh failed." }, 502);
      }
      return json({ connected: true, email: saved.google_email,
        access_token: refreshed.access_token, expires_in: refreshed.expires_in || 3600 });
    }

    if (action === "disconnect") {
      await admin.from("google_drive_credentials").delete().eq("id", 1);
      return json({ connected: false });
    }

    return json({ error: "Unsupported action." }, 400);
  } catch (error) {
    console.error("google-drive-auth:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
