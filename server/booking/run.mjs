import {NodeRaffles} from './raffles.mjs';
import {NodeMobility} from './mobility.mjs';
import {NodeContent} from './node-content.mjs';
import {nodeMediaProcessor} from './content-processor.mjs';
import {publishBookingEvents} from './runtime-adapter.mjs';
import {createServer} from 'node:http';
import {resolve,dirname,isAbsolute} from 'node:path';
import {realpath} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {LivingBookingStore} from './store.mjs';
import {livingBookingHandler} from './http.mjs';
import {runtimeBookingAuthorizer} from './runtime-adapter.mjs';
import {NodeAdminInvitations} from './admin-invitations.mjs';
import {NodeCommunication} from './communication.mjs';
import {sharedCommunicationHost} from './communication-host.mjs';
import {communicationWebhook} from './communication-webhook.mjs';
import {NodeIdentityAccess} from './identity-access.mjs';

// Explicit deployment configuration, never frontend env, shared credentials or an auto-trusted identity.
const modulePath=process.env.UTOPY_BOOKING_HOST_MODULE;
if(!modulePath)throw Error('UTOPY_BOOKING_HOST_MODULE_REQUIRED: conectá el Runtime y verificador de mandatos del nodo.');
const host=await import(pathToFileURL(resolve(modulePath)).href);
if(!host.runtime?.authorities||typeof host.authorizeNode!=='function')throw Error('INVALID_RUNTIME_HOST');
if(!process.env.UTOPY_BOOKING_DB)throw Error('UTOPY_BOOKING_DB_REQUIRED: usá una ruta privada, fuera de public y dist.');
const dbPath=resolve(process.env.UTOPY_BOOKING_DB);
if(!isAbsolute(process.env.UTOPY_BOOKING_DB))throw Error('PRIVATE_ABSOLUTE_DB_PATH_REQUIRED');
const dbParent=await realpath(dirname(dbPath));let dbTarget;
try{dbTarget=await realpath(dbPath);}catch(error){if(error.code!=='ENOENT')throw error;dbTarget=dbParent;}
if([dbPath,dbParent,dbTarget].some(path=>path.split(/[\\/]/).some(part=>['public','dist','public_html','htdocs','www'].includes(part.toLowerCase()))))throw Error('PRIVATE_DB_PATH_REQUIRED');
let identityAccess;
const primaryAuthorizer=runtimeBookingAuthorizer({...host,trustRequest:(proof,nodeId)=>identityAccess?.trustRequest(proof,nodeId)});let adminInvitations;
const store=new LivingBookingStore(dbPath,{authorize:async input=>{try{return await primaryAuthorizer(input);}catch(error){if(!adminInvitations||error.message!=='FORBIDDEN')throw error;return adminInvitations.authorizeRequest(input);}}});
if(host.attachStore)await host.attachStore(store);
if(process.env.UTOPY_IDENTITY_PUBLIC_ORIGIN){
 const origin=new URL(process.env.UTOPY_IDENTITY_PUBLIC_ORIGIN);if(origin.protocol!=='https:'||origin.origin!==process.env.UTOPY_IDENTITY_PUBLIC_ORIGIN)throw Error('HTTPS_PUBLIC_ORIGIN_REQUIRED');
 identityAccess=new NodeIdentityAccess(store,host,{adminInvitations:()=>adminInvitations});
}
if(typeof host.getManifest==='function'){
 const instances=new Map();
 const instance=async nodeId=>{if(!instances.has(nodeId)){const runtime=host.runtimeForNode?await host.runtimeForNode(nodeId):host.runtime;if(!runtime)throw Error('NODE_NOT_CONFIGURED');instances.set(nodeId,new NodeAdminInvitations(store,{...host,runtime}));}return instances.get(nodeId);};
 adminInvitations=new Proxy({}, {get:(_target,method)=>async(...args)=>{
  const nodeId=method==='authorizeRequest'?args[0].nodeId:method==='liveIssuer'?args[0].node_id:typeof args[0]==='string'?args[0]:args[1];
  return (await instance(nodeId))[method](...args);
 }});
}
const port=Number(process.env.UTOPY_BOOKING_PORT||8787);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('INVALID_PORT');
const communication=host.communication?new NodeCommunication(store,sharedCommunicationHost(host.communication,process.env.UTOPY_COMMUNICATION_PUBLIC_ORIGIN)):null;
const content=new NodeContent(store,{uploadMedia:host.uploadMedia,prepareMedia:host.prepareMedia||nodeMediaProcessor(),getManifest:host.getManifest,resolveReferences:host.resolveMediaReferences,importDirectory:process.env.UTOPY_CONTENT_IMPORT_DIR,authorizeScheduled:async(nodeId,actorId)=>{if(await host.authorizeNode({actorId,nodeId,action:'booking.configure',now:store.now()}))return true;if(!adminInvitations)return false;const rows=store.db.prepare("SELECT * FROM node_admin_invitations WHERE node_id=? AND actor_id=? AND status='accepted' AND valid_until>?").all(nodeId,actorId,store.now());for(const row of rows){try{await adminInvitations.liveIssuer(row);if(!host.runtime.authorities.records(actorId).some(r=>r.keyId===row.device_key&&r.status==='revoked'))return true;}catch{}}return false;}});
const mobility=new NodeMobility(store,host.mobility||{});
const bookingHandler=livingBookingHandler(store,{uploadMedia:host.uploadMedia,adminInvitations,communication,content,mobility,raffles:new NodeRaffles(store),identityAccess,publicOrigin:process.env.UTOPY_IDENTITY_PUBLIC_ORIGIN});
store.db.exec('CREATE TABLE IF NOT EXISTS node_publication_cursor(node_id TEXT PRIMARY KEY,sequence INTEGER)');
let publishing=false;
const publicationTimer=setInterval(async()=>{
 if(publishing)return;publishing=true;
 try{
  const nodes=new Set([...(host.nodeIds||[host.runtime.identity.nodeId]),...store.db.prepare('SELECT DISTINCT node_id FROM mobility_trips').all().map(row=>row.node_id)]);
  for(const nodeId of nodes){
   const runtime=nodeId===host.runtime.identity.nodeId?host.runtime:typeof host.runtimeForNode==='function'?await host.runtimeForNode(nodeId):null;
   if(!runtime)continue; // Never sign another node's events using the host's identity.
   if(host.getManifest)await host.getManifest(nodeId);await content.tick(nodeId);
   const cursor=store.db.prepare('SELECT sequence FROM node_publication_cursor WHERE node_id=?').get(nodeId)?.sequence||0;
   const next=await publishBookingEvents(store,runtime,nodeId,cursor);
   store.db.prepare('INSERT INTO node_publication_cursor VALUES(?,?) ON CONFLICT(node_id) DO UPDATE SET sequence=excluded.sequence').run(nodeId,next);
  }
 }catch{console.error('Publicacion DV pendiente; se reintentara.');}finally{publishing=false;}
},5000);publicationTimer.unref();
const webhookHandler=communicationWebhook(communication);
// Shared durable delivery queue and verified inbox projection, one worker per host.
let processingCommunication=false;
const communicationTimer=setInterval(async()=>{if(!communication||processingCommunication)return;processingCommunication=true;try{try{await mobility.flushNotifications(communication);}catch{console.error("Aviso de traslado pendiente de autorizacion o entrega.");}await communication.projectPending(25);for(let count=0;count<10;count++)if(!await communication.processOne())break;}catch{console.error('Comunicación pendiente; requiere revisión o se reintentará.');}finally{processingCommunication=false;}},2000);communicationTimer.unref();
const server=createServer(async(request,response)=>{if(host.serveMedia){try{if(await host.serveMedia(request,response))return;}catch{response.statusCode=500;response.end("Media unavailable");return;}}if(new URL(request.url,'http://localhost').pathname==='/api/communication/v1/webhooks/meta'||request.url?.startsWith('/api/communication/webhook/')||request.url?.startsWith('/api/communication/v1/webhook/')){if(webhookHandler)return webhookHandler(request,response);response.statusCode=503;response.end('Communication not configured');return;}return bookingHandler(request,response);});server.requestTimeout=180000;server.headersTimeout=10000;
server.listen(port,'127.0.0.1',()=>console.log(`Living Booking: http://127.0.0.1:${port} (publicar únicamente detrás del proxy HTTPS del nodo)`));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{clearInterval(publicationTimer);clearInterval(communicationTimer);server.closeAllConnections();server.close(()=>{store.close();process.exit(0);});});
