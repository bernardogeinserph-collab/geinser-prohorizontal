import{aFecha,isoLocal,traerDatos,diasHasta}from'./util'
import{calcAlertas,semaforo}from'./alertas'
export const MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
const AZ=[13,45,74],AB=[30,111,174],DO=[201,162,39],VE=[5,150,105],RO=[200,38,38],AM=[202,110,6],GR=[100,110,125],CL=[240,245,250]
const pesos=v=>'$'+Math.round(Number(v)||0).toLocaleString('es-CO')
const fc=s=>s?aFecha(s).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'}).replace(/ de /g,' '):'-'
const n1=(n,s,p)=>n+' '+(n===1?s:p)
export function periodo({tipo,mes,anio,desde,hasta}){
if(tipo==='mes')return{ini:new Date(anio,mes,1),fin:new Date(anio,mes+1,0,23,59,59),label:MESES[mes]+' de '+anio}
if(tipo==='anio')return{ini:new Date(anio,0,1),fin:new Date(anio,11,31,23,59,59),label:'Año '+anio,arch:'Anual '+anio}
return{ini:aFecha(desde),fin:new Date(hasta+'T23:59:59'),label:fc(desde)+' a '+fc(hasta)}}
function previo({ini,fin},tipo){
if(tipo==='mes')return{ini:new Date(ini.getFullYear(),ini.getMonth()-1,1),fin:new Date(ini.getTime()-1000)}
if(tipo==='anio')return{ini:new Date(ini.getFullYear()-1,0,1),fin:new Date(ini.getTime()-1000)}
const f=new Date(ini.getTime()-1000);return{ini:new Date(ini.getTime()-(fin-ini)-1000),fin:f}}
// Fecha real en que se cerro una tarea, segun su historial
export function cierre(t){if(!['Completada','Cancelada'].includes(t.estado))return null
const h=Array.isArray(t.historial)?t.historial:[];const c=[...h].reverse().find(x=>x.tipo==='completada'||x.nota==='Avance: 100%')
return aFecha(c?.fecha||h[h.length-1]?.fecha||t.updated_at||t.created_at)}
export function ejecuciones(m){const h=(Array.isArray(m.historial)?m.historial:[]).map(x=>({fecha:x.fecha,costo:Number(x.costo)||0,nota:x.nota||''}))
if(m.ultima_fecha&&!h.some(x=>x.fecha===m.ultima_fecha))h.push({fecha:m.ultima_fecha,costo:Number(m.costo)||0,nota:''})
return h.map(x=>({...x,area:m.area,proveedor:m.proveedor}))}
export function calcular(D,{ini,fin}){
const en=s=>{const d=s instanceof Date?s:aFecha(s);return!!d&&d>=ini&&d<=fin}
const tareas=D.tareas.map(t=>({...t,_c:cierre(t)})).filter(t=>aFecha(t.created_at)<=fin&&(!t._c||t._c>=ini))
.map(t=>({...t,_e:t._c&&t._c<=fin?t.estado:(t._c?'En curso al cierre':t.estado)}))
const validas=tareas.filter(t=>t._e!=='Cancelada'),comp=validas.filter(t=>t._e==='Completada')
const conLim=comp.filter(t=>t.fecha_limite),aTiempo=conLim.filter(t=>isoLocal(t._c)<=t.fecha_limite)
const ejec=D.mantenimientos.flatMap(ejecuciones).filter(x=>en(x.fecha)).sort((a,b)=>a.fecha<b.fecha?-1:1)
const pq=D.pqrs.filter(p=>en(p.fecha_recepcion||p.created_at)),pqR=pq.filter(p=>['Respondida','Cerrada'].includes(p.estado))
const tr=pqR.filter(p=>p.fecha_recepcion&&(p.fecha_respuesta||p.fecha_cierre)).map(p=>Math.max(0,Math.round((aFecha(p.fecha_respuesta||p.fecha_cierre)-aFecha(p.fecha_recepcion))/864e5)))
const sst=D.sgsst.filter(s=>en(s.fecha_programada)||en(s.fecha_ejecutada)),sstOk=sst.filter(s=>s.completada||s.fecha_ejecutada)
const serv=D.servicios_publicos.filter(s=>en(s.fecha_factura)),prim=D.polizas.filter(p=>en(p.inicio_vigencia))
const suma=(l,k)=>l.reduce((s,x)=>s+(Number(x[k])||0),0)
const costos=[['Tareas y reparaciones',suma(comp,'costo')],['Mantenimientos',suma(ejec,'costo')],['Servicios públicos',suma(serv,'valor')],['Primas de seguros',suma(prim,'costo_prima')]]
const obras=D.obras.filter(o=>o.estado!=='Cancelada'&&(!o.fecha_inicio||aFecha(o.fecha_inicio)<=fin)&&(o.estado!=='Finalizada'||en(o.updated_at)||en(o.fecha_fin_estimada)||en(o.fecha_inicio)))
const cot=D.cotizaciones.filter(c=>en(c.fecha_solicitud||c.created_at))
return{tareas,validas,comp,cumpl:validas.length?Math.round(comp.length/validas.length*100):null,aTiempo:conLim.length?Math.round(aTiempo.length/conLim.length*100):null,ejec,pq,pqR,resp:tr.length?Math.round(tr.reduce((a,b)=>a+b,0)/tr.length):null,sst,sstOk,serv,obras,cot,costos,total:costos.reduce((s,c)=>s+c[1],0)}}
async function foto(url){try{const r=await fetch(url);if(!r.ok)return null;const b=await createImageBitmap(await r.blob());const e=Math.min(1,900/Math.max(b.width,b.height));const c=document.createElement('canvas');c.width=b.width*e;c.height=b.height*e;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return{d:c.toDataURL('image/jpeg',0.8),w:c.width,h:c.height}}catch(e){return null}}
async function logo(){try{const b=await(await fetch('/logo-geinser.png')).blob();return await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)})}catch(e){return null}}

