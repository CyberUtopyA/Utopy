import {createEncryptedRecovery,sealOwnedDV} from '../utopy/ownership';
import {businessAccess} from '../utopy/businessWorkspace';
import {mtLiveSnapshot} from '../mt/mt.liveStore';
import {identityAccessRequest} from './identityAccessClient';
import {publishRemoteNode} from './adminClient';
import {preparedNodeRoutes} from './preparedNodeRoutes.mjs';
import {sharedAccessOrigin} from './accessHostConfig.mjs';
import {rememberNodeHome} from '../utopy/preferredNode';
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,'0')).join('');
export function suggestedNodeSlug(entry:any){
 if(/^[a-z0-9][a-z0-9-]{0,63}$/.test(entry.slug||''))return entry.slug;
 const prepared=preparedNodeRoutes[entry.manifest?.attrs?.bookingPreparationKey as keyof typeof preparedNodeRoutes];if(prepared)return prepared;
 const route=location.pathname.match(/^\/([a-z0-9-]+)\/panel\/?$/)?.[1];if(route)return route;
 return String(entry.name||'mi-nodo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,64)||'mi-nodo';
}
/** One signed activation over the same backend; the owner keeps the same DID and nodeId. */
export async function connectNodeAccess(entry:any,phone:string,pass:string,slug=suggestedNodeSlug(entry),consent=false){
 if(!consent)throw Error('Confirmá que querés conectar tu nodo.');
 const all=mtLiveSnapshot(),access=await businessAccess(entry,all,'node.manifest');
 if(!access||access.ownerDid!==entry.manifest.meta.ownership.ownerDid)throw Error('Solo el propietario puede conectar este nodo.');
 const number=phone.replace(/[ ()-]/g,'');if(!/^\+[1-9]\d{7,14}$/.test(number))throw Error('Ingresá el celular completo con código de país.');
 if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug))throw Error('Elegí un enlace con letras minúsculas, números o guiones.');
 const endpoint=new URL('/api/living-booking',sharedAccessOrigin);if(endpoint.protocol!=='https:')throw Error('El acceso compartido necesita HTTPS.');
 const identityBackup=JSON.parse(await (await createEncryptedRecovery(pass,all)).text());
 const {ownership:_,ttl_ms:__ ,expiresAt:___,...meta}=entry.manifest.meta,ts=new Date().toISOString();
 const manifest=await sealOwnedDV({...entry.manifest,attrs:{...entry.manifest.attrs,slug,setupOnly:false,status:entry.manifest.attrs.status==='setup'?'active':entry.manifest.attrs.status||'active',endpoints:{...entry.manifest.attrs.endpoints,livingBooking:endpoint.href,identityAccess:endpoint.href}},meta:{...meta,version:Number(meta.version||1)+1,updatedAt:ts,ts}},access.actorId);
 const attrs={nodeId:entry.nodeId,phoneHash:await digest(number),manifestHash:await digest(JSON.stringify(manifest)),recoveryHash:await digest(JSON.stringify(identityBackup)),consent:true};
 const connectionProof=await sealOwnedDV({id:'identity.connect:'+crypto.randomUUID(),kind:'identity.access.connect',attrs,traits:['utopy:identity'],meta:{ts,expiresAt:new Date(Date.now()+110000).toISOString(),scopes:['private']}},access.actorId);
 const target={...entry,manifest};
 const result=await identityAccessRequest(target,'identity.enroll',number,pass,{manifest,identityBackup,connectionProof,consent:true});
 if(!result.connected||result.nodeId!==entry.nodeId)throw Error('El servidor no confirmó la conexión.');
 await publishRemoteNode(result.manifest,entry.nodeId,true);await rememberNodeHome(result.manifest);return result;
}
