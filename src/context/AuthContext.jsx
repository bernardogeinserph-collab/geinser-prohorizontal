import{createContext,useContext,useEffect,useState,useRef}from'react'
import{supabase}from'../lib/supabase'
const AuthContext=createContext({})
export function AuthProvider({children}){
  const[user,setUser]=useState(null)
  const[perfil,setPerfil]=useState(null)
  const[loading,setLoading]=useState(true)
  const[fallo,setFallo]=useState('')
  const fetchedUid=useRef(null)
  const signOutTimer=useRef(null)
  useEffect(()=>{
    supabase.auth.getSession().then(({data:{session}})=>{
      setUser(session?.user??null)
      if(session?.user)fetchPerfil(session.user.id)
      else setLoading(false)
    })
    const{data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='TOKEN_REFRESHED')return
      if(event==='SIGNED_OUT'){
        signOutTimer.current=setTimeout(()=>{
          fetchedUid.current=null
          setUser(null);setPerfil(null);setLoading(false)
        },4000)
        return
      }
      if(signOutTimer.current){clearTimeout(signOutTimer.current);signOutTimer.current=null}
      setUser(p=>p?.id===session?.user?.id?p:session?.user??null)
      if(session?.user){
        if(session.user.id!==fetchedUid.current)fetchPerfil(session.user.id)
      }else{
        fetchedUid.current=null
        setPerfil(null);setLoading(false)
      }
    })
    return()=>{
      subscription.unsubscribe()
      if(signOutTimer.current)clearTimeout(signOutTimer.current)
    }
  },[])
  async function fetchPerfil(uid){
    fetchedUid.current=uid
    const{data,error}=await supabase.from('perfiles').select('*').eq('id',uid).maybeSingle()
    if(error){fetchedUid.current=null;setFallo('No pudimos cargar tu perfil. Revisa la conexión a internet.')}
    else if(!data)setFallo('Tu usuario no tiene un perfil asignado. Contacta al director.')
    else if(data.activo===false)setFallo('Tu usuario está desactivado. Contacta al director.')
    else{setFallo('');setPerfil(data)}
    setLoading(false)
  }
  async function signIn(email,password){
    const{error}=await supabase.auth.signInWithPassword({email,password})
    return{error}
  }
  async function signOut(){
    if(signOutTimer.current){clearTimeout(signOutTimer.current);signOutTimer.current=null}
    fetchedUid.current=null
    await supabase.auth.signOut()
    setUser(null);setPerfil(null);setFallo('')
  }
  return <AuthContext.Provider value={{fallo,user,perfil,loading,signIn,signOut}}>{children}</AuthContext.Provider>
}
export const useAuth=()=>useContext(AuthContext)
