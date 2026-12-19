import {restoreEncryptedRecovery,sealOwnedDV,createEncryptedRecovery} from '../utopy/ownership';
import {createEnvelope,signEnvelope} from 'utopy';
import {runtimeIdentity} from '../utopy/MarketRuntimeAdapter';
import {mtLiveSnapshot} from '../mt/mt.liveStore';
import {resolveCurrentIdentityContext} from '../utopy/identityContext';
import {sharedAccessOrigin} from './accessHostConfig.mjs';
import {publishRemoteNode,refreshRemoteAdmin} from './adminClient';
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,'0')).join('');
export async function registerInvitedAccess(entry:any,phone:string,password:string){
 const identityBackup=JSON.parse(await (await createEncryptedRecovery(password,mtLiveSnapshot())).text());
 const identity=await runtimeIdentity(),ts=new Date().toISOString();
 const deviceProof=await sealOwnedDV({id:`identity.device:${crypto.randomUUID()}`,kind:'identity.access.device',attrs:{nodeId:entry.nodeId,actorId:identity.actorId},traits:['utopy:identity'],meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},identity.actorId);
 const payload={nodeId:entry.nodeId,op:'identity.delegate.enroll',phoneHash:await digest(phone.trim().replace(/[ ()-]/g,'')),recoveryHash:await digest(JSON.stringify(identityBackup)),deviceProofHash:await digest(JSON.stringify(deviceProof)),consent:true};
 const proof=await signEnvelope(await createEnvelope({id:`identity.enroll:${crypto.randomUUID()}`,kind:'booking.request',sourceActorId:identity.actorId,authority:identity.actorId,targetNodeId:entry.nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload}),identity);
 return identityAccessRequest(entry,'identity.delegate.enroll',phone,password,{identityBackup,deviceProof,proof,consent:true});
}
export function identityAccessEndpoint(entry:any){
 const raw=entry?.manifest?.attrs?.endpoints?.identityAccess||entry?.manifest?.attrs?.endpoints?.livingBooking||new URL('/api/living-booking',sharedAccessOrigin).href;
 if(!entry?.nodeId)throw Error('No pudimos identificar el nodo. Volvé a abrir su panel.');
 const url=new URL(raw,location.origin);if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('El acceso necesita una conexión HTTPS segura.');return url.href;
}
export async function identityAccessRequest(entry:any,op:string,phone:string,password:string,extra:any={}){
 let response:Response;
 try{response=await fetch(identityAccessEndpoint(entry),{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,nodeId:entry.nodeId,phone:phone.trim().replace(/[ ()-]/g,''),password,...extra}),signal:AbortSignal.timeout(15000)});}
 catch(error:any){
  if(error?.name==='TimeoutError'||error?.name==='AbortError')throw error;
  const local=['localhost','127.0.0.1','[::1]'].includes(new URL(location.origin).hostname);
  throw Object.assign(Error(local?'Estás en la vista local. Para ingresar con tu cuenta del servidor, abrí el panel online.':'No se pudo conectar con el servidor de acceso. Revisá tu conexión y volvé a intentar.'),{code:local?'ONLINE_PANEL_REQUIRED':'ACCESS_NETWORK_ERROR'});
 }
 if(response.status===503)throw Error('El servidor de acceso no está disponible. Intentá nuevamente en unos minutos.');
 let payload;try{payload=await response.json();}catch{throw Error('El servidor no devolvió una respuesta de acceso válida.');}
 const messages:Record<string,string>={ACCOUNT_NODE_UNAVAILABLE:'Esta cuenta no tiene acceso a este nodo. Us\u00e1 la cuenta administradora o ped\u00ed una invitaci\u00f3n.',TOO_MANY_ATTEMPTS:'Demasiados intentos. Esperá 15 minutos antes de volver a ingresar.',SLUG_ALREADY_CONNECTED:'Ese enlace ya pertenece a otro nodo. Elegí otro.',PHONE_ALREADY_BOUND:'Ese celular ya está vinculado a otra identidad. Ingresá con esa identidad para continuar.',AUTOMATIC_ENROLLMENT_NOT_CONFIGURED:'El servidor todavía necesita habilitar el alta automática una sola vez.',HOST_CAPACITY_REACHED:'El servidor alcanzó su capacidad. Contactá al operador.',VERSION_CONFLICT:'El nodo cambió. Volvé a abrirlo y reintentá.',INVALID_CREDENTIALS:'Revisá el celular y la contraseña.'};
 if(!response.ok||!payload.ok){const error=Object.assign(Error(messages[payload.error]||({INVALID_ACTION:'El servidor tiene una versión anterior del acceso. Actualizá el backend para ingresar desde Mi espacio.',NODE_NOT_CONFIGURED:'Este negocio todavía no tiene su acceso registrado en el servidor.',TRY_LATER:'El servidor está ocupado. Intentá nuevamente en unos segundos.',FORBIDDEN:'El servidor rechazó esta conexión. Abrí el panel desde market.utopy.live.'} as Record<string,string>)[payload.error]||'El servidor no pudo completar el acceso. Intentá nuevamente.'),{code:payload.error});throw error;}return payload.result;
}
export async function recoverNodeIdentity(entry:any,phone:string,password:string,slug=''){
 let data;
 try{data=entry?.nodeId?await identityAccessRequest(entry,'identity.recover',phone,password):await identityAccessRequest({nodeId:'account'},'identity.login',phone,password,{slug});}
 catch(error:any){
  if(entry?.nodeId||!slug||error.code!=='INVALID_ACTION')throw error;
  // Older shared hosts already support signed node lookup and identity recovery.
  // Only retry an unsupported operation, never rejected credentials or rate limits.
  const found=await identityAccessRequest({nodeId:'lookup'},'identity.lookup','','',{slug});
  const manifest=found?.manifest;
  if(!manifest?.attrs?.nodeId||(manifest.attrs.slug!==slug&&manifest.attrs.nodeId!==slug))throw Error('El servidor no pudo identificar este negocio.');
  data=await identityAccessRequest({nodeId:manifest.attrs.nodeId,manifest},'identity.recover',phone,password);
 }
 if(data.schema!=='utopy.identity.access/1'||entry?.nodeId&&data.nodeId!==entry.nodeId||!data.identityBackup||data.manifest?.attrs?.nodeId!==data.nodeId||!entry?.nodeId&&slug&&data.manifest?.attrs?.slug!==slug&&data.nodeId!==slug)throw Error('El servidor no devolvió un acceso verificable para este nodo.');
 const target={nodeId:data.nodeId,manifest:data.manifest};
 await publishRemoteNode(data.manifest,data.nodeId);
 for(const manifest of data.manifests||[])await publishRemoteNode(manifest,manifest.attrs.nodeId);
 await restoreEncryptedRecovery(data.identityBackup,password,'Mi dispositivo');
 const context=await resolveCurrentIdentityContext({allLive:[]}),ts=new Date().toISOString();
 const deviceProof=await sealOwnedDV({id:`identity.device:${crypto.randomUUID()}`,kind:'identity.access.device',attrs:{nodeId:target.nodeId,actorId:context.actorId},traits:['utopy:identity'],meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},context.actorId);
 await identityAccessRequest(target,'identity.device',phone,password,{deviceProof});
 await refreshRemoteAdmin(target,true);return target;
}

