// Gestion de delegados. SOLO un director activo puede usarla.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
const env = (k: string) => Deno.env.get(k) || "";
const SMTP_USER = env("SMTP_USER") || "bernardo.geinserph@gmail.com";
const APP = "https://geinser-prohorizontal.vercel.app";
const cors = { "Access-Control-Allow-Origin": APP, "Vary": "Origin", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const correoOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
function clave() { const a = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; return [...crypto.getRandomValues(new Uint8Array(12))].map((n) => a[n % a.length]).join("") + "7k!"; }
async function enviar(to: string, subject: string, titulo: string, cuerpo: string) {
  try {
    const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: SMTP_USER, password: env("SMTP_PASS") } } });
    await c.send({ from: `Geinser Prohorizontal <${SMTP_USER}>`, to, subject, html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e5e7eb"><div style="padding:22px;text-align:center;border-bottom:3px solid #c9a227"><img src="${APP}/logo-geinser.png" alt="Geinser Prohorizontal" width="240"></div><div style="padding:24px;font-size:14px;color:#374151"><h2 style="font-size:18px;color:#0d2d4a">${titulo}</h2>${cuerpo}<p style="margin-top:20px"><a href="${APP}" style="background:#1e6fae;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none">Ingresar a la aplicación</a></p></div></div>` });
    await c.close(); return { ok: true };
  } catch (e) { return { ok: false, error: String(e) }; }
}
const credenciales = (n: string, e: string, p: string, cop: string) => `<p>Hola ${esc(n)}:</p><p>Tienes acceso como administrador delegado en la plataforma de Geinser Prohorizontal.</p><p>Correo: <b>${esc(e)}</b><br>Contraseña temporal: <b>${esc(p)}</b></p>${cop ? `<p>Copropiedades a tu cargo: <b>${esc(cop)}</b></p>` : ""}<p>Ingresa por el acceso Delegado y cambia la contraseña en Mi Perfil.</p>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: quien } = await db.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
    const { data: yo } = quien?.user ? await db.from("perfiles").select("rol,activo").eq("id", quien.user.id).maybeSingle() : { data: null };
    if (yo?.rol !== "director" || yo.activo === false) return json({ error: "Solo el director puede realizar esta acción" }, 403);

    const b = await req.json();
    const email = String(b.email || "").trim().toLowerCase();
    const delegado = async (id: string) => {
      const { data } = await db.from("perfiles").select("id,nombre,email,rol").eq("id", id).maybeSingle();
      if (!data) throw new Error("No se encontró el delegado");
      if (data.rol === "director") throw new Error("La cuenta del director no se modifica desde aquí");
      return data;
    };
    if (b.notificar_asignacion) {
      const { data: p } = await db.from("perfiles").select("nombre,email").ilike("email", email).maybeSingle();
      if (!p) throw new Error("El correo no pertenece a un usuario registrado");
      return json(await enviar(p.email, "Te asignaron una copropiedad - Geinser", "Nueva copropiedad asignada", `<p>Hola ${esc(p.nombre)}:</p><p>Quedaste a cargo de <b>${esc(b.copropiedad)}</b>. Ya puedes consultarla y registrar su gestión.</p>`));
    }
    if (b.actualizar_delegado) {
      const p = await delegado(b.id);
      if (!b.nombre || !correoOk(email)) throw new Error("Revisa el nombre y el correo");
      const cambia = String(p.email).toLowerCase() !== email;
      if (cambia) { const { error } = await db.auth.admin.updateUserById(p.id, { email, email_confirm: true }); if (error) throw error; }
      const { error } = await db.from("perfiles").update({ nombre: b.nombre, email, telefono: b.telefono || "" }).eq("id", p.id);
      if (error) throw error;
      return json({ ok: true, email_cambiado: cambia });
    }
    if (b.reenviar_invitacion) {
      const p = await delegado(b.user_id);
      const temporal = clave();
      const { error } = await db.auth.admin.updateUserById(p.id, { password: temporal });
      if (error) throw error;
      const { data: cops } = await db.from("copropiedades").select("nombre").eq("delegado_id", p.id);
      const r = await enviar(p.email, "Tu acceso a Geinser Prohorizontal", "Acceso a la plataforma", credenciales(p.nombre, p.email, temporal, (cops || []).map((c) => c.nombre).join(", ")));
      return json({ ok: true, correo_enviado: r.ok, correo_error: r.error || null, password_temporal: temporal });
    }
    if (!b.nombre || !correoOk(email) || String(b.password || "").length < 8) throw new Error("Escribe nombre, un correo válido y una contraseña de mínimo 8 caracteres");
    const { data: u, error: eU } = await db.auth.admin.createUser({ email, password: b.password, email_confirm: true });
    if (eU) throw new Error(/already/i.test(eU.message) ? "Ya existe un usuario con ese correo" : eU.message);
    const { error: eP } = await db.from("perfiles").upsert({ id: u.user.id, nombre: b.nombre, email, telefono: b.telefono || "", rol: "delegado", activo: true });
    if (eP) { await db.auth.admin.deleteUser(u.user.id); throw eP; }
    let cop = "";
    if (b.copropiedad_id) { const { data } = await db.from("copropiedades").update({ delegado_id: u.user.id }).eq("id", b.copropiedad_id).select("nombre").maybeSingle(); cop = data?.nombre || ""; }
    const r = await enviar(email, "Tu acceso a Geinser Prohorizontal", "Bienvenido al equipo", credenciales(b.nombre, email, b.password, cop));
    return json({ ok: true, id: u.user.id, correo_enviado: r.ok, correo_error: r.error || null });
  } catch (e) { return json({ error: (e as Error)?.message || String(e) }, 400); }
});
