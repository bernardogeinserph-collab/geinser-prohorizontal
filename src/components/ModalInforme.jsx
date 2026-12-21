import{useState,useEffect}from'react'
import{generarInforme,MESES}from'../lib/informe'
import{isoLocal}from'../lib/util'
const inp={width:'100%',padding:'9px 12px',border:'1.5px solid #e5e7eb',borderRadius:10,fontSize:14,boxSizing:'border-box',background:'#fff'}
const lab={display:'block',fontSize:12,fontWeight:700,color:'#374151',marginBottom:5}
export default function ModalInforme({cops,fijo,getDelegado,onClose}){
const h=new Date()
const[sel,setSel]=useState(fijo?.id||''),[tipo,setTipo]=useState('mes'),[mes,setMes]=useState(h.getMonth()),[anio,setAnio]=useState(h.getFullYear())
const[desde,setDesde]=useState(isoLocal(new Date(h.getFullYear(),0,1))),[hasta,setHasta]=useState(isoLocal()),[cartera,setCartera]=useState(true),[fotos,setFotos]=useState(true)
const clave='gz_concl_'+(sel||'todos')+'_'+(tipo==='rango'?desde+hasta:tipo==='mes'?anio+'-'+mes:anio);const leer=k=>{try{return localStorage.getItem(k)||''}catch(e){return''}}
const[concl,setConcl]=useState(''),[gen,setGen]=useState(false),[err,setErr]=useState('')
useEffect(()=>{setConcl(leer(clave))},[clave])
async function crear(){setErr('');if(!sel){setErr('Elige un edificio o el consolidado');return}setGen(true)
try{const todos=sel==='todos';await generarInforme({cops:todos?cops:cops.filter(c=>c.id===sel),todos,getDelegado,opciones:{tipo,mes,anio,desde,hasta},conclusiones:concl,incluirCartera:cartera,incluirFotos:fotos});onClose()}
catch(e){console.error(e);setErr('No se pudo generar el informe: '+e.message);setGen(false)}}
const T=(k,l)=><button type="button" onClick={()=>setTipo(k)} aria-pressed={tipo===k} style={{flex:1,background:tipo===k?'#1e6fae':'#fff',color:tipo===k?'#fff':'#4b5563',border:'1.5px solid '+(tipo===k?'#1e6fae':'#e5e7eb'),borderRadius:10,padding:'10px 4px',cursor:'pointer',fontWeight:700,fontSize:13}}>{l}</button>
return(<div role="dialog" aria-modal="true" aria-label="Informe de gestión" style={{position:'fixed',inset:0,background:'rgba(0,0,0,.5)',zIndex:2000,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
<div style={{background:'#fff',borderRadius:'20px 20px 0 0',padding:24,width:'100%',maxWidth:560,maxHeight:'92vh',overflowY:'auto',display:'grid',gap:14}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2 style={{fontSize:18,color:'#0d2d4a'}}>Informe de gestión{fijo?' — '+fijo.nombre:''}</h2><button onClick={onClose} aria-label="Cerrar" style={{border:'none',background:'#f3f4f6',borderRadius:99,width:34,height:34,fontSize:18,cursor:'pointer'}}>×</button></div>
{!fijo&&<label><span style={lab}>Edificio</span><select style={inp} value={sel} onChange={e=>setSel(e.target.value)}><option value="">Elige una opción</option><option value="todos">Consolidado de todos (para dirección)</option>{cops.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>}
<div style={{display:'flex',gap:8}}>{T('mes','Mensual')}{T('anio','Anual')}{T('rango','Otro periodo')}</div>
<div style={{display:'grid',gridTemplateColumns:tipo==='anio'?'1fr':'1fr 1fr',gap:10}}>
{tipo==='mes'&&<label><span style={lab}>Mes</span><select style={inp} value={mes} onChange={e=>setMes(+e.target.value)}>{MESES.map((m,i)=><option key={m} value={i}>{m}</option>)}</select></label>}
{tipo!=='rango'&&<label><span style={lab}>Año</span><select style={inp} value={anio} onChange={e=>setAnio(+e.target.value)}>{[0,1,2].map(i=><option key={i}>{h.getFullYear()-i}</option>)}</select></label>}
{tipo==='rango'&&<><label><span style={lab}>Desde</span><input type="date" style={inp} value={desde} onChange={e=>setDesde(e.target.value)}/></label><label><span style={lab}>Hasta</span><input type="date" style={inp} value={hasta} onChange={e=>setHasta(e.target.value)}/></label></>}</div>
<label><span style={lab}>Conclusiones y recomendaciones (opcional)</span><textarea style={{...inp,minHeight:90,resize:'vertical',fontFamily:'inherit'}} value={concl} onChange={e=>{setConcl(e.target.value);try{localStorage.setItem(clave,e.target.value)}catch(x){/* sin almacenamiento */}}} placeholder="Logros del periodo, decisiones que necesita el consejo, próximos pasos..."/></label>
{sel!=='todos'&&<div style={{display:'flex',gap:18,fontSize:13,flexWrap:'wrap'}}><label><input type="checkbox" checked={cartera} onChange={e=>setCartera(e.target.checked)}/> Incluir cartera</label><label><input type="checkbox" checked={fotos} onChange={e=>setFotos(e.target.checked)}/> Incluir fotos</label></div>}
{err&&<div role="alert" style={{background:'#fef2f2',color:'#b91c1c',borderRadius:8,padding:10,fontSize:13}}>{err}</div>}
<button onClick={crear} disabled={gen} style={{background:gen?'#9ca3af':'#0d2d4a',color:'#fff',border:'none',borderRadius:10,padding:13,fontWeight:700,fontSize:14,cursor:gen?'wait':'pointer'}}>{gen?'Preparando el informe...':'Descargar PDF'}</button>
</div></div>)}
