// ODV app – funzione "admin-users"
// Crea atlete, resetta codici, disattiva/riattiva. Solo l'admin può usarla.
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor,
// nome "admin-users", incolla questo file, e in Settings della funzione
// DISATTIVA "Verify JWT" (la verifica la facciamo qui dentro).
import { createClient } from "npm:@supabase/supabase-js@2";

const DOMAIN = "odv.example.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function randomCode(len = 6) {
  const digits = crypto.getRandomValues(new Uint32Array(len));
  return Array.from(digits, (d) => String(d % 10)).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    // chi chiama?
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: "Non autenticato" }, 401);
    const { data: me } = await admin.from("profiles").select("role").eq("id", userData.user.id).single();
    if (me?.role !== "admin") return json({ error: "Solo l'admin può farlo" }, 403);

    const body = await req.json();
    const action = body.action as string;

    if (action === "create") {
      const username = String(body.username ?? "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
      if (username.length < 2) return json({ error: "Nome utente non valido" }, 400);
      const code = body.code && String(body.code).length >= 6 ? String(body.code) : randomCode();
      const { data, error } = await admin.auth.admin.createUser({
        email: `${username}@${DOMAIN}`,
        password: code,
        email_confirm: true,
        user_metadata: { username, full_name: body.full_name ?? "", position: body.position ?? "" },
        app_metadata: { role: "athlete" },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ id: data.user.id, username, code });
    }

    if (action === "reset_code") {
      const code = body.code && String(body.code).length >= 6 ? String(body.code) : randomCode();
      const { error } = await admin.auth.admin.updateUserById(body.id, { password: code });
      if (error) return json({ error: error.message }, 400);
      return json({ code });
    }

    if (action === "set_active") {
      const active = !!body.active;
      const { error } = await admin.auth.admin.updateUserById(body.id, { ban_duration: active ? "none" : "876000h" });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ active }).eq("id", body.id);
      return json({ ok: true });
    }

    return json({ error: "Azione sconosciuta" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
