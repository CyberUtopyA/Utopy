import {isTrustedStudioDV} from '../utopy/studioEntitlements';

/** Navigation to the existing workspace; Fundación verifies the same identity itself. */
export default function ExpansionVivaAccess({allLive,actorId}:{allLive:any[];actorId:string}){
  if(!actorId)return null;
  const latest=new Map<string,any>();
  for(const dv of allLive){
    if(!isTrustedStudioDV(dv)||dv.kind!=='utopy.commercial.opportunity'
      ||!Array.isArray(dv.attrs?.participants)||!dv.attrs.participants.includes(actorId)
      ||!/^proposal_[a-f0-9]{24}$/.test(String(dv.attrs?.proposalId||'')))continue;
    const prior=latest.get(dv.attrs.proposalId);
    if(!prior||Number(dv.meta?.version||0)>Number(prior.meta?.version||0))latest.set(dv.attrs.proposalId,dv);
  }
  return <details className="utopy-card"><summary>Expansión Viva</summary><p>Conectá una necesidad con las capacidades existentes. Propuestas, ejemplos y seguimiento con tu misma Identidad Viva.</p><a className="utopy-button" href="https://fundacion.utopy.live/mi-utopy?expansion=1">Abrir Expansión Viva <span aria-hidden="true">↗</span></a>{[...latest.values()].map(dv=><p key={dv.attrs.proposalId}><a href={'https://fundacion.utopy.live/mi-utopy?opportunity='+encodeURIComponent(dv.attrs.proposalId)}>Continuar propuesta <span aria-hidden="true">↗</span></a></p>)}</details>;
}