/** Recover the same person without requiring ownership of any business. */
export async function recoverPersonalIdentity(phone:string,password:string){
 let data;try{data=await identityAccessRequest({nodeId:'account'},'identity.account.login',phone,password);}
 catch(error:any){if(error.code!=='INVALID_ACTION')throw error;return recoverNodeIdentity(null,phone,password);}
 if(data?.schema!=='utopy.identity.account/1'||!data.identityBackup)throw Error('El servidor no devolvio tu identidad.');
 await restoreEncryptedRecovery(data.identityBackup,password,'Mi dispositivo');
 for(const manifest of data.manifests||[])await publishRemoteNode(manifest,manifest.attrs.nodeId);
}
export async function registerPersonalIdentity(phone:string,password:string){
 const backup=JSON.parse(await (await createEncryptedRecovery(password,mtLiveSnapshot())).text());
 const context=await resolveCurrentIdentityContext({allLive:mtLiveSnapshot()}),ts=new Date().toISOString();
 const deviceProof=await sealOwnedDV({id:'identity.account:'+crypto.randomUUID(),kind:'identity.access.account',attrs:{actorId:context.actorId,phoneHash:await digest(phone.trim().replace(/[ ()-]/g,'')),recoveryHash:await digest(JSON.stringify(backup)),consent:true},traits:['utopy:identity'],meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},context.actorId);
 return identityAccessRequest({nodeId:'account'},'identity.account.enroll',phone,password,{identityBackup:backup,deviceProof,consent:true});
}
