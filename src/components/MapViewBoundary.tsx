import {Component, type ReactNode} from 'react';

/** A deferred map failure must not replace the catalog, conversation or exploration state. */
export default class MapViewBoundary extends Component<{children:ReactNode;onBack:()=>void},{failed:boolean}> {
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <div className="ue-map-recovery" role="status"><p>No pudimos cargar el mapa geográfico.</p><small>Podés seguir explorando en Órbita. Si hay una actualización pendiente, recargá cuando quieras.</small><button type="button" onClick={this.props.onBack}>Volver a Órbita</button><button type="button" onClick={()=>window.location.reload()}>Recargar</button></div>;
 }
}
