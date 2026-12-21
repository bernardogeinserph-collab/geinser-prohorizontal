import{diasHasta,aFecha}from'./fechas.js'
const larga=s=>aFecha(s).toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'})
const hace=n=>n===1?'hace 1 día':'hace '+n+' días'
const en=n=>n===0?'hoy':n===1?'mañana':'en '+n+' días'
// Una sola definicion de alertas para el panel, la pantalla de Alertas y el informe. u: 3 urgente, 2 atencion, 1 seguimiento
export function calcAlertas(D,cops,{hoy=new Date(),director=false}={}){
const nom=Object.fromEntries(cops.map(c=>[c.id,c.nombre])),a=[]
const add=(x,modulo,tipo,color,msg,sub,u,venc=false)=>a.push({cop:x.copropiedad_id,edificio:nom[x.copropiedad_id]||'',modulo,tipo,color,msg,sub,u,venc,id:x.id})
const R='#dc2626',A='#d97706',M='#7c3aed',C='#0891b2',Z='#1e6fae'
for(const x of D.contratos){if(x.estado==='Cancelado'||!x.fecha_vencimiento)continue
const d=diasHasta(x.fecha_vencimiento,hoy),m=(x.proveedor||'Contrato')+' — '+(x.servicio||'')
if(d<0)add(x,'contratos','Contrato vencido',R,m,'Venció '+hace(-d)+'. Renueva, termina o actualiza el registro',3,true)
else if(d<=90)add(x,'contratos','Contrato por vencer',A,m,'Vence '+en(d)+' ('+larga(x.fecha_vencimiento)+')',d<=15?3:d<=45?2:1)
const n=d-Number(x.dias_preaviso||0);if(d>=0&&Number(x.dias_preaviso)>0&&n<=20)add(x,'contratos','Aviso de terminación',M,m,n>=0?'Si no se va a renovar, notifica '+en(n):'El plazo de notificación venció '+hace(-n),n<=5?3:2)}
const ultimo={};for(const x of D.representacion_legal)if(x.fecha_vencimiento&&(!ultimo[x.copropiedad_id]||x.fecha_vencimiento>ultimo[x.copropiedad_id].fecha_vencimiento))ultimo[x.copropiedad_id]=x
for(const x of Object.values(ultimo)){const d=diasHasta(x.fecha_vencimiento,hoy),m='Representación legal — '+(x.representante||'')
if(d<0)add(x,'replegal','Representación vencida',R,m,'Venció '+hace(-d)+'. Tramita la renovación ante la alcaldía',3,true)
else if(d<=90)add(x,'replegal','Representación por vencer',A,m,'Vence '+en(d)+' ('+larga(x.fecha_vencimiento)+')',d<=15?3:d<=45?2:1)}
for(const x of D.polizas){if(!x.fin_vigencia)continue;const d=diasHasta(x.fin_vigencia,hoy),m='Póliza '+(x.aseguradora||'')+' '+(x.numero_poliza||'')
if(d<0){if(!D.polizas.some(p=>p.copropiedad_id===x.copropiedad_id&&p.fin_vigencia>x.fin_vigencia))add(x,'polizas','Póliza vencida',R,m,'Venció '+hace(-d)+'. Contacta al asesor de inmediato',3,true)}
else if(d<=40)add(x,'polizas','Póliza por vencer',A,m,'Vence '+en(d)+' ('+larga(x.fin_vigencia)+'). Contacta al asesor',d<=10?3:2)}
for(const x of D.tareas){if(['Completada','Cancelada'].includes(x.estado))continue
const d=diasHasta(x.fecha_limite,hoy);if(d!==null&&d<0)add(x,'tareas','Tarea vencida',R,x.titulo,'Venció '+hace(-d)+(x.responsable?' · '+x.responsable:''),3,true)
else if(d!==null&&d<=7)add(x,'tareas','Tarea por vencer',A,x.titulo,'Vence '+en(d),d<=2?3:2)
const r=diasHasta(x.fecha_alerta,hoy);if(r!==null&&r<=0&&!(d!==null&&d<=7))add(x,'tareas','Recordatorio',Z,x.titulo,'Recordatorio programado para el '+larga(x.fecha_alerta),2)
const lim=Number(x.alerta_inactividad_dias)||0;if(lim){const h=Array.isArray(x.historial)?x.historial:[];const s=-diasHasta(h.length?h[h.length-1].fecha:x.created_at,hoy);if(s>=lim)add(x,'tareas','Tarea sin avance',M,x.titulo,'Sin actividad '+hace(s)+' (límite: '+lim+')',2)}}
for(const x of D.mantenimientos){if(x.estado==='Cancelado'||(x.periodicidad==='Unico'&&x.estado==='Ejecutado'))continue
const d=diasHasta(x.proxima_fecha,hoy);if(d===null)continue;const m=x.area+(x.proveedor?' — '+x.proveedor:'')
if(d<0)add(x,'mantenimiento','Mantenimiento vencido',R,m,'Se pasó la fecha '+hace(-d)+' sin registrar la ejecución',3,true)
else if(d<=7)add(x,'mantenimiento','Mantenimiento próximo',A,m,'Programado para '+(d<=1?en(d):'el '+larga(x.proxima_fecha)),d<=2?3:2)}
for(const x of D.sgsst){if(x.completada||x.fecha_ejecutada)continue;const d=diasHasta(x.fecha_programada,hoy);if(d===null)continue
if(d<0)add(x,'sgsst','SG-SST atrasado',R,x.actividad,'Estaba programada '+hace(-d),3,true);else if(d<=7)add(x,'sgsst','SG-SST próximo',C,x.actividad,'Programada '+en(d),2)}
for(const x of D.pqrs){if(['Cerrada','Respondida'].includes(x.estado))continue;const s=-diasHasta(x.fecha_recepcion||x.created_at,hoy)
const v=s>15;add(x,'pqrs',v?'PQR sin respuesta':'PQR abierta',v?R:Z,(x.descripcion||'').slice(0,80),(x.unidad?'Unidad '+x.unidad+' · ':'')+'Recibida '+(s<=0?'hoy':hace(s)),v||x.prioridad==='Alta'?3:2,v)}
for(const x of D.servicios_publicos){if(x.estado!=='Pendiente'&&x.estado!=='Vencido')continue;const d=diasHasta(x.fecha_vencimiento,hoy);if(d===null||d>5)continue
add(x,'servicios',d<0?'Factura vencida':'Factura por pagar',d<0?R:A,x.servicio+' '+(x.periodo||''),d<0?'Venció '+hace(-d):'Vence '+en(d),d<=1?3:2,d<0)}
for(const x of D.cartera)if(x.estado==='En mora'&&Number(x.monto_deuda)>Number(x.monto_recuperado||0))add(x,'cartera','Cartera en mora',M,(x.unidad?'Unidad '+x.unidad+' — ':'')+(x.concepto||''),'Saldo $'+(Number(x.monto_deuda)-Number(x.monto_recuperado||0)).toLocaleString('es-CO'),1)
if(director)for(const c of cops){const d=diasHasta(c.fecha_vencimiento,hoy);if(d!==null&&d<=90)add({copropiedad_id:c.id,id:c.id},'contratos','Contrato de administración',d<0?R:A,c.nombre,d<0?'El contrato con Geinser venció '+hace(-d):'El contrato con Geinser vence '+en(d),d<=30?3:2,d<0)}
return a.sort((x,y)=>y.u-x.u||(y.venc-x.venc)||x.edificio.localeCompare(y.edificio))}
// Semaforo: gris cuando no hay informacion (antes aparecia verde)
export function semaforo(alertas,registros){if(!registros)return{k:'gris',c:'#9ca3af',t:'Sin información'};if(alertas.some(a=>a.venc))return{k:'rojo',c:'#dc2626',t:'Con vencidos'};if(alertas.some(a=>a.u>=2))return{k:'ambar',c:'#d97706',t:'Requiere atención'};return{k:'verde',c:'#059669',t:'Al día'}}
