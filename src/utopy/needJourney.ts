import {readCapabilityContracts} from '../mt/utopy.symbiosis';
import {mtLiveSnapshot} from '../mt/mt.liveStore';
import {publishAuthorizedDV,verifyAuthorizedDV} from './authorizedPublish';
import {resolveCurrentIdentityContext} from './identityContext';
import {needRecord,proposalRecord,agreementEvent,projectAgreement,termsHash,schemas} from './needContracts.mjs';

export async function verifiedNeedRecords(allLive:any[]){
 const records=allLive.filter(dv=>Object.values(schemas).includes(dv?.attrs?.schema));
 const checks=await Promise.all(records.map(async dv=>{
  const proof=await verifyAuthorizedDV(dv,allLive);
  if(!proof.accepted||proof.proof!=='verified')return null;
  if(dv.attrs.schema===schemas.proposal){const {needId,requester,proposer,steps,conditions,price,partial}=dv.attrs;
   if(!Array.isArray(steps)||!steps.length||dv.meta.authority!==proposer||await termsHash({needId,requester,proposer,steps,conditions,price,partial})!==dv.attrs.termsHash)return null;
   const expected=[...new Set([requester,...steps.map((step:any)=>step.nodeId)])].sort();
   if(JSON.stringify(expected)!==JSON.stringify(dv.attrs.participants?.filter((id:string)=>id!==dv.attrs.issuerActorId||expected.includes(id)).sort()))return null;
  }
  if(dv.attrs.schema===schemas.need&&dv.meta.authority!==dv.attrs.actorId)return null;
  return dv;
 }));
 const valid=checks.filter(Boolean);
 return valid.filter(dv=>{
  if(dv.attrs.schema!==schemas.proposal)return true;
  const need=valid.find(item=>item.id===dv.attrs.needId&&item.attrs.schema===schemas.need);
  return need&&need.attrs.actorId===dv.attrs.requester&&['general','nearby'].includes(need.attrs.type)&&dv.attrs.steps.every((step:any)=>need.attrs.participants.includes(step.nodeId));
 });
}
export async function requestLivingNeed(input:{text:string;participants:string[];type:string;originRef:string;destinationRef:string}){
 const allLive=mtLiveSnapshot(),identity=await resolveCurrentIdentityContext({allLive});
 if(!identity?.actorId)throw Error('Abrí tu identidad para solicitar.');
 const dv=needRecord({...input,id:`need:${crypto.randomUUID()}`,actorId:identity.actorId});
 return (await publishAuthorizedDV({dv,allLive,requiredAuthority:identity.actorId,sensitivity:'relationship'})).dv;
}
export async function proposeLivingNeed(need:any,nodeId:string,steps:any[],conditions:string,price:any=null,partial=false){
 const allLive=mtLiveSnapshot(),verified=await verifiedNeedRecords(allLive);
 const canonical=verified.find(dv=>dv.id===need.id&&dv.attrs.schema===schemas.need);
 if(!canonical)throw Error('La necesidad no es verificable.');
 need=canonical;
 for(const step of steps){
  const source=allLive.find(dv=>dv.id===step.capabilityRef);
  const proof=source&&await verifyAuthorizedDV(source,allLive);
  if(source?.kind==='living.resume'&&(!source.meta?.scopes?.includes('public')||source.meta.scopes.some((s:string)=>s!=='public')||source.attrs?.publicConsent!==true||source.meta?.policy?.restrictions?.noShare||source.attrs?.resume?.public!==true))throw Error('La habilidad personal debe estar publicada con consentimiento.');
  if(!proof?.accepted||proof.proof!=='verified'||source.meta?.authority!==step.nodeId||!/capability|manifest|^living\.resume$/.test(source.kind)||!readCapabilityContracts(source).length||source.attrs?.status==='withdrawn')throw Error('La capacidad del participante debe estar publicada y verificada.');
 }
 const currentIdentity=await resolveCurrentIdentityContext({allLive});
 const dv=await proposalRecord({id:`proposal:${crypto.randomUUID()}`,need,nodeId,steps,conditions,price,partial});
 return (await publishAuthorizedDV({dv,allLive,actingAsNodeId:nodeId===currentIdentity.actorId?null:nodeId,requiredAuthority:nodeId,sensitivity:'relationship'})).dv;
}
export async function actOnLivingProposal(proposalId:string,op:string,nodeId?:string){
 const allLive=mtLiveSnapshot(),records=await verifiedNeedRecords(allLive),proposal=records.find(dv=>dv.id===proposalId);
 if(!proposal)throw Error('La propuesta no es verificable.');
 for(const step of proposal.attrs.steps){
  const source=allLive.find(dv=>dv.id===step.capabilityRef);
  const proof=source&&await verifyAuthorizedDV(source,allLive);
  if(source?.kind==='living.resume'&&(!source.meta?.scopes?.includes('public')||source.meta.scopes.some((scope:string)=>scope!=='public')||source.attrs?.publicConsent!==true||source.meta?.policy?.restrictions?.noShare||source.attrs?.resume?.public!==true||!readCapabilityContracts(source).length))throw Error('La habilidad personal ya no es publica.');
  if(!proof?.accepted||proof.proof!=='verified'||source.meta?.authority!==step.nodeId||!/capability|manifest|^living\.resume$/.test(source.kind))throw Error('Una capacidad ya no es verificable.');
 }
 const identity=await resolveCurrentIdentityContext({allLive}),authority=nodeId||identity?.actorId;
 if(!authority)throw Error('Abrí tu identidad.');
 const state=projectAgreement(proposal,records);
 if(state.cancelled||state.confirmed)throw Error('Este acuerdo ya está cerrado.');
 if(['start','complete','confirm'].includes(op)&&!state.accepted)throw Error('Falta la aceptación de todos los participantes.');
 const prior=(operation:string)=>records.some(dv=>dv.attrs?.proposalRef===proposalId&&dv.attrs.operation===operation&&dv.meta.authority===authority);
 if(op==='complete'&&!prior('start'))throw Error('Primero indicá el inicio.');
 if(op==='confirm'&&!state.completed)throw Error('Cada proveedor debe declarar su finalización.');
 const dv=agreementEvent(proposal,authority,op);
 if(records.some(record=>record.id===dv.id))return;
 return (await publishAuthorizedDV({dv,allLive,actingAsNodeId:nodeId||null,requiredAuthority:authority,sensitivity:'sensitive'})).dv;
}