export async function generarInforme({cops,getDelegado,opciones,conclusiones='',incluirCartera=true,incluirFotos=true,todos=false}){
const[{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
const P=periodo(opciones);if(!P.ini||!P.fin||isNaN(P.ini)||isNaN(P.fin)||P.ini>P.fin)throw new Error('Revisa las fechas del periodo')
const uno=todos?null:cops[0],D=await traerDatos(uno?.id),LG=await logo()
const doc=new jsPDF({compress:true}),W=210,M=16,AN=W-2*M;let y=0,sec=0
const col=c=>doc.setTextColor(...c),font=(s,b)=>{doc.setFontSize(s);doc.setFont('helvetica',b?'bold':'normal')}
const titDoc=uno?uno.nombre:'Consolidado Geinser'
const cab=()=>{if(LG)doc.addImage(LG,'PNG',M,8,33,10.5,'logo','FAST');font(8,true);col(AZ);doc.text(doc.splitTextToSize(titDoc,100)[0],W-M,12,{align:'right'});font(8);col(GR);doc.text('Informe de gestión · '+P.label,W-M,16.5,{align:'right'});doc.setDrawColor(...DO);doc.setLineWidth(.5);doc.line(M,21,W-M,21);y=30}
const nueva=()=>{doc.addPage();cab()}
const cabe=h=>{if(y+h>278)nueva()}
const seccion=(t,h=32)=>{sec++;if(y>31)y+=5;cabe(h);doc.setFillColor(...AZ);doc.rect(M,y-4.6,1.8,6.6,'F');font(13,true);col(AZ);doc.text(sec+'. '+t,M+4.5,y+.4);y+=7}
const parrafo=(t,s=10,c=[45,55,70])=>{font(s);col(c);for(const l of doc.splitTextToSize(t,AN-2)){cabe(5);font(s);col(c);doc.text(l,M,y);y+=s*.49}y+=2}
const nota=t=>parrafo(t,8.5,GR)
const tabla=(head,body,o={})=>{autoTable(doc,{startY:y-2.5,head:[head],body,theme:'plain',margin:{left:M,right:M,top:28,bottom:20},styles:{font:'helvetica',fontSize:8.5,cellPadding:{top:1.8,bottom:1.8,left:2,right:2},textColor:[45,55,70],lineColor:[222,228,236],lineWidth:{bottom:.2},overflow:'linebreak'},headStyles:{fillColor:AZ,textColor:255,fontStyle:'bold'},rowPageBreak:'avoid',...o,
didParseCell:d=>{if(d.section==='head'&&o.columnStyles?.[d.column.index]?.halign)d.cell.styles.halign=o.columnStyles[d.column.index].halign
if(d.section==='body'&&!o.sinColor){const v=String(d.cell.raw?.content??d.cell.raw);if(/^(Completada|Al día|Vigente|Ejecutada|Respondida|Cerrada|Pagado|Finalizada|Aprobada)/.test(v)){d.cell.styles.textColor=VE;d.cell.styles.fontStyle='bold'}else if(/^(Vencid|Atrasad|Sin respuesta|Con vencidos)/.test(v)){d.cell.styles.textColor=RO;d.cell.styles.fontStyle='bold'}else if(/^(Vence |Por vencer|Requiere)/.test(v)){d.cell.styles.textColor=AM;d.cell.styles.fontStyle='bold'}}},
didDrawPage:d=>{if(d.pageNumber>1){const k=y;cab();y=k}}});y=doc.lastAutoTable.finalY+5}
const kpis=(L)=>{const n=4,g=4,w=(AN-g*(n-1))/n,h=22;L.forEach((k,i)=>{if(i%n===0){cabe(h+4);if(i)y+=h+g}const x=M+(i%n)*(w+g);doc.setFillColor(...CL);doc.roundedRect(x,y,w,h,1.5,1.5,'F');font(15,true);col(k.c||AZ);doc.text(String(k.v),x+3.5,y+8.5);font(8);col([60,70,85]);doc.text(k.l,x+3.5,y+13.6);if(k.d){font(7.5);col(GR);doc.text(k.d,x+3.5,y+18.4)}});y+=h+6}
const barras=(x,w,t,L,fmt=v=>String(v))=>{let q=y;font(9.5,true);col(AZ);doc.text(t,x,q);q+=5;const max=Math.max(...L.map(l=>l.v),1),et=36,vl=26;for(const l of L){font(8.5);col([60,70,85]);doc.text(l.l,x,q+3.2);const bw=w-et-vl;doc.setFillColor(...CL);doc.rect(x+et,q,bw,4.4,'F');if(l.v>0){doc.setFillColor(...(l.c||AB));doc.rect(x+et,q,Math.max(.8,bw*l.v/max),4.4,'F')}font(8.5,true);col(AZ);doc.text(fmt(l.v),x+et+bw+2,q+3.4);q+=7}return q+2}

// PORTADA
if(LG)doc.addImage(LG,'PNG',45,38,120,38.2,'logo','FAST')
doc.setFillColor(...AZ);doc.rect(0,112,W,74,'F');doc.setFillColor(...DO);doc.rect(0,186,W,1.6,'F')
font(12);doc.setTextColor(190,210,230);doc.text(uno?'INFORME DE GESTIÓN ADMINISTRATIVA':'INFORME CONSOLIDADO DE GESTIÓN',M+4,128)
font(24,true);doc.setTextColor(255);const tl=doc.splitTextToSize(uno?uno.nombre:'Todas las copropiedades',AN-8).slice(0,3);doc.text(tl,M+4,141)
font(14);doc.setTextColor(232,200,90);doc.text(P.label,M+4,178)
const dl=uno?(getDelegado?.(uno)||'Sin asignar'):null
font(10);let py=202;for(const[a,b]of uno?[['Dirección',[uno.direccion,uno.ciudad].filter(Boolean).join(', ')||'-'],['Unidades',String(uno.unidades||'-')],['Administrador delegado',dl],['Fecha de elaboración',fc(isoLocal())]]:[['Copropiedades',String(cops.length)],['Fecha de elaboración',fc(isoLocal())]]){col(GR);doc.setFont('helvetica','normal');doc.text(a,M+4,py);col(AZ);doc.setFont('helvetica','bold');doc.text(b,M+56,py);py+=8}
nueva()
const R=calcular(D,P),PR=calcular(D,previo(P,opciones.tipo))
const alert=calcAlertas(D,cops)
const variac=(a,b)=>b||a?'Periodo anterior: '+b:''
const nReg=Object.values(D).reduce((s,l)=>s+l.length,0)

if(!uno){// CONSOLIDADO PARA DIRECCION
const filas=cops.map(c=>{const d=Object.fromEntries(Object.entries(D).map(([k,l])=>[k,l.filter(x=>x.copropiedad_id===c.id)]));const al=alert.filter(a=>a.cop===c.id);return{c,r:calcular(d,P),al,s:semaforo(al,Object.values(d).reduce((s,l)=>s+l.length,0)),del:getDelegado?.(c)||'Sin asignar'}})
const ct=k=>filas.filter(f=>f.s.k===k).length
seccion('Resumen ejecutivo')
parrafo('Durante '+P.label.toLowerCase()+' la operación cubrió '+n1(cops.length,'copropiedad','copropiedades')+'. Se cerraron '+R.comp.length+' de '+R.validas.length+' tareas'+(R.cumpl!==null?' ('+R.cumpl+'%)':'')+', se ejecutaron '+n1(R.ejec.length,'mantenimiento','mantenimientos')+' y se respondieron '+R.pqR.length+' de '+R.pq.length+' PQR. Hoy '+n1(ct('rojo'),'edificio tiene','edificios tienen')+' asuntos vencidos y '+n1(ct('gris'),'no registra','no registran')+' información.')
kpis([{v:R.cumpl===null?'-':R.cumpl+'%',l:'Tareas cerradas',d:R.comp.length+' de '+R.validas.length},{v:R.ejec.length,l:'Mantenimientos',d:variac(R.ejec.length,PR.ejec.length)},{v:R.pqR.length+'/'+R.pq.length,l:'PQR respondidas'},{v:alert.filter(a=>a.venc).length,l:'Asuntos vencidos hoy',c:alert.some(a=>a.venc)?RO:VE}])
seccion('Estado por copropiedad')
tabla(['Copropiedad','Delegado','Tareas cerradas','Mant.','Vencidos','Costo del periodo','Estado hoy'],[...filas].sort((a,b)=>'rojo ambar gris verde'.indexOf(a.s.k)-'rojo ambar gris verde'.indexOf(b.s.k)).map(f=>[f.c.nombre,f.del,f.r.comp.length+' de '+f.r.validas.length,f.r.ejec.length,f.al.filter(a=>a.venc).length,pesos(f.r.total),f.s.t]),{columnStyles:{2:{halign:'center'},3:{halign:'center'},4:{halign:'center'},5:{halign:'right'}}})
seccion('Desempeño por delegado')
const g={};for(const f of filas){const k=g[f.del]??={e:0,c:0,v:0,m:0,x:0,s:0};k.e++;k.c+=f.r.comp.length;k.v+=f.r.validas.length;k.m+=f.r.ejec.length;k.x+=f.al.filter(a=>a.venc).length;if(f.s.k==='gris')k.s++}
tabla(['Delegado','Edificios','Tareas cerradas','Cumplimiento','Mantenimientos','Vencidos hoy','Edificios sin datos'],Object.entries(g).sort((a,b)=>b[1].x-a[1].x).map(([d,k])=>[d,k.e,k.c+' de '+k.v,k.v?Math.round(k.c/k.v*100)+'%':'-',k.m,k.x,k.s]),{columnStyles:Object.fromEntries([1,2,3,4,5,6].map(i=>[i,{halign:'center'}]))})
const v=alert.filter(a=>a.venc);if(v.length){seccion('Asuntos vencidos por resolver');tabla(['Copropiedad','Tipo','Asunto','Detalle'],v.map(a=>[a.edificio,a.tipo,a.msg,a.sub]),{sinColor:true,columnStyles:{0:{cellWidth:42},1:{cellWidth:34},2:{cellWidth:52}}})}
}else{// INFORME POR EDIFICIO
const venc=alert.filter(a=>a.venc)
seccion('Resumen ejecutivo')
const fr=[];if(R.validas.length)fr.push('se gestionaron '+n1(R.validas.length,'tarea','tareas')+', de las cuales '+R.comp.length+' quedaron cerradas ('+R.cumpl+'%)')
if(R.ejec.length)fr.push('se '+(R.ejec.length===1?'ejecutó 1 mantenimiento':'ejecutaron '+R.ejec.length+' mantenimientos'));if(R.pq.length)fr.push('se '+(R.pq.length===1?'recibió 1 PQR':'recibieron '+R.pq.length+' PQR')+' y '+(R.pqR.length===1?'1 fue respondida':R.pqR.length+' fueron respondidas'))
if(R.total)fr.push('se registraron costos por '+pesos(R.total))
parrafo(fr.length?'En el periodo '+(fr.length>1?fr.slice(0,-1).join('; ')+'; y '+fr[fr.length-1]:fr[0])+'. '+(venc.length?'A la fecha de elaboración hay '+n1(venc.length,'asunto vencido','asuntos vencidos')+' que requieren atención, detallados en la agenda.':'A la fecha de elaboración no hay asuntos vencidos registrados.'):'No hay gestión registrada en la plataforma para este periodo.')
kpis([{v:R.cumpl===null?'-':R.cumpl+'%',l:'Tareas cerradas',d:R.comp.length+' de '+R.validas.length},{v:R.aTiempo===null?'-':R.aTiempo+'%',l:'Cerradas a tiempo',d:R.aTiempo===null?'Sin fechas límite':''},{v:R.ejec.length,l:'Mantenimientos',d:variac(R.ejec.length,PR.ejec.length)},{v:R.pqR.length+'/'+R.pq.length,l:'PQR respondidas',d:R.resp!==null?'Promedio: '+n1(R.resp,'día','días'):''}])
seccion('Estado de cumplimiento')
const est=(l,f)=>{const x=l.filter(i=>i[f]).sort((a,b)=>a[f]<b[f]?1:-1)[0];if(!x)return['Sin registro','-'];const d=diasHasta(x[f]);return[d<0?'Vencida':d<=90?'Vence en '+d+' días':'Vigente',fc(x[f])]}
const act=D.contratos.filter(c=>c.estado!=='Cancelado'),cv=act.filter(c=>c.fecha_vencimiento&&diasHasta(c.fecha_vencimiento)<0).length,mv=venc.filter(a=>a.modulo==='mantenimiento').length,sv=venc.filter(a=>a.modulo==='sgsst').length
const po=est(D.polizas,'fin_vigencia'),rl=est(D.representacion_legal,'fecha_vencimiento')
tabla(['Aspecto','Estado hoy','Detalle'],[['Póliza de bienes comunes',po[0],po[1]==='-'?'No se ha registrado la póliza':'Vigencia hasta '+po[1]],['Representación legal',rl[0],rl[1]==='-'?'No se ha registrado el certificado':'Vigencia hasta '+rl[1]],
['Contratos de proveedores',!act.length?'Sin registro':cv?'Vencidos: '+cv:'Al día',act.length?n1(act.length,'contrato registrado','contratos registrados')+', '+pesos(act.reduce((s,c)=>s+(Number(c.valor)||0),0))+' en valores registrados':'-'],
['Plan de mantenimiento',!D.mantenimientos.length?'Sin registro':mv?'Vencidos: '+mv:'Al día',D.mantenimientos.length?n1(D.mantenimientos.length,'actividad en el plan','actividades en el plan'):'-'],
['SG-SST',!D.sgsst.length?'Sin registro':sv?'Atrasadas: '+sv:'Al día',R.sst.length?R.sstOk.length+' de '+R.sst.length+' actividades del periodo ejecutadas':'Sin actividades programadas en el periodo']],{columnStyles:{0:{cellWidth:52,fontStyle:'bold'},1:{cellWidth:42}}})
// Graficas
if(R.tareas.length||R.total||R.ejec.length)seccion('Indicadores de gestión',58)
const c=(k)=>R.tareas.filter(t=>t._e===k).length,w2=(AN-8)/2
if(R.tareas.length){const e1=barras(M,w2,'Tareas por estado',[{l:'Completadas',v:c('Completada'),c:VE},{l:'En progreso',v:c('En progreso')+c('En curso al cierre'),c:AB},{l:'Pendientes',v:c('Pendiente'),c:GR},{l:'Canceladas',v:c('Cancelada'),c:[185,190,200]}])
const pr=k=>{const l=R.validas.filter(t=>t.prioridad===k);return{l:'Prioridad '+k.toLowerCase(),v:l.length,c:k==='Alta'?RO:k==='Media'?AM:VE}}
const e2=barras(M+w2+8,w2,'Tareas por prioridad',['Alta','Media','Baja'].map(pr));y=Math.max(e1,e2)+3}
if(R.total){cabe(36);y=barras(M,AN,'Costos registrados en el periodo',R.costos.filter(x=>x[1]>0).map(x=>({l:x[0],v:x[1]})),pesos)+1;nota('Total registrado: '+pesos(R.total)+'. Corresponde a lo ingresado en la plataforma y no reemplaza los estados financieros.')}
if(P.fin-P.ini>62*864e5&&(R.comp.length||R.ejec.length)){const ms=[];for(let d=new Date(P.ini.getFullYear(),P.ini.getMonth(),1);d<=P.fin&&ms.length<14;d=new Date(d.getFullYear(),d.getMonth()+1,1)){const q={ini:d,fin:new Date(d.getFullYear(),d.getMonth()+1,0,23,59,59)},r=(x)=>x>=q.ini&&x<=q.fin;ms.push({l:MESES[d.getMonth()].slice(0,3),a:R.comp.filter(t=>r(t._c)).length,b:R.ejec.filter(x=>r(aFecha(x.fecha))).length})}
cabe(58);font(9.5,true);col(AZ);doc.text('Actividad mensual',M,y);doc.setFillColor(...AB);doc.rect(M+70,y-2.6,3,3,'F');font(8);col(GR);doc.text('Tareas cerradas',M+75,y);doc.setFillColor(...DO);doc.rect(M+104,y-2.6,3,3,'F');doc.text('Mantenimientos',M+109,y);y+=8
const mx=Math.max(1,...ms.flatMap(m=>[m.a,m.b])),pw=AN/ms.length,h=34;ms.forEach((m,i)=>{const x=M+i*pw,bw=Math.min(5,pw/3);[[m.a,AB],[m.b,DO]].forEach(([v,cc],j)=>{const q=h*v/mx,bx=x+pw/2-bw+j*(bw+.6);if(v){doc.setFillColor(...cc);doc.rect(bx,y+h-q,bw,q,'F');font(7);col(AZ);doc.text(String(v),bx+bw/2,y+h-q-1,{align:'center'})}});font(8);col(GR);doc.text(m.l,x+pw/2,y+h+4.5,{align:'center'})});doc.setDrawColor(200);doc.setLineWidth(.2);doc.line(M,y+h,W-M,y+h);y+=h+11}
// Detalle
if(R.tareas.length){seccion('Gestión de tareas');const ord={Completada:0,'En progreso':1,'En curso al cierre':1,Pendiente:2,Cancelada:3}
tabla(['Tarea','Prioridad','Estado','Límite','Cierre','Costo'],[...R.tareas].sort((a,b)=>ord[a._e]-ord[b._e]).map(t=>{const u=t._e!=='Cancelada'&&[...(Array.isArray(t.historial)?t.historial:[])].reverse().find(h=>h.tipo==='comentario'&&aFecha(h.fecha)<=P.fin);return[t.titulo+(u?'\n'+u.nota:''),t.prioridad||'-',t._e+(t._e==='En progreso'?' ('+(t.progreso||0)+'%)':''),fc(t.fecha_limite),t._c&&t._c<=P.fin?fc(isoLocal(t._c)):'-',Number(t.costo)?pesos(t.costo):'-']}),{columnStyles:{0:{cellWidth:66},5:{halign:'right'}}})}
if(D.mantenimientos.length){seccion('Mantenimientos');if(R.ejec.length)tabla(['Ejecutado','Área o sistema','Proveedor','Observación','Costo'],R.ejec.map(x=>[fc(x.fecha),x.area||'-',x.proveedor||'-',x.nota||'-',x.costo?pesos(x.costo):'-']),{columnStyles:{4:{halign:'right'}}});else nota('No se registraron ejecuciones en el periodo.')
const pg=D.mantenimientos.filter(m=>m.proxima_fecha&&m.estado!=='Cancelado').sort((a,b)=>a.proxima_fecha<b.proxima_fecha?-1:1);if(pg.length){cabe(25);font(9.5,true);col(AZ);doc.text('Próximas ejecuciones',M,y);y+=5;tabla(['Área o sistema','Periodicidad','Próxima fecha','Estado hoy'],pg.map(m=>{const d=diasHasta(m.proxima_fecha);return[m.area,m.periodicidad||'-',fc(m.proxima_fecha),d<0?'Vencido hace '+n1(-d,'día','días'):d<=30?'Vence en '+n1(d,'día','días'):'Al día']}))}}
if(R.pq.length){seccion('Peticiones, quejas y reclamos');tabla(['Recibida','Tipo','Unidad','Asunto','Estado'],R.pq.map(p=>[fc(p.fecha_recepcion||isoLocal(aFecha(p.created_at))),p.tipo||'-',p.unidad||'-',p.descripcion||'-',p.estado||'-']),{columnStyles:{3:{cellWidth:76}}});nota('Por protección de datos personales no se publican los nombres de los solicitantes.')}
if(act.length){seccion('Contratos de proveedores');tabla(['Proveedor','Servicio','Valor','Vence','Estado hoy'],act.map(x=>{const d=diasHasta(x.fecha_vencimiento);return[x.proveedor||'-',x.servicio||'-',x.valor?pesos(x.valor):'-',fc(x.fecha_vencimiento),d===null?'Sin fecha':d<0?'Vencido':d<=90?'Vence en '+n1(d,'día','días'):'Vigente']}),{columnStyles:{2:{halign:'right'}}})}
if(D.polizas.length||D.representacion_legal.length){seccion('Seguros y representación legal')
if(D.polizas.length)tabla(['Aseguradora','Póliza No.','Vigencia','Valor asegurado','Prima'],D.polizas.map(x=>[x.aseguradora||'-',x.numero_poliza||'-',fc(x.inicio_vigencia)+' a '+fc(x.fin_vigencia),pesos(x.valor_asegurado),pesos(x.costo_prima)]),{columnStyles:{3:{halign:'right'},4:{halign:'right'}}})
if(D.representacion_legal.length)tabla(['Representante legal','Registro','Entidad','Vigencia'],D.representacion_legal.map(x=>[x.representante||'-',x.numero_registro||'-',x.entidad||'-',fc(x.fecha_inicio)+' a '+fc(x.fecha_vencimiento)]))}
if(incluirCartera&&D.cartera.length){seccion('Cartera');const ab=D.cartera.filter(x=>x.estado!=='Recuperado'&&x.estado!=='Castigado'),sd=x=>Math.max(0,(Number(x.monto_deuda)||0)-(Number(x.monto_recuperado)||0))
parrafo('Saldo pendiente registrado a la fecha: '+pesos(ab.reduce((s,x)=>s+sd(x),0))+' en '+n1(ab.length,'obligación','obligaciones')+'. Recuperado acumulado: '+pesos(D.cartera.reduce((s,x)=>s+(Number(x.monto_recuperado)||0),0))+'.')
const g={};D.cartera.forEach(x=>{const k=g[x.estado||'Sin estado']??={n:0,d:0,r:0,s:0};k.n++;k.d+=Number(x.monto_deuda)||0;k.r+=Number(x.monto_recuperado)||0;k.s+=sd(x)});tabla(['Etapa de cobro','Casos','Deuda','Recuperado','Saldo'],Object.entries(g).map(([k,v])=>[k,v.n,pesos(v.d),pesos(v.r),pesos(v.s)]),{columnStyles:{1:{halign:'center'},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'}}});nota('Se presenta agrupada, sin identificar unidades ni deudores.')}
if(R.sst.length){seccion('Seguridad y salud en el trabajo');tabla(['Actividad','Programada','Ejecutada','Responsable','Estado'],R.sst.map(s=>[s.actividad||'-',fc(s.fecha_programada),fc(s.fecha_ejecutada),s.responsable||'-',s.completada||s.fecha_ejecutada?'Ejecutada':diasHasta(s.fecha_programada)<0?'Atrasada':'Programada']))}
if(R.obras.length){seccion('Obras y mejoras');tabla(['Obra','Contratista','Avance','Valor del contrato','Fin estimado','Estado'],R.obras.map(o=>[o.nombre||'-',o.contratista||'-',(o.porcentaje_avance||0)+'%',pesos(o.valor_contrato),fc(o.fecha_fin_estimada),o.estado||'-']),{columnStyles:{2:{halign:'center'},3:{halign:'right'}}})}
if(R.cot.length){seccion('Cotizaciones');tabla(['Solicitada','Descripción','Proveedor','Valor','Estado'],R.cot.map(x=>[fc(x.fecha_solicitud),x.descripcion||'-',x.proveedor||'-',Number(x.valor)?pesos(x.valor):'-',x.aprobada?'Aprobada':x.estado||'-']),{columnStyles:{3:{halign:'right'}}})}
if(R.serv.length){seccion('Servicios públicos');tabla(['Servicio','Periodo','Consumo','Valor','Estado'],R.serv.map(s=>[s.servicio,s.periodo||fc(s.fecha_factura),(s.consumo||0)+' '+(s.unidad_consumo||''),pesos(s.valor),s.estado||'-']),{columnStyles:{2:{halign:'right'},3:{halign:'right'}}})}
const ag=alert.filter(a=>a.modulo!=='cartera'&&(a.venc||a.u>=1));if(ag.length){seccion('Agenda: vencidos y próximos vencimientos');tabla(['Tipo','Asunto','Detalle'],ag.map(a=>[a.tipo,a.msg,a.sub]),{sinColor:true,columnStyles:{0:{cellWidth:46},1:{cellWidth:62}}})}
// Fotos
if(incluirFotos){const L=[];R.tareas.forEach(t=>(Array.isArray(t.fotos)?t.fotos:[]).forEach((u,i)=>L.push([t.titulo,u,i])));D.mantenimientos.forEach(m=>{if(m.evidencia&&ejecuciones(m).some(x=>R.ejec.some(e=>e.fecha===x.fecha&&e.area===m.area)))L.push(['Mantenimiento: '+m.area,m.evidencia])});R.sst.forEach(s=>s.evidencia&&L.push(['SG-SST: '+s.actividad,s.evidencia]));R.obras.forEach(o=>o.evidencia&&L.push(['Obra: '+o.nombre,o.evidencia]))
// Primero una foto de cada tarea, luego la segunda, etc.
const mx=opciones.tipo==='mes'?30:40,U=L.map((x,k)=>[k,x]).sort((a,b)=>(a[1][2]||0)-(b[1][2]||0)||a[0]-b[0]).slice(0,mx).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),im=[];for(let i=0;i<U.length;i+=4)im.push(...await Promise.all(U.slice(i,i+4).map(x=>foto(x[1]))))
const ok=U.map((x,i)=>[x[0],im[i]]).filter(x=>x[1]);if(ok.length){seccion('Registro fotográfico',80);const w=(AN-6)/2,h=58;ok.forEach(([t,f],i)=>{if(i%2===0){if(i)y+=h+12;cabe(h+10)}const x=M+(i%2)*(w+6);doc.setFillColor(...CL);doc.rect(x,y,w,h,'F');const e=Math.min(w/f.w,h/f.h);doc.addImage(f.d,'JPEG',x+(w-f.w*e)/2,y+(h-f.h*e)/2,f.w*e,f.h*e);font(8.5);col([45,55,70]);doc.text(doc.splitTextToSize(t,w)[0],x,y+h+4.5)});y+=h+11}
const om=L.length-ok.length;if(om>0)nota('Hay '+n1(om,'fotografía adicional','fotografías adicionales')+' en la plataforma que no se '+(om===1?'incluyó':'incluyeron')+' en este documento.')}
}
if(conclusiones.trim()){seccion('Conclusiones y recomendaciones');conclusiones.trim().split(/\n+/).forEach(t=>parrafo(t))}
if(uno){cabe(32);y+=18;doc.setDrawColor(120);doc.setLineWidth(.3);doc.line(M,y,M+74,y);doc.line(W-M-74,y,W-M,y);font(9.5,true);col(AZ);doc.text(dl==='Sin asignar'?' ':dl,M,y+5);doc.text('Representante legal',W-M-74,y+5);font(8.5);col(GR);doc.text('Administrador delegado',M,y+9.5);doc.text('Geinser Prohorizontal S.A.S.',W-M-74,y+9.5)}
const n=doc.getNumberOfPages();for(let i=2;i<=n;i++){doc.setPage(i);font(8);col(GR);doc.text('Geinser Prohorizontal · Elaborado el '+fc(isoLocal()),M,289);doc.text('Página '+i+' de '+n,W-M,289,{align:'right'})}
doc.setProperties({title:'Informe de gestión - '+titDoc+' - '+P.label,author:'Geinser Prohorizontal'})
const limpio=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'_')
doc.save('Informe_'+limpio(titDoc)+'_'+limpio(P.arch||P.label)+'.pdf');return{paginas:n,registros:nReg}}
