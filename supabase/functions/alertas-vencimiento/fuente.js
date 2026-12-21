import{createClient}from"https://esm.sh/@supabase/supabase-js@2"
import{SMTPClient}from"https://deno.land/x/denomailer@1.6.0/mod.ts"
import{calcAlertas}from'../../../src/lib/alertas.js'
const env=k=>Deno.env.get(k)||'',APP='https://geinser-prohorizontal.vercel.app',USER=env('SMTP_USER')||'bernardo.geinserph@gmail.com'
const T=['tareas','contratos','polizas','mantenimientos','cartera','pqrs','sgsst','obras','representacion_legal','servicios_publicos','cotizaciones']
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const cuerpo=(nombre,al)=>{const g={};al.forEach(a=>(g[a.edificio]??=[]).push(a));const v=al.filter(a=>a.venc).length
return`<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;color:#374151;font-size:14px"><p style="text-align:center;border-bottom:3px solid #c9a227;padding:18px"><img src="${APP}/logo-geinser.png" alt="Geinser Prohorizontal" width="220"></p><p>${esc(nombre)}: hay ${al.length} asuntos por atender${v?`, ${v} de ellos vencidos`:''}.</p>${Object.entries(g).map(([e,l])=>`<h3 style="color:#0d2d4a;font-size:16px;margin:20px 0 6px">${esc(e)}</h3>`+l.map(a=>`<div style="border-left:4px solid ${a.color};padding:6px 12px;margin:6px 0;background:#f8fafc"><b>${esc(a.tipo)}</b>: ${esc(a.msg)}<br><span style="color:#6b7280;font-size:13px">${esc(a.sub)}</span></div>`).join('')).join('')}<p style="margin-top:22px"><a href="${APP}" style="background:#1e6fae;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none">Abrir la aplicación</a></p></div>`}
Deno.serve(async()=>{try{
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY')),todo=async t=>{let o=[],i=0;for(;;){const{data,error}=await db.from(t).select('*').order('id').range(i,i+999);if(error)throw error;o=o.concat(data);if(data.length<1000)return o;i+=1000}}
const[cops,perf,...r]=await Promise.all(['copropiedades','perfiles',...T].map(todo)),D=Object.fromEntries(T.map((t,i)=>[t,r[i]]))
const al=calcAlertas(D,cops,{director:true}).filter(a=>a.venc||a.u>=2),env1=[]
if(al.length)env1.push([env('DIRECTOR_EMAIL')||USER,'Director',al])
// Para que cada delegado reciba el suyo: secreto ALERTAS_A_DELEGADOS = si
if(env('ALERTAS_A_DELEGADOS')==='si')for(const p of perf.filter(p=>p.rol==='delegado'&&p.activo!==false&&p.email)){const ids=new Set(cops.filter(c=>c.delegado_id===p.id).map(c=>c.id)),l=al.filter(a=>ids.has(a.cop)&&a.tipo!=='Contrato de administración');if(l.length)env1.push([p.email,p.nombre,l])}
const res=[];for(const[to,n,l]of env1){try{const c=new SMTPClient({connection:{hostname:'smtp.gmail.com',port:465,tls:true,auth:{username:USER,password:env('SMTP_PASS')}}});await c.send({from:`Geinser Prohorizontal <${USER}>`,to,subject:`Geinser: ${l.length} asuntos por atender`,html:cuerpo(n,l)});await c.close();res.push(true)}catch(e){console.error(to,e);res.push(false)}}
return new Response(JSON.stringify({ok:res.every(Boolean),alertas:al.length,correos:res.length}),{headers:{'content-type':'application/json'}})}catch(e){console.error(e);return new Response(JSON.stringify({error:'No se pudo generar el reporte'}),{status:500})}})
