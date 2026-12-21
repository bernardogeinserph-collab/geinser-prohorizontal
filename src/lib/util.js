import{supabase}from'./supabase'
export{isoLocal,aFecha,diasHasta,sumarMeses}from'./fechas'
const NUM=['valor','monto_deuda','monto_recuperado','costo','progreso','valor_asegurado','costo_prima','dias_preaviso','alerta_inactividad_dias','consumo','lectura_anterior','lectura_actual','valor_contrato','porcentaje_avance','unidades','honorarios']
// La base de datos rechaza textos vacios en campos de fecha o numero
export function limpiar(o){const r={};for(const[k,v]of Object.entries(o)){const fecha=/fecha|_vigencia$/.test(k);if(v===''&&fecha)r[k]=null;else if(NUM.includes(k))r[k]=v===''||v===null||v===undefined?0:Number(v)||0;else r[k]=v}return r}
export async function comprimir(file,max=1600){
if(!file.type?.startsWith('image/'))return file
try{const b=await createImageBitmap(file);const e=Math.min(1,max/Math.max(b.width,b.height));const c=document.createElement('canvas');c.width=Math.round(b.width*e);c.height=Math.round(b.height*e);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height)
const bl=await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));if(!bl)return file
return new File([bl],'foto.jpg',{type:'image/jpeg'})}catch(e){return file}}
// Sube un archivo y devuelve {url} o {error}
export async function subir(carpeta,file){
const f=await comprimir(file);if(f.size>15*1024*1024)return{error:'El archivo supera 15 MB'}
const path=carpeta+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,7)+'.'+(f.name.split('.').pop()||'bin').toLowerCase()
const{error}=await supabase.storage.from('geinser-fotos').upload(path,f,{upsert:true})
if(error)return{error:error.message}
return{url:supabase.storage.from('geinser-fotos').getPublicUrl(path).data.publicUrl}}
// Trae todas las filas aunque pasen de 1000
export async function traerTodo(tabla,filtro){let out=[],i=0;for(;;){let q=supabase.from(tabla).select('*').order('id').range(i,i+999);if(filtro)q=q.eq(filtro[0],filtro[1]);const{data,error}=await q;if(error)throw new Error(tabla+': '+error.message);out=out.concat(data||[]);if(!data||data.length<1000)return out;i+=1000}}
export const TABLAS=['tareas','contratos','polizas','mantenimientos','cartera','pqrs','sgsst','obras','representacion_legal','servicios_publicos','cotizaciones']
export async function traerDatos(copId){const r=await Promise.all(TABLAS.map(t=>traerTodo(t,copId?['copropiedad_id',copId]:null)));return Object.fromEntries(TABLAS.map((t,i)=>[t,r[i]]))}
