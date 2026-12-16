import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function cleanUsername(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed" }, 405);

  try {
    const projectUrl = Deno.env.get("PROJECT_URL");
    const secretKey = Deno.env.get("PROJECT_SECRET_KEY");
    const publishableKey = Deno.env.get("PROJECT_PUBLISHABLE_KEY");
    if (!projectUrl || !secretKey || !publishableKey) {
      console.error("Missing team_admin environment variables");
      return jsonResponse({ success: false, error: "Server configuration is incomplete" }, 500);
    }

    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!bearer) return jsonResponse({ success: false, error: "กรุณาเข้าสู่ระบบใหม่" }, 401);

    const authClient = createClient(projectUrl, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(bearer);
    if (authError || !authData.user) return jsonResponse({ success: false, error: "Session ไม่ถูกต้องหรือหมดอายุ" }, 401);

    const adminClient = createClient(projectUrl, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile, error: callerError } = await adminClient
      .from("profiles")
      .select("id, username, role")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (callerError || !callerProfile || callerProfile.role !== "admin") {
      return jsonResponse({ success: false, error: "เฉพาะ Admin เท่านั้นที่จัดการบัญชีสมาชิกได้" }, 403);
    }

    const body = await req.json();
    const action = String(body.action || "").trim().toLowerCase();
    const username = cleanUsername(body.username);

    if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(username)) {
      return jsonResponse({ success: false, error: "Username ต้องมี 2–30 ตัว และใช้ a-z, 0-9, จุด, _ หรือ -" }, 400);
    }


    if (action === "rename") {
      const newUsername = cleanUsername(body.new_username);
      if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(newUsername)) return jsonResponse({ success: false, error: "Username ใหม่ต้องมี 2–30 ตัว และใช้ a-z, 0-9, จุด, _ หรือ -" }, 400);
      if (newUsername === username) return jsonResponse({ success: true, username, new_username: newUsername });
      const { data: targetProfile, error: targetError } = await adminClient.from("profiles").select("id, username, role").eq("username", username).maybeSingle();
      if (targetError) throw targetError;
      if (!targetProfile) return jsonResponse({ success: false, error: "ไม่พบสมาชิกที่ต้องการเปลี่ยน Username" }, 404);
      if (targetProfile.role === "admin" && targetProfile.id !== authData.user.id) return jsonResponse({ success: false, error: "ไม่อนุญาตให้เปลี่ยน Username ของ Admin คนอื่น" }, 403);
      const { data: duplicate, error: duplicateError } = await adminClient.from("profiles").select("id").eq("username", newUsername).maybeSingle();
      if (duplicateError) throw duplicateError;
      if (duplicate) return jsonResponse({ success: false, error: "Username นี้มีผู้ใช้งานแล้ว" }, 409);
      const emailDomain = new URL(projectUrl).hostname;
      const newEmail = newUsername + "@" + emailDomain;
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(targetProfile.id, { email: newEmail, email_confirm: true, user_metadata: { username: newUsername } });
      if (authUpdateError) return jsonResponse({ success: false, error: "เปลี่ยน Username ในบัญชี Auth ไม่สำเร็จ: " + authUpdateError.message }, 400);
      const { error: profileUpdateError } = await adminClient.from("profiles").update({ username: newUsername }).eq("id", targetProfile.id);
      if (profileUpdateError) {
        const oldEmail = username + "@" + emailDomain;
        const { error: rollbackError } = await adminClient.auth.admin.updateUserById(targetProfile.id, { email: oldEmail, email_confirm: true, user_metadata: { username } });
        if (rollbackError) console.error("Username rollback failed:", rollbackError);
        return jsonResponse({ success: false, error: "บันทึก Username ใน Profile ไม่สำเร็จ: " + profileUpdateError.message }, 500);
      }
      return jsonResponse({ success: true, username, new_username: newUsername, user_id: targetProfile.id, message: "เปลี่ยน Username สำเร็จ" });
    }

    if (action === "create") {
      const password = String(body.password || "");
      const displayName = String(body.display_name || username).trim().slice(0, 60) || username;
      const jobTitle = String(body.job_title || "").trim().slice(0, 60);
      if (password.length < 8 || password.length > 128) {
        return jsonResponse({ success: false, error: "รหัสผ่านต้องมี 8–128 ตัวอักษร" }, 400);
      }

      const { data: existingProfile, error: existingError } = await adminClient
        .from("profiles").select("id").eq("username", username).maybeSingle();
      if (existingError) throw existingError;
      if (existingProfile) return jsonResponse({ success: false, error: "Username นี้มีอยู่แล้ว" }, 409);

      // A confirmed synthetic email is used because this application signs in by username,
      // then resolves the Auth user's email from the linked profile. No email is sent.
      const emailDomain = new URL(projectUrl).hostname;
      const email = username + "@" + emailDomain;
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username, display_name: displayName },
      });
      if (createError || !created.user) {
        console.error("Auth createUser failed:", createError);
        return jsonResponse({ success: false, error: createError?.message || "สร้างบัญชี Auth ไม่สำเร็จ" }, 400);
      }

      const { error: profileInsertError } = await adminClient.from("profiles").insert({
        id: created.user.id,
        username,
        display_name: displayName,
        role: "employee",
        profile_data: { displayName, jobTitle, phone: "", photo: "" },
      });

      if (profileInsertError) {
        const { error: rollbackError } = await adminClient.auth.admin.deleteUser(created.user.id);
        if (rollbackError) console.error("Rollback Auth user failed:", rollbackError);
        console.error("Profile insert failed:", profileInsertError);
        return jsonResponse({ success: false, error: "สร้างข้อมูลสมาชิกไม่สำเร็จ: " + profileInsertError.message }, 500);
      }

      return jsonResponse({ success: true, username, user_id: created.user.id, message: "สร้างบัญชีสมาชิกสำเร็จ" }, 201);
    }

    if (action === "delete") {
      if (username === callerProfile.username || username === "mrtom") {
        return jsonResponse({ success: false, error: "ไม่อนุญาตให้ลบบัญชี Admin ปัจจุบันหรือบัญชีหลัก" }, 400);
      }

      const { data: targetProfile, error: targetError } = await adminClient
        .from("profiles").select("id, username, display_name, role").eq("username", username).maybeSingle();
      if (targetError) throw targetError;
      if (!targetProfile) return jsonResponse({ success: false, error: "ไม่พบสมาชิกที่ต้องการลบ" }, 404);
      if (targetProfile.role === "admin") return jsonResponse({ success: false, error: "ไม่อนุญาตให้ลบบัญชี Admin" }, 403);

      const { data: fullProfile, error: fullProfileError } = await adminClient
        .from("profiles").select("*").eq("id", targetProfile.id).single();
      if (fullProfileError) throw fullProfileError;

      // Delete the profile first so this works even if the FK has no ON DELETE CASCADE.
      const { error: deleteProfileError } = await adminClient.from("profiles").delete().eq("id", targetProfile.id);
      if (deleteProfileError) {
        console.error("Profile delete failed:", deleteProfileError);
        return jsonResponse({ success: false, error: "ลบข้อมูล Profile ไม่สำเร็จ: " + deleteProfileError.message }, 500);
      }

      const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(targetProfile.id);
      if (deleteAuthError) {
        // Best-effort restore if Auth deletion fails after profile removal.
        const { error: restoreError } = await adminClient.from("profiles").insert(fullProfile);
        if (restoreError) console.error("Profile restore failed:", restoreError);
        console.error("Auth deleteUser failed:", deleteAuthError);
        return jsonResponse({ success: false, error: "ลบบัญชี Auth ไม่สำเร็จ: " + deleteAuthError.message }, 500);
      }

      return jsonResponse({ success: true, username, message: "ลบบัญชีสมาชิกสำเร็จ" });
    }

    return jsonResponse({ success: false, error: "ไม่รองรับ action นี้" }, 400);
  } catch (error) {
    console.error("team_admin error:", error);
    return jsonResponse({ success: false, error: "เกิดข้อผิดพลาดภายในระบบ" }, 500);
  }
});
