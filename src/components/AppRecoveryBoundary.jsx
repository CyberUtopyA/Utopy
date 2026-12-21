import React from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
export default function AppRecoveryBoundary({children}){
 const location=useLocation(),navigate=useNavigate();
 const back=()=>window.history.state?.idx>0?navigate(-1):navigate(location.pathname==='/contrato'?'/skylines/administrar':'/market',{replace:true});
 return <Recovery route={location.key} back={back}>{children}</Recovery>;
}
class Recovery extends React.Component {
 state={failed:false,route:this.props.route};
 static getDerivedStateFromProps({route},state){return route===state.route?null:{route,failed:false};}
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error){console.error('[UTOPY] No se pudo mostrar la aplicación',error);}
 render(){
  if(!this.state.failed)return this.props.children;
  return <main role="alert" style={{maxWidth:480,margin:'12vh auto',padding:28,fontFamily:'system-ui',color:'#392c28',background:'#faf8f5',borderRadius:22}}><h1>No pudimos abrir esta vista</h1><p>Puede haber una actualización pendiente o un error de carga. Tus datos no se borraron.</p><button type="button" style={{padding:'12px 20px',borderRadius:20,cursor:'pointer'}} onClick={()=>window.location.reload()}>Volver a cargar</button><p><button type="button" onClick={this.props.back}>Volver a la vista anterior</button></p></main>;
 }
}
