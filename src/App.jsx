import{BrowserRouter,Routes,Route,Navigate}from'react-router-dom'
import{AuthProvider,useAuth}from'./context/AuthContext'
import Login from'./pages/Login'
import Dashboard from'./pages/Dashboard'
import ResetPassword from'./pages/ResetPassword'

function PrivateRoute({children}){
  const{user,loading,fallo,signOut}=useAuth()
  if(loading)return <div style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100vh',background:'#0d2d4a',color:'rgba(255,255,255,0.5)',fontSize:14,fontFamily:'sans-serif'}}>Cargando...</div>
  if(user&&fallo)return <div style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100vh',background:'#0d2d4a',padding:20}}><div role="alert" style={{background:'#fff',borderRadius:16,padding:28,maxWidth:380,textAlign:'center'}}><p style={{marginBottom:18,color:'#0d2d4a',fontWeight:600}}>{fallo}</p><button onClick={()=>location.reload()} style={{padding:'10px 16px',marginRight:8,border:'none',borderRadius:10,background:'#1e6fae',color:'#fff',fontWeight:700,cursor:'pointer'}}>Reintentar</button><button onClick={signOut} style={{padding:'10px 16px',border:'none',borderRadius:10,background:'#f3f4f6',fontWeight:700,cursor:'pointer'}}>Cerrar sesión</button></div></div>
  return user?children:<Navigate to="/login" replace/>
}

export default function App(){
  return(
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login/>}/>
          <Route path="/reset-password" element={<ResetPassword/>}/>
          <Route path="/" element={<PrivateRoute><Dashboard/></PrivateRoute>}/>
          <Route path="*" element={<Navigate to="/" replace/>}/>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
