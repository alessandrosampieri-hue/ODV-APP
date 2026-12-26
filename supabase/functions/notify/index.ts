// ODV app – funzione "notify": promemoria del lunedì (notifiche web push)
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor,
// nome "notify", incolla questo file, e in Settings della funzione DISATTIVA "Verify JWT".
// Le chiavi VAPID si creano da sole al primo uso e restano nella tabella privata app_secrets.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// data di oggi in Italia (YYYY-MM-DD) e giorno della settimana
function romeToday() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, weekday: g("weekday") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));

    // chiavi VAPID: create una volta sola
    let { data: row } = await db.from("app_secrets").select("value").eq("key", "vapid").maybeSingle();
    if (!row) {
      const keys = await webpush.generateVapidKeys({ extractable: true });
      const exported = await webpush.exportVapidKeys(keys);
      await db.from("app_secrets").insert({ key: "vapid", value: exported });
      row = { value: exported };
    }
    const vapidKeys = await webpush.importVapidKeys(row.value);
    const server = await webpush.ApplicationServer.new({ contactInformation: "mailto:noreply@odv.example.com", vapidKeys });

    if (body.action === "public_key") {
      return json({ key: await webpush.exportApplicationServerKey(vapidKeys) });
    }

    const send = async (userIds: string[], title: string, text: string) => {
      if (!userIds.length) return 0;
      const { data: subs } = await db.from("push_subscriptions").select("*").in("user_id", userIds);
      let n = 0;
      for (const s of subs ?? []) {
        try {
          await server.subscribe(s.subscription).pushTextMessage(JSON.stringify({ title, body: text, url: "/" }), {});
          n++;
        } catch (e) {
          if (e instanceof webpush.PushMessageError && e.isGone()) await db.from("push_subscriptions").delete().eq("id", s.id);
        }
      }
      return n;
    };

    // prova: manda una notifica a chi la chiede
    if (body.action === "test") {
      const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: u } = await db.auth.getUser(token);
      if (!u.user) return json({ error: "Non autenticato" }, 401);
      const n = await send([u.user.id], "ODV app", "Le notifiche funzionano 👍");
      return json({ sent: n });
    }

    // promemoria del lunedì (lanciato dal cron del database)
    if (body.action === "monday") {
      const { data: tok } = await db.from("app_secrets").select("value").eq("key", "cron_token").maybeSingle();
      if (!tok || tok.value?.token !== body.token) return json({ error: "Token non valido" }, 403);
      const { date, weekday } = romeToday();
      if (weekday !== "Mon" && !body.force) return json({ skipped: "non è lunedì" });
      const { data: athletes } = await db.from("profiles").select("id").eq("role", "athlete").eq("active", true);
      const { data: done } = await db.from("wellness").select("athlete_id").eq("date", date);
      const doneIds = new Set((done ?? []).map((d) => d.athlete_id));
      const todo = (athletes ?? []).map((a) => a.id).filter((id) => !doneIds.has(id));
      const second = body.round === 2;
      const n = await send(todo, "ODV app",
        second ? "Ultimo promemoria: manca il questionario wellness di oggi (1 minuto) 🙏" : "Buongiorno! È lunedì: compila il questionario wellness, ci vuole 1 minuto 💪");
      return json({ date, to: todo.length, sent: n });
    }

    return json({ error: "Azione sconosciuta" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
