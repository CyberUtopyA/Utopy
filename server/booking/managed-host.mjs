import {OllamaReasoner} from './ollama-reasoner.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {createIdentity,exportIdentity,createUtopyRuntime,NullEnvelopeStore,NullPendingQueue} from 'utopy';
import {verifyWalletEvidence} from './wallet-evidence.mjs';
import {isDeepStrictEqual} from 'node:util';
import {createNodeBookingHost,privatePath} from './node-host.mjs';
import {check,identifier,validateBookingConfig} from '../../src/booking/contracts.mjs';
import {existingMediaUploader} from './existing-media-adapter.mjs';
import {createHostMedia} from './host-media.mjs';
const config=JSON.parse(await readFile(await privatePath(process.env.UTOPY_HOST_CONFIG),'utf8'));
export const enrollmentEnabled=config.allowNodeEnrollment===true;
export const allowLoopbackEnrollment=config.allowLoopbackEnrollment===true;
export const publicOrigin=config.publicOrigin;
const mediaEndpoint=process.env.UTOPY_MEDIA_UPLOAD_URL||config.media?.endpoint;
const localMedia=await createHostMedia({directory:join(dirname(process.env.UTOPY_HOST_CONFIG),'media'),publicOrigin:config.publicOrigin});
export const uploadMedia=mediaEndpoint?existingMediaUploader({endpoint:mediaEndpoint,headers:{...config.media?.headers,...(process.env.UTOPY_MEDIA_UPLOAD_TOKEN?{Authorization:'Bearer '+process.env.UTOPY_MEDIA_UPLOAD_TOKEN}:{})}}):localMedia.uploadMedia;
export const serveMedia=localMedia.serveMedia;
const directory=dirname(process.env.UTOPY_HOST_CONFIG),hosts=new Map(),opening=new Map();let store;
async function privateSecret(name,create){const path=join(directory,name);try{return await readFile(await privatePath(path),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;try{await writeFile(path,await create(),{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}return readFile(await privatePath(path),'utf8');}}
const master=Buffer.from(await privateSecret('node-storage.key',()=>randomBytes(32).toString('hex')),'hex');check(master.length===32,'INVALID_STORAGE_KEY');
export const communication={encryptionKey:createHash('sha256').update(master).update('utopy:communication:v1').digest(),credentialsFor:async(nodeId,channel)=>config.communication?.credentials?.[nodeId]?.[channel]||null};
const hostIdentity=JSON.parse(await privateSecret('host-runtime.json',async()=>JSON.stringify(await exportIdentity(await createIdentity({actorId:'utopy:host:'+randomBytes(16).toString('hex')})))));
export const runtime=await createUtopyRuntime({
symbioticMind: {
    reasoner: new OllamaReasoner(),
    autonomy: 'SUGGEST',
    flags: {
        enabled: true,
        shadow: true,
        planner: false,
        recursiveResonance: false,
        composer: false,
        mandates: false,
        safeAuto: false,
        outcomeLearning: false
    }
},
identity:await (await import('utopy')).importIdentity(hostIdentity),transports:[],store:new NullEnvelopeStore(),pending:new NullPendingQueue(),persistIncoming:false,persistOutgoing:false,autoAnswerPublicCapabilities:false});
export const nodeIds=[];
export async function stopHost(){for(const host of hosts.values())await host.runtime.stop();await runtime.stop();}
const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function seal(value,nodeId){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',master,iv);cipher.setAAD(Buffer.from(nodeId));const bytes=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return JSON.stringify({iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),data:bytes.toString('base64url')});}
function open(value,nodeId){const box=JSON.parse(value),cipher=createDecipheriv('aes-256-gcm',master,Buffer.from(box.iv,'base64url'));cipher.setAAD(Buffer.from(nodeId));cipher.setAuthTag(Buffer.from(box.tag,'base64url'));return JSON.parse(Buffer.concat([cipher.update(Buffer.from(box.data,'base64url')),cipher.final()]).toString());}
export async function verifyHostedManifest(manifest,now=Date.now()){
 const started=Date.now(),clock=()=>now+Date.now()-started;
 check(manifest?.kind==='utopy.node.manifest'&&identifier(manifest.attrs?.nodeId)&&manifest.meta?.authority===manifest.attrs.nodeId&&manifest.meta?.scopes?.length===1&&manifest.meta.scopes[0]==='public','INVALID_NODE_MANIFEST');
 const {attrs,meta:m}=manifest;check(/^[a-z0-9][a-z0-9-]{0,63}$/.test(attrs.slug||'')&&Number.isSafeInteger(Number(m.version))&&Number(m.version)>0,'INVALID_NODE_MANIFEST');
 check(!['revoked','disabled','inactive'].includes(attrs.status)&&(!m.ttl_ms||Date.parse(m.updatedAt||m.ts)+Number(m.ttl_ms)>now),'NODE_INACTIVE');
 check(m.ownership?.rootHistory?.length<=32&&m.ownership?.revocations?.length<=1000,'INVALID_NODE_MANIFEST');
 const evidence=await verifyWalletEvidence({id:manifest.id,kind:manifest.kind,authority:m.ownership.ownerDid,sourceActorId:m.ownership.controllerActorId,createdAt:m.ts,expiresAt:m.expiresAt||(m.ttl_ms?new Date(Date.parse(m.ts)+Number(m.ttl_ms)).toISOString():undefined),payload:{schema:'mo.dv/1',dv:manifest}},{now:clock});
 check(!m.ttl_ms||Date.parse(m.updatedAt||m.ts)+Number(m.ttl_ms)>clock(),'NODE_INACTIVE');
 const actor='actor:utopy:'+createHash('sha256').update(`${evidence.did}|utopy.actor|personal`).digest('hex').slice(0,24);check(evidence.actorId===actor,'INVALID_NODE_MANIFEST');
 for(const key of ['livingBooking','identityAccess']){const url=new URL(attrs.endpoints?.[key]);check(url.href===config.publicOrigin+'/api/living-booking','INVALID_PUBLIC_ENDPOINT');}
 return evidence;
}
export async function attachStore(value){
 store=value;store.db.exec('CREATE TABLE IF NOT EXISTS node_hosted_nodes(node_id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,owner_did TEXT NOT NULL,manifest TEXT NOT NULL,identity_sealed TEXT NOT NULL)');
 for(const node of config.nodes||[]){
  const legacy=await createNodeBookingHost(node),id=legacy.runtime.identity.nodeId;
  try{if(!store.db.prepare('SELECT node_id FROM node_hosted_nodes WHERE node_id=?').get(id)){
   const manifest=await legacy.getManifest(id),identity=JSON.parse(await readFile(await privatePath(node.identityFile),'utf8'));
   store.db.prepare('INSERT INTO node_hosted_nodes VALUES(?,?,?,?,?)').run(id,manifest.attrs.slug,manifest.meta.ownership.ownerDid,JSON.stringify(manifest),seal(identity,id));
  }}finally{await legacy.runtime.stop();}
 }
 for(const row of store.db.prepare('SELECT node_id FROM node_hosted_nodes').all())if(!nodeIds.includes(row.node_id))nodeIds.push(row.node_id);
}
async function openNode(nodeId){
 if(hosts.has(nodeId))return hosts.get(nodeId);
 const row=store?.db.prepare('SELECT * FROM node_hosted_nodes WHERE node_id=?').get(nodeId);check(row,'NODE_NOT_CONFIGURED');
 const host=await createNodeBookingHost({identityData:open(row.identity_sealed,nodeId),loadManifest:async()=>JSON.parse(store.db.prepare('SELECT manifest FROM node_hosted_nodes WHERE node_id=?').get(nodeId).manifest)});
 hosts.set(nodeId,host);return host;
}
async function forNode(nodeId){if(hosts.has(nodeId))return hosts.get(nodeId);if(!opening.has(nodeId))opening.set(nodeId,openNode(nodeId).finally(()=>opening.delete(nodeId)));return opening.get(nodeId);}
export const runtimeForNode=async nodeId=>{try{return (await forNode(nodeId)).runtime;}catch(error){if(error.message==='NODE_NOT_CONFIGURED')return null;throw error;}};
export const getManifest=async nodeId=>(await forNode(nodeId)).getManifest(nodeId);
export const authorizeNode=async input=>(await forNode(input.nodeId)).authorizeNode(input);
export async function findNodeBySlug(slug){
 check(/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug||''),'INVALID_SLUG');
 const row=store.db.prepare('SELECT node_id FROM node_hosted_nodes WHERE slug=?').get(slug);if(row)return getManifest(row.node_id);
 for(const id of nodeIds){const manifest=await getManifest(id);if(manifest.attrs.slug===slug)return manifest;}throw Error('NODE_NOT_CONFIGURED');
}
export async function prepareNode(manifest){
 const evidence=await verifyHostedManifest(manifest,store.now()),nodeId=manifest.attrs.nodeId,slug=manifest.attrs.slug;
 check(!hosts.has(nodeId)||!!store.db.prepare('SELECT node_id FROM node_hosted_nodes WHERE node_id=?').get(nodeId),'EXISTING_NODE_REQUIRES_MIGRATION');
 const previous=store.db.prepare('SELECT * FROM node_hosted_nodes WHERE node_id=?').get(nodeId);
 const duplicate=store.db.prepare('SELECT node_id FROM node_hosted_nodes WHERE slug=?').get(slug);check(!duplicate||duplicate.node_id===nodeId,'SLUG_ALREADY_CONNECTED');
 if(previous){const old=JSON.parse(previous.manifest);check(previous.owner_did===evidence.did&&old.id===manifest.id,'NODE_OWNER_MISMATCH');check(Number(manifest.meta.version)>Number(old.meta.version)||fingerprint(old)===fingerprint(manifest),'VERSION_CONFLICT');check(old.meta.ownership.rootHistory.every((root,index)=>isDeepStrictEqual(root,manifest.meta.ownership.rootHistory[index])),'RECOVERY_ROOT_MISMATCH');}
 else check(store.db.prepare('SELECT COUNT(*) n FROM node_hosted_nodes').get().n<Number(config.maxNodes||1000),'HOST_CAPACITY_REACHED');
 const identity=previous?previous.identity_sealed:seal(await exportIdentity(await createIdentity({nodeId,actorId:nodeId+':runtime'})),nodeId);
 const booking=manifest.attrs.booking?validateBookingConfig(manifest.attrs.booking):null;if(booking)check(booking.nodeId===nodeId,'INVALID_NODE');
 return {evidence,commit(){
  const current=store.db.prepare('SELECT manifest FROM node_hosted_nodes WHERE node_id=?').get(nodeId);check((current?.manifest||null)===(previous?.manifest||null),'VERSION_CONFLICT');
  const taken=store.db.prepare('SELECT node_id FROM node_hosted_nodes WHERE slug=?').get(slug);check(!taken||taken.node_id===nodeId,'SLUG_ALREADY_CONNECTED');
  store.db.prepare('INSERT INTO node_hosted_nodes VALUES(?,?,?,?,?) ON CONFLICT(node_id) DO UPDATE SET slug=excluded.slug,manifest=excluded.manifest').run(nodeId,slug,evidence.did,JSON.stringify(manifest),identity);
  if(booking&&!store.db.prepare('SELECT node_id FROM living_booking_configs WHERE node_id=?').get(nodeId))store.db.prepare('INSERT INTO living_booking_configs VALUES(?,?,?)').run(nodeId,1,JSON.stringify(booking));
 },afterCommit(){if(!nodeIds.includes(nodeId))nodeIds.push(nodeId);}};
}
