import{useState,useEffect,useCallback,useRef}from'react'
import{supabase}from'../lib/supabase'
import{limpiar}from'../lib/util'
export function useTable(tabla,filtros={}){
  const[data,setData]=useState([])
  const[loading,setLoading]=useState(true)
  const k=JSON.stringify(filtros)
  const load=useCallback(async()=>{
    setLoading(true)
    let q=supabase.from(tabla).select('*').order('created_at',{ascending:false})
    Object.entries(filtros).forEach(([key,val])=>{if(val)q=q.eq(key,val)})
    const{data:d,error:e}=await q
    if(!e)setData(d||[])
    setLoading(false)
  },[tabla,k])
  useEffect(()=>{load()},[load])
  // Un doble toque en Guardar reutiliza el envio en curso: no crea registros repetidos
  const enCurso=useRef(null)
  function insert(item){
    if(enCurso.current)return enCurso.current
    enCurso.current=(async()=>{
      const{data:d,error:e}=await supabase.from(tabla).insert(limpiar(item)).select().single()
      if(!e){setData(p=>[d,...p]);return{data:d,error:null}}
      console.error('INSERT error',tabla,e)
      return{data:null,error:e}
    })().catch(e=>({data:null,error:e})).finally(()=>{enCurso.current=null})
    return enCurso.current
  }
  async function update(id,item){
    const{data:d,error:e}=await supabase.from(tabla).update(limpiar(item)).eq('id',id).select().single()
    if(!e){setData(p=>p.map(x=>x.id===id?d:x));return{data:d,error:null}}
    console.error('UPDATE error',tabla,e)
    return{data:null,error:e}
  }
  async function remove(id){
    const{error:e}=await supabase.from(tabla).delete().eq('id',id)
    if(!e)setData(p=>p.filter(x=>x.id!==id))
    return{error:e}
  }
  return{data,loading,error:null,refetch:load,insert,update,remove}
}
