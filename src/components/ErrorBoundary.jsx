import{Component}from'react'
export default class ErrorBoundary extends Component{
state={err:null}
static getDerivedStateFromError(err){return{err}}
componentDidCatch(e,i){console.error('Error en pantalla',this.props.donde,e,i)}
componentDidUpdate(p){if(p.donde!==this.props.donde&&this.state.err)this.setState({err:null})}
render(){if(!this.state.err)return this.props.children
return(<div role="alert" style={{background:'#fff',border:'1.5px solid #fca5a5',borderRadius:14,padding:24,maxWidth:520}}>
<h2 style={{fontSize:18,color:'#0d2d4a',marginBottom:8}}>Esta sección tuvo un problema</h2>
<p style={{fontSize:14,color:'#4b5563',marginBottom:14}}>La información guardada no se perdió. Intenta de nuevo o entra a otro módulo. Si se repite, envía este mensaje al administrador de la app:</p>
<code style={{display:'block',background:'#f9fafb',padding:10,borderRadius:8,fontSize:12,marginBottom:14,wordBreak:'break-word'}}>{this.props.donde}: {String(this.state.err?.message||this.state.err)}</code>
<button onClick={()=>this.setState({err:null})} style={{background:'#1e6fae',color:'#fff',border:'none',borderRadius:10,padding:'10px 18px',fontWeight:700,cursor:'pointer'}}>Intentar de nuevo</button></div>)}}
