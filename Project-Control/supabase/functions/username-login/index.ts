import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { action = "login", username, password, redirectTo } = await req.json();
    const cleanUsername = String(username ?? "").trim();
    if (!/^[a-zA-Z0-9._-]{2,40}$/.test(cleanUsername)) {
      return json({ error: "กรุณาตรวจสอบชื่อผู้ใช้" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("Missing Supabase Edge Function environment variables");
      return json({ error: "ระบบยืนยันตัวตนยังตั้งค่าไม่ครบ กรุณาติดต่อผู้ดูแล" }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("id,email,active")
      .ilike("username", cleanUsername)
      .maybeSingle();

    if (profileError) {
      console.error("Username lookup failed:", profileError.message);
      return json({ error: "ตรวจสอบชื่อผู้ใช้ไม่สำเร็จ กรุณาติดต่อผู้ดูแล" }, 500);
    }

    if (action === "reset") {
      // Use a generic response so the endpoint does not disclose whether a username exists.
      if (profile?.active && profile.email) {
        const { error } = await authClient.auth.resetPasswordForEmail(profile.email, {
          redirectTo: typeof redirectTo === "string" ? redirectTo : undefined,
        });
        if (error) console.error("Password reset request failed:", error.message);
      }
      return json({ message: "หากชื่อผู้ใช้นี้มีสิทธิ์ใช้งาน ระบบจะส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลที่ลงทะเบียนไว้" });
    }

    if (action !== "login") return json({ error: "คำขอไม่ถูกต้อง" }, 400);
    if (!profile?.active || !profile.email || typeof password !== "string" || !password) {
      return json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกปิดใช้งาน" }, 401);
    }

    const { data, error } = await authClient.auth.signInWithPassword({
      email: profile.email,
      password,
    });
    if (error || !data.session) {
      return json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, 401);
    }

    // Never return the mapped email address to the browser.
    return json({ session: data.session });
  } catch (error) {
    console.error("username-login function error:", error);
    return json({ error: "ระบบเข้าสู่ระบบขัดข้อง กรุณาลองใหม่ภายหลัง" }, 500);
  }
});
