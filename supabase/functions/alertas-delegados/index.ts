// supabase/functions/alertas-delegados/fuente.js
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

// src/lib/fechas.js
var aFecha = (s) => s ? new Date(String(s).length <= 10 ? s + "T00:00:00" : s) : null;
function diasHasta(s, hoy = /* @__PURE__ */ new Date()) {
  if (!s) return null;
  const a = aFecha(s), b = new Date(hoy);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((a - b) / 864e5);
}

// supabase/functions/alertas-delegados/reglas.js
var DIAS_SIN_GESTION = 7;
var DIAS_SIN_INGRESAR = 3;
var AVANCE_MINIMO = 70;
var DIA_CONSUMOS = 10;
var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var diaCo = (s) => !s ? null : String(s).length <= 10 ? String(s) : new Date(new Date(s).getTime() - 5 * 36e5).toISOString().slice(0, 10);
var larga = (s) => {
  const d = aFecha(s);
  return d.getDate() + " de " + MESES[d.getMonth()] + " de " + d.getFullYear();
};
var dias = (n) => n === 1 ? "1 día" : n + " días";
var en = (n) => n === 0 ? "hoy" : n === 1 ? "mañana" : "en " + n + " días";
var max = (l) => l.filter(Boolean).reduce((a, b) => b > a ? b : a, "") || null;
function pendientes(p, cops, D, actividad, hoy) {
  const H = aFecha(hoy), mias = cops.filter((c) => c.delegado_id === p.id), r = { inactivo: null, edificios: [], total: 0 };
  if (!mias.length) return r;
  const u = diaCo(actividad);
  if (!u) {
    if (!p.created_at || -diasHasta(diaCo(p.created_at), H) >= DIAS_SIN_INGRESAR) r.inactivo = { dias: null };
  } else {
    const n = -diasHasta(u, H);
    if (n >= DIAS_SIN_INGRESAR) r.inactivo = { dias: n, desde: larga(u) };
  }
  let mes = hoy.slice(0, 7);
  if (H.getDate() < DIA_CONSUMOS) {
    const d = new Date(H.getFullYear(), H.getMonth() - 1, 1);
    mes = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  for (const c of [...mias].sort((a, b) => a.nombre.localeCompare(b.nombre))) {
    const de = (t) => D[t].filter((x) => x.copropiedad_id === c.id);
    const contratos = de("contratos").filter((x) => x.estado !== "Cancelado" && x.fecha_vencimiento).map((x) => ({ d: diasHasta(x.fecha_vencimiento, H), x })).filter((o) => o.d <= 90).sort((a, b) => a.d - b.d).map(({ d, x }) => ({ titulo: [x.proveedor, x.servicio].filter(Boolean).join(" — ") || "Contrato", venc: d < 0, detalle: d < 0 ? "Venció hace " + dias(-d) + " (" + larga(x.fecha_vencimiento) + ")" : "Vence " + en(d) + " (" + larga(x.fecha_vencimiento) + ")" }));
    const tareas = de("tareas").filter((x) => !["Completada", "Cancelada"].includes(x.estado)).map((x) => {
      const h = Array.isArray(x.historial) ? x.historial : [], s = -diasHasta(max([...h.map((e) => diaCo(e.fecha)), diaCo(x.created_at)]), H), lim = Number(x.alerta_inactividad_dias) || DIAS_SIN_GESTION;
      const pg = Number(x.progreso) || 0, d = diasHasta(x.fecha_limite, H), sin = s >= lim, bajo = pg < AVANCE_MINIMO;
      return { sin, bajo, s, titulo: x.titulo, venc: d !== null && d < 0, detalle: [pg + " % de ejecución", sin && "sin gestión hace " + dias(s), d !== null && (d < 0 ? "venció hace " + dias(-d) : "vence " + en(d))].filter(Boolean).join(" · ") };
    }).filter((t) => t.sin || t.bajo).sort((a, b) => b.venc - a.venc || b.sin - a.sin || b.s - a.s);
    const ok = de("servicios_publicos").some((x) => ["Energia", "Agua", "Gas"].includes(x.servicio) && Number(x.consumo) > 0 && (max([x.fecha_factura, diaCo(x.created_at)]) || "").slice(0, 7) >= mes);
    const consumo = ok ? null : "Falta registrar el consumo de energía, agua o gas de " + MESES[mes.slice(5) - 1] + ".";
    const n = contratos.length + tareas.length + (consumo ? 1 : 0);
    if (n) r.edificios.push({ nombre: c.nombre, contratos, tareas, consumo });
    r.total += n;
  }
  if (r.inactivo) r.total++;
  return r;
}
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function correo(nombre, r, APP2) {
  const item = (t, d, v) => `<div style="border-left:4px solid ${v ? "#dc2626" : "#c9a227"};padding:7px 12px;margin:6px 0;background:#f8fafc"><b>${esc(t)}</b><br><span style="color:${v ? "#b91c1c" : "#4b5563"};font-size:13px">${esc(d)}</span></div>`;
  const sub = (t) => `<p style="margin:14px 0 4px;font-weight:bold;color:#1e6fae">${t}</p>`;
  const inac = r.inactivo ? `<div style="background:#fef3c7;border-radius:8px;padding:12px 14px;margin:14px 0">${r.inactivo.dias === null ? "Todavía no hay información registrada por usted en la aplicación." : `Hace ${dias(r.inactivo.dias)} que no registra información en la aplicación (última vez: ${r.inactivo.desde}).`} Por favor ingrese hoy y actualice sus edificios.</div>` : "";
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;color:#1f2937;font-size:15px;line-height:1.45"><p style="text-align:center;border-bottom:3px solid #c9a227;padding:14px;margin:0 0 16px"><img src="${APP2}/logo-geinser.png" alt="Geinser Prohorizontal" width="200"></p><p>Buenos días, ${esc(String(nombre || "").trim().split(/\s+/)[0])}. Estos son los pendientes de sus edificios para hoy:</p>${inac}${r.edificios.map((e) => `<h3 style="color:#0d2d4a;font-size:17px;margin:24px 0 4px;border-bottom:1px solid #e5e7eb;padding-bottom:4px">${esc(e.nombre)}</h3>` + (e.contratos.length ? sub("Contratos por vencer o vencidos") + e.contratos.map((c) => item(c.titulo, c.detalle, c.venc)).join("") : "") + (e.tareas.length ? sub(`Tareas sin gestión o con menos del ${AVANCE_MINIMO} % de ejecución`) + e.tareas.map((t) => item(t.titulo, t.detalle, t.venc)).join("") : "") + (e.consumo ? sub("Servicios públicos") + item("Consumo del mes", e.consumo, false) : "")).join("")}
<p style="margin:26px 0 10px"><a href="${APP2}" style="background:#1e6fae;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;display:inline-block">Abrir la aplicación</a></p><p style="color:#6b7280;font-size:13px">Cada pendiente sale de esta lista cuando lo actualiza en la aplicación. Si algo no corresponde a su edificio, responda este correo.</p></div>`;
}
var asunto = (r) => "Geinser: " + (r.total === 1 ? "1 pendiente" : r.total + " pendientes") + " en sus edificios";

// supabase/functions/alertas-delegados/fuente.js
var env = (k) => Deno.env.get(k) || "";
var APP = "https://geinser-prohorizontal.vercel.app";
var USER = env("SMTP_USER") || "bernardo.geinserph@gmail.com";
var J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
Deno.serve(async (req) => {
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const k = await db.from("config_privada").select("valor").eq("clave", "alertas_delegados").maybeSingle();
    if (!k.data?.valor || req.headers.get("x-clave") !== k.data.valor) return J({ error: "No autorizado" }, 403);
    const { modo } = await req.json().catch(() => ({}));
    const todo = async (t, o = "id") => {
      let r = [];
      for (let i = 0; ; i += 1e3) {
        const { data, error } = await db.from(t).select("*").order(o).range(i, i + 999);
        if (error) throw error;
        r = r.concat(data);
        if (data.length < 1e3) return r;
      }
    };
    const [cops, perf, act, contratos, tareas, servicios_publicos] = await Promise.all(["copropiedades", "perfiles", "actividad_usuarios", "contratos", "tareas", "servicios_publicos"].map((t) => todo(t)));
    const enviar = async (to, sub, html) => {
      const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: USER, password: env("SMTP_PASS") } } });
      await c.send({ from: `Geinser Prohorizontal <${USER}>`, to, subject: sub, html: html.replace(/\n/g, "") });
      await c.close();
    };
    let muestra = null;
    const hoy = diaCo((/* @__PURE__ */ new Date()).toISOString()), res = [];
    for (const p of perf.filter((p2) => p2.rol === "delegado" && p2.activo !== false && p2.email)) {
      const r = pendientes(p, cops, { contratos, tareas, servicios_publicos }, act.find((a) => a.id === p.id)?.ultima, hoy);
      const o = { delegado: p.nombre, total: r.total, inactivo: r.inactivo?.dias ?? null };
      res.push(o);
      if (r.total > (muestra?.r.total || 0)) muestra = { p, r };
      if (!r.total || modo !== "enviar") continue;
      const q = await db.from("alertas_enviadas").insert({ fecha: hoy, delegado_id: p.id, total: r.total });
      if (q.error) {
        o.estado = q.error.code === "23505" ? "ya enviado hoy" : "error";
        continue;
      }
      try {
        await enviar(p.email, asunto(r), correo(p.nombre, r, APP));
        o.estado = "enviado";
      } catch (e) {
        console.error(p.id, e);
        o.estado = "error";
        await db.from("alertas_enviadas").delete().eq("fecha", hoy).eq("delegado_id", p.id);
      }
    }
    if (modo === "muestra" && muestra) await enviar(env("DIRECTOR_EMAIL") || USER, "[Muestra] " + asunto(muestra.r), correo(muestra.p.nombre, muestra.r, APP));
    return J({ ok: !res.some((o) => o.estado === "error"), modo: modo || "revision", res });
  } catch (e) {
    console.error(e);
    return J({ error: "No se pudo generar la alerta" }, 500);
  }
});
