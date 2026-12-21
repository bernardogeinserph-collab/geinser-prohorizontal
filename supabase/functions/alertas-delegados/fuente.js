import{createClient}from'https://esm.sh/@supabase/supabase-js@2'
import{SMTPClient}from'https://deno.land/x/denomailer@1.6.0/mod.ts'
import{pendientes,correo,asunto,diaCo}from'./reglas.js'
const env=k=>Deno.env.get(k)||'',APP='https://geinser-prohorizontal.vercel.app',USER=env('SMTP_USER')||'bernardo.geinserph@gmail.com'
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json'}})
// Solo la programacion de la base puede llamarla (clave privada). modo: 'revision' no envia; 'muestra' escribe solo al director; 'enviar' envia una sola vez al dia por delegado
Deno.serve(async req=>{try{
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'))
const k=await db.from('config_privada').select('valor').eq('clave','alertas_delegados').maybeSingle()
if(!k.data?.valor||req.headers.get('x-clave')!==k.data.valor)return J({error:'No autorizado'},403)
const{modo}=await req.json().catch(()=>({}))
const todo=async(t,o='id')=>{let r=[];for(let i=0;;i+=1000){const{data,error}=await db.from(t).select('*').order(o).range(i,i+999);if(error)throw error;r=r.concat(data);if(data.length<1000)return r}}
const[cops,perf,act,contratos,tareas,servicios_publicos]=await Promise.all(['copropiedades','perfiles','actividad_usuarios','contratos','tareas','servicios_publicos'].map(t=>todo(t)))
const enviar=async(to,sub,html)=>{const c=new SMTPClient({connection:{hostname:'smtp.gmail.com',port:465,tls:true,auth:{username:USER,password:env('SMTP_PASS')}}})
await c.send({from:`Geinser Prohorizontal <${USER}>`,to,subject:sub,html:html.replace(/\n/g,'')});await c.close()}
let muestra=null
const hoy=diaCo(new Date().toISOString()),res=[]
for(const p of perf.filter(p=>p.rol==='delegado'&&p.activo!==false&&p.email)){
const r=pendientes(p,cops,{contratos,tareas,servicios_publicos},act.find(a=>a.id===p.id)?.ultima,hoy)
const o={delegado:p.nombre,total:r.total,inactivo:r.inactivo?.dias??null};res.push(o)
if(r.total>(muestra?.r.total||0))muestra={p,r}
if(!r.total||modo!=='enviar')continue
const q=await db.from('alertas_enviadas').insert({fecha:hoy,delegado_id:p.id,total:r.total});if(q.error){o.estado=q.error.code==='23505'?'ya enviado hoy':'error';continue}
try{await enviar(p.email,asunto(r),correo(p.nombre,r,APP));o.estado='enviado'}
catch(e){console.error(p.id,e);o.estado='error';await db.from('alertas_enviadas').delete().eq('fecha',hoy).eq('delegado_id',p.id)}}
// 'muestra': copia al director del correo de un delegado, para revisarlo
if(modo==='muestra'&&muestra)await enviar(env('DIRECTOR_EMAIL')||USER,'[Muestra] '+asunto(muestra.r),correo(muestra.p.nombre,muestra.r,APP))
return J({ok:!res.some(o=>o.estado==='error'),modo:modo||'revision',res})}catch(e){console.error(e);return J({error:'No se pudo generar la alerta'},500)}})
