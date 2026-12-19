// Versioned projections over existing need/work/agreement DVs. No second store or bus.
export const schemas={need:'utopy.need/1',proposal:'utopy.proposal/1',agreement:'utopy.agreement/1'};
const str=value=>String(value||'').trim();
const unique=values=>[...new Set(values.map(str).filter(Boolean))].sort();
const required=(value,message)=>{if(!value)throw Error(message);};
export function needRecord({id,actorId,text,participants,originRef='',destinationRef='',type='general',now=new Date().toISOString()}){
 required(id&&actorId&&str(text)&&text.length<=1000,'Necesidad incompleta');
 const members=unique([actorId,...participants]);required(members.length>1&&members.length<=25,'Elegí nodos compatibles');
 return {id,kind:'need.publish',traits:[],attrs:{schema:schemas.need,actorId,text:str(text),interactionRole:'need',status:'open',participants:members,originRef,destinationRef,type},meta:{ns:'mt:market',authority:actorId,originNode:actorId,threadId:id,scopes:['participants'],version:1,ts:now,updatedAt:now}};
}
export async function termsHash(value){const bytes=new TextEncoder().encode(JSON.stringify(value));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export async function proposalRecord({id,need,nodeId,steps,conditions,price=null,partial=false,now=new Date().toISOString()}){
 required(need?.attrs?.schema===schemas.need&&need.attrs.status==='open','Necesidad no disponible');
 required(need.attrs.participants.includes(nodeId)&&nodeId!==need.attrs.actorId,'Nodo no invitado');
 required(Array.isArray(steps)&&steps.length>0&&steps.length<=12&&steps.every(step=>str(step.nodeId)&&str(step.capabilityRef)&&str(step.summary)),'Capacidades incompletas');
 required(steps.some(step=>step.nodeId===nodeId)&&steps.every(step=>need.attrs.participants.includes(step.nodeId)&&step.nodeId!==need.attrs.actorId),'Colaborador no invitado');
 required(str(conditions)&&conditions.length<=1000,'Indicá condiciones');
 required(!price||(Number.isSafeInteger(price.amount)&&price.amount>=0&&/^[A-Z]{3}$/.test(price.currency)),'Precio inválido');
 // Specialized operations retain their own transactional eligibility and assignment rules.
 required(!['mobility','delivery','shipment','distribution'].includes(need.attrs.type),'Usá el circuito autorizado de esta actividad');
 const terms={needId:need.id,requester:need.attrs.actorId,proposer:nodeId,steps:steps.map(step=>({nodeId:step.nodeId,capabilityRef:step.capabilityRef,summary:str(step.summary).slice(0,500)})),conditions:str(conditions),price,partial:Boolean(partial)};
 return {id,kind:'work.quote',traits:[],attrs:{schema:schemas.proposal,...terms,termsHash:await termsHash(terms),participants:unique([need.attrs.actorId,...steps.map(step=>step.nodeId)])},meta:{ns:'mt:market',authority:nodeId,originNode:nodeId,threadId:need.id,scopes:['participants'],version:1,ts:now,updatedAt:now}};
}
export function agreementEvent(proposal,authority,op,now=new Date().toISOString()){
 const attrs=proposal?.attrs;required(attrs?.schema===schemas.proposal&&unique([attrs.requester,...attrs.steps.map(step=>step.nodeId)]).includes(authority),'Participante inválido');
 required(['accept','start','complete','confirm','cancel'].includes(op),'Acción inválida');
 required(op!=='confirm'||authority===attrs.requester,'Solo quien solicita confirma');
 required(!['start','complete'].includes(op)||attrs.steps.some(step=>step.nodeId===authority),'Solo un proveedor ejecuta');
 const kind={accept:'agreement.signature',start:'work.status',complete:'work.outcome',confirm:'work.outcome.verified',cancel:'work.cancelled'}[op];
 return {id:`${proposal.id}:${op}:${authority}`,kind,traits:[],attrs:{schema:schemas.agreement,proposalRef:proposal.id,termsHash:attrs.termsHash,operation:op,participants:attrs.participants},meta:{ns:'mt:market',authority,originNode:authority,threadId:proposal.meta.threadId,scopes:['participants'],version:1,ts:now,updatedAt:now}};
}
/** Input MUST contain only signature/authority-verified DVs from the existing verifier. */
export function projectAgreement(proposal,verified){
 const a=proposal.attrs;
 const parties=unique([a.requester,...a.steps.map(step=>step.nodeId)]);
 const events=verified.filter(dv=>dv.attrs?.schema===schemas.agreement&&dv.attrs.proposalRef===proposal.id&&dv.attrs.termsHash===a.termsHash&&parties.includes(dv.meta?.authority));
 const has=(op,who)=>events.some(dv=>dv.attrs.operation===op&&dv.meta.authority===who);
 const accepted=parties.every(who=>has('accept',who));
 const providers=unique(a.steps.map(step=>step.nodeId));
 const cancelled=events.some(dv=>dv.attrs.operation==='cancel');
 const completed=accepted&&providers.every(who=>has('start',who)&&has('complete',who));
 return {accepted:accepted&&!cancelled,cancelled,completed:completed&&!cancelled,confirmed:!cancelled&&completed&&has('confirm',a.requester),started:!cancelled&&accepted&&providers.some(who=>has('start',who)),signers:parties.filter(who=>has('accept',who)),providers,parties};
}
