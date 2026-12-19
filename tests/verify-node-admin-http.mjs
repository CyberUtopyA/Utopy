import {NodeIdentityAccess} from '../server/booking/identity-access.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIdentity,createEnvelope,signEnvelope,AuthorityRegistry,exportIdentity} from 'utopy';
import {createNodeBookingHost} from '../server/booking/node-host.mjs';
import {createServer as viteServer} from 'vite';
import {LivingBookingStore} from '../server/booking/store.mjs';
import {NodeAdminInvitations,NODE_ADMIN_ACTIONS} from '../server/booking/admin-invitations.mjs';
import {livingBookingHandler} from '../server/booking/http.mjs';
import {runtimeBookingAuthorizer} from '../server/booking/runtime-adapter.mjs';
const canonical=v=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
const digest=(v,encoding='base64url')=>createHash('sha256').update(typeof v==='string'?v:canonical(v)).digest(encoding);
const pair=()=>{const p=generateKeyPairSync('ec',{namedCurve:'prime256v1'});return {...p,jwk:{...p.publicKey.export({format:'jwk'}),key_ops:['verify'],ext:true}};};
const signed=(privateKey,v)=>sign('sha256',Buffer.from(canonical(v)),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
function walletFixture(){
 const root=pair(),device=pair(),did=`did:utopy:${digest(root.jwk).slice(0,40)}`,actorId=`actor:utopy:${digest(`${did}|utopy.actor|personal`,'hex').slice(0,24)}`;
 const ts=new Date(Date.now()-2000).toISOString(),rootId=`${did}#root-1`,deviceId='device:simulation:'+crypto.randomUUID(),keyId=`${did}#${deviceId}`;
 const cert={protocol:'utopy.device.certificate/1',ownerDid:did,deviceId,keyId,rootKeyId:rootId,publicKeyJwk:device.jwk,permissions:['sign'],issuedAt:ts};cert.signature=signed(root.privateKey,cert);
 const owner={protocol:'utopy.owner/2',ownerDid:did,controllerDid:did,controllerActorId:actorId,keyId,deviceId,deviceCertificate:cert,rootHistory:[{sequence:1,keyId:rootId,publicKeyJwk:root.jwk,activeFrom:ts}],revocations:[],custody:'device',recovery:'encrypted',publicKeyJwk:device.jwk};
 return {actorId,did,keyId,device,root,owner,seal(raw){const dv={...raw,meta:{...raw.meta,ownership:{...owner,signedAt:new Date().toISOString()}}};dv.meta.ownership.signature={alg:'ES256',value:signed(device.privateKey,dv)};return dv;}};
}
const owner=walletFixture(),recipient=walletFixture(),attacker=walletFixture(),nodeId='node:simulation:invitation';
const runtimeIdentity=await createIdentity({actorId:'actor:simulation:node',nodeId});
const controllerIdentity={actorId:owner.actorId,keyId:owner.keyId,publicKeyJwk:owner.device.jwk,privateKey:await crypto.subtle.importKey('jwk',owner.device.privateKey.export({format:'jwk'}),{name:'ECDSA',namedCurve:'P-256'},true,['sign'])};
const guestIdentity=w=>({actorId:w.actorId,keyId:w.keyId,publicKeyJwk:w.device.jwk,privateKey:crypto.subtle.importKey('jwk',w.device.privateKey.export({format:'jwk'}),{name:'ECDSA',namedCurve:'P-256'},true,['sign'])});
const authorities=new AuthorityRegistry();authorities.trust(owner.actorId,owner.keyId,owner.device.jwk);
const runtime={identity:runtimeIdentity,authorities};let issuerActive=true;
const manifest=owner.seal({id:'utopy.node.manifest:simulation',kind:'utopy.node.manifest',attrs:{actorId:owner.actorId,nodeId,nodeName:'Simulation isolated business',slug:'simulation-admin',simulation:true,nonTradable:true,administration:{keyId:runtimeIdentity.keyId,publicKeyJwk:runtimeIdentity.publicKeyJwk,allowedActions:NODE_ADMIN_ACTIONS},endpoints:{livingBooking:'https://example.test/api/living-booking'}},meta:{ts:new Date().toISOString(),version:1,authority:nodeId,scopes:['public']}});
const authorizeNode=async({actorId,nodeId:n,action})=>issuerActive&&actorId===owner.actorId&&n===nodeId&&(action==='node.authorization'||action.startsWith('booking.'));
const dir=mkdtempSync(join(tmpdir(),'utopy-admin-')),path=join(dir,'private.sqlite');let service;
const primary=runtimeBookingAuthorizer({runtime,authorizeNode});
const store=new LivingBookingStore(path,{authorize:async input=>{try{return await primary(input);}catch(e){if(e.message!=='FORBIDDEN')throw e;return service.authorizeRequest(input);}}});
service=new NodeAdminInvitations(store,{runtime,authorizeNode,getManifest:async n=>n===nodeId?manifest:null});
const access=new NodeIdentityAccess(store,{runtime,getManifest:async()=>manifest},{adminInvitations:()=>service});
const server=createServer(livingBookingHandler(store,{adminInvitations:service,identityAccess:access,publicOrigin:'https://example.test'}));server.listen(0,'127.0.0.1');await once(server,'listening');const endpoint=`http://127.0.0.1:${server.address().port}`;
const requestProof=async(identity,payload)=>signEnvelope(await createEnvelope({id:'simulation:'+crypto.randomUUID(),kind:'booking.request',sourceActorId:identity.actorId,authority:identity.actorId,targetNodeId:nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload}),{...identity,privateKey:await identity.privateKey});
const send=async(body,identity)=>{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.test'},body:JSON.stringify({...body,...(identity?{proof:await requestProof(identity,body)}:{})})});return {status:r.status,...await r.json()};};
const issue=()=>send({nodeId,op:'admin.invite',expiresAt:new Date(Date.now()+3600000).toISOString(),validUntil:new Date(Date.now()+86400000).toISOString(),consent:true},controllerIdentity);
const acceptance=(inv,w=recipient)=>{const ts=new Date().toISOString();return w.seal({id:'node.admin.acceptance:'+crypto.randomUUID(),kind:'node.admin.acceptance',attrs:{nodeId,op:'admin.accept',invitationId:inv.id,tokenHash:digest(inv.token,'hex'),consent:true,actorId:w.actorId},meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}});};
const claim=(inv,w=recipient)=>send({nodeId,op:'admin.accept',invitationId:inv.id,token:inv.token,consent:true,proof:acceptance(inv,w)});
let vite;
try{
 const diagnostics=[],originalLog=console.error;
 service.prepareNode=async()=>{throw new TypeError('isolated fixture preparation failure');};
 const syncManifest=owner.seal({...manifest,meta:{...manifest.meta,ownership:undefined,version:2,ts:new Date().toISOString()}});
 // A valid browser signature slightly ahead must reach PREPARE after waiting,
 // instead of failing with the observed INTERNAL_CONTROLLER error.
 syncManifest.meta.ownership.signedAt=new Date(Date.now()+150).toISOString();
 delete syncManifest.meta.ownership.signature;
 syncManifest.meta.ownership.signature={alg:'ES256',value:signed(owner.device.privateKey,syncManifest)};
 console.error=(...args)=>diagnostics.push(args);
 try{
  const failed=await send({nodeId,op:'admin.connect',manifest:syncManifest,consent:true},controllerIdentity);
  assert.equal(failed.status,500);assert.equal(failed.error,'ADMIN_SYNC_INTERNAL_PREPARE');
  assert.equal(diagnostics[0][1].stage,'PREPARE');
  assert(!JSON.stringify(diagnostics).includes(owner.did));assert(!JSON.stringify(diagnostics).includes('privateKey'));
 }finally{console.error=originalLog;service.prepareNode=undefined;}
 const identityPath=join(dir,'server-key.json'),manifestPath=join(dir,'signed-manifest.json');
 writeFileSync(identityPath,JSON.stringify(await exportIdentity(runtimeIdentity)),{mode:0o600});writeFileSync(manifestPath,JSON.stringify(manifest));
 const realHost=await createNodeBookingHost({identityFile:identityPath,manifestFile:manifestPath});assert.equal(await realHost.authorizeNode({actorId:owner.actorId,nodeId,action:'node.authorization'}),true);assert.equal(await realHost.authorizeNode({actorId:recipient.actorId,nodeId,action:'node.authorization'}),false);await realHost.runtime.stop();
 assert.equal((await send({nodeId,op:'admin.invite',expiresAt:new Date(Date.now()+3600000).toISOString(),validUntil:new Date(Date.now()+86400000).toISOString(),consent:true})).status,400);
 const created=await issue();assert.equal(created.status,200,JSON.stringify(created));const invitation=created.result;
 assert.ok(invitation.token.length>=43);assert.equal(store.db.prepare('SELECT token_hash FROM node_admin_invitations').get().token_hash,digest(invitation.token,'hex'));
 assert.equal((await send({nodeId,op:'admin.preview',invitationId:invitation.id,token:invitation.token})).status,200);
 const tampered=acceptance(invitation);tampered.attrs.actorId=owner.actorId;assert.equal((await send({nodeId,op:'admin.accept',invitationId:invitation.id,token:invitation.token,consent:true,proof:tampered})).status,403);
 const accepted=await claim(invitation);assert.equal(accepted.status,200,JSON.stringify(accepted));assert.equal(accepted.result.grant.payload.actorId,recipient.actorId);
 const audit=store.db.prepare('SELECT body FROM living_booking_events WHERE node_id=?').all(nodeId);assert.equal(JSON.stringify(audit).includes(invitation.token),false,'audit retains signatures but never the bearer token');assert.ok(audit.some(row=>JSON.parse(row.body).attrs.acceptance?.meta?.ownership?.signature));
 assert.equal((await claim(invitation,attacker)).status,400,'another identity cannot reuse an accepted link');
 assert.equal((await claim(invitation)).status,200,'same device retry is idempotent');
 assert.equal((await send({nodeId,op:'admin.preview',invitationId:invitation.id,token:invitation.token})).result.claimed,true,'same-device retry can resume from the original link');
 const identity=guestIdentity(recipient);
 const session=await send({nodeId,op:'admin.session'},identity);assert.equal(session.status,200,JSON.stringify(session));
 // The same server authorizer now grants only its constrained actions, with no new owner approval.
 const config=await send({nodeId,op:'configuration'},identity);assert.equal(config.error,'NODE_NOT_CONFIGURED','passed authority; no fabricated catalog');
 const fixture={schema:'utopy.living-booking/1',simulation:true,nonTradable:true,nodeId,name:'Isolated test',timeZone:'America/Asuncion',confirmation:'approval',slotMinutes:15,presentation:{preset:'standard'},resources:[],services:[],gallery:[]};
 const configured=await send({nodeId,op:'configure',config:fixture,version:0},controllerIdentity);assert.equal(configured.status,200,JSON.stringify(configured));
 const editedConfig=await send({nodeId,op:'configure',config:{...fixture,name:'Recipient changed this'},version:1},identity);assert.equal(editedConfig.status,200,JSON.stringify(editedConfig));assert.equal(editedConfig.result.version,2);
 assert.equal((await send({nodeId,op:'configuration'},identity)).result.name,'Recipient changed this');
 assert.equal((await send({nodeId,op:'list',admin:true},identity)).status,200);
 const backup=await send({nodeId,op:'export'},identity);assert.equal(backup.status,200);assert.equal(backup.result.nodeId,nodeId);assert.equal(backup.result.configuration.name,'Recipient changed this');assert.equal(backup.result.doesNotTransferAuthority,true);assert.equal(JSON.stringify(backup.result).includes(invitation.token),false);
 const secondStore=new LivingBookingStore(path),secondService=new NodeAdminInvitations(secondStore,{runtime,authorizeNode,getManifest:async()=>manifest});
 const sessionPayload={nodeId,op:'admin.session'},sessionProof=await requestProof(identity,sessionPayload);assert.ok(await secondService.session(sessionProof,nodeId),'same grant survives reopening the private database');secondStore.close();

 // Delegate credentials recover the accepted identity, including a new device key.
 const pass='Isolated-guest-password-123!',phone='+595991999888',salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const material=await crypto.subtle.importKey('raw',Buffer.from(pass),'PBKDF2',false,['deriveKey']);
 const aes=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt']);
 const clear={protocol:'utopy.wallet.recovery.payload/2',ownerDid:recipient.did,rootPrivateJwk:{...recipient.root.privateKey.export({format:'jwk'}),ext:true},manifest:{protocol:'utopy.wallet/2',ownerDid:recipient.did,createdAt:new Date().toISOString(),rootHistory:recipient.owner.rootHistory,devices:[recipient.owner.deviceCertificate],revocations:[]},dataDvs:[]};
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:Buffer.from(recipient.did)},aes,Buffer.from(JSON.stringify(clear)));
 const identityBackup={protocol:'utopy.wallet.recovery/2',ownerDid:recipient.did,kdf:{name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:Buffer.from(salt).toString('base64url')},cipher:{name:'AES-GCM',iv:Buffer.from(iv).toString('base64url'),data:Buffer.from(encrypted).toString('base64url')}};
 const ts=new Date().toISOString(),deviceProof=recipient.seal({id:'guest-enroll-device',kind:'identity.access.device',attrs:{nodeId,actorId:recipient.actorId},meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}});
 const payload={nodeId,op:'identity.delegate.enroll',phoneHash:digest(phone,'hex'),recoveryHash:digest(JSON.stringify(identityBackup),'hex'),deviceProofHash:digest(JSON.stringify(deviceProof),'hex'),consent:true};
 const enrolled=await send({nodeId,op:payload.op,phone,password:pass,identityBackup,deviceProof,consent:true,proof:await requestProof(identity,payload)});assert.equal(enrolled.ok,true,JSON.stringify(enrolled));
 const login=await send({nodeId:'account',op:'identity.login',phone,password:pass,slug:manifest.attrs.slug});assert.equal(login.ok,true,JSON.stringify(login));assert.equal(login.result.identityBackup.ownerDid,recipient.did);
 assert.equal((await send({nodeId:'account',op:'identity.login',phone,password:'Wrong-fixture-password-123!',slug:manifest.attrs.slug})).ok,false);
 vite=await viteServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 const restored=await vite.ssrLoadModule('/src/utopy/ownership.ts?guest-recovered-device');await restored.restoreEncryptedRecovery(identityBackup,pass,'Second device fixture');
 const newProof=await restored.sealOwnedDV({id:'guest-new-device',kind:'identity.access.device',attrs:{nodeId,actorId:recipient.actorId},meta:{ts:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},recipient.actorId);
 const newOwner=await restored.getOrCreateOwnerIdentity(),newIdentity={actorId:recipient.actorId,keyId:newOwner.keyId,privateKey:newOwner.privateKey,publicKeyJwk:newOwner.publicKeyJwk};
 assert.equal((await send({nodeId,op:'admin.session'},newIdentity)).status,403,'recovery alone does not authorize a new device');
 const bound=await send({nodeId,op:'identity.device',phone,password:pass,deviceProof:newProof});assert.equal(bound.ok,true,JSON.stringify(bound));
 assert.equal((await send({nodeId,op:'admin.session'},newIdentity)).ok,true,'new recovered key can renew accepted grant');
 const restarted=new LivingBookingStore(path),restartedAdmin=new NodeAdminInvitations(restarted,{runtime,authorizeNode,getManifest:async()=>manifest});assert.ok(await restartedAdmin.session(await requestProof(newIdentity,{nodeId,op:'admin.session'}),nodeId));restarted.close();
 assert.equal((await send({nodeId,op:'admin.list'},newIdentity)).status,403,'recovered guest cannot grant ownership');
 store.db.exec('DELETE FROM node_identity_attempts');
 const changedPass='Changed-guest-fixture-password-456!';assert.equal((await send({nodeId,op:'identity.password',phone,password:pass,newPassword:changedPass})).result.changed,true);
 assert.equal((await send({nodeId:'account',op:'identity.login',phone,password:pass})).ok,false,'guest old password rejected');
 const changedLogin=await send({nodeId:'account',op:'identity.login',phone,password:changedPass});assert.equal(changedLogin.ok,true);assert.equal(changedLogin.result.identityBackup.ownerDid,recipient.did);

 assert.equal((await send({nodeId,op:'admin.list'},identity)).status,403,'cannot delegate again');
 const [raceA,raceB]=await Promise.all([issue(),issue()]);const contested=raceA.result;assert.equal(raceB.status,200);
 const racing=await Promise.all([claim(contested,recipient),claim(contested,attacker)]);assert.equal(racing.filter(x=>x.status===200).length,1,'one winner across identities');
 const cancelled=await send({nodeId,op:'admin.cancel',invitationId:invitation.id,consent:true},controllerIdentity);assert.equal(cancelled.status,200);
 // Revoke all grants to this actor before checking denial (the race could have granted another).
 for(const row of store.db.prepare("SELECT id FROM node_admin_invitations WHERE actor_id=? AND status='accepted'").all(recipient.actorId))await send({nodeId,op:'admin.cancel',invitationId:row.id,consent:true},controllerIdentity);
 assert.equal((await send({nodeId,op:'admin.session'},identity)).status,403);
 assert.equal((await send({nodeId,op:'admin.session'},newIdentity)).status,403,'revocation denies recovered devices too');
 assert.equal((await send({nodeId:'account',op:'identity.login',phone,password:changedPass,slug:manifest.attrs.slug})).ok,false,'revoked grant cannot recover management');
 const expiring=raceB.result;store.db.prepare('UPDATE node_admin_invitations SET expires=? WHERE id=?').run(Date.now()-1,expiring.id);assert.equal((await claim(expiring)).status,400);
 const stopped=(await issue()).result;issuerActive=false;assert.equal((await claim(stopped)).status,403);issuerActive=true;
 const one=(await issue()).result,registered=await claim(one);assert.equal(registered.status,200);
 authorities.trust(recipient.actorId,recipient.keyId,recipient.device.jwk);authorities.revoke(recipient.actorId,recipient.keyId);assert.equal((await send({nodeId,op:'admin.session'},identity)).status,403,'device tombstones must not fall back to invitation authority');
 const receipt=await vite.ssrLoadModule('/src/utopy/adminReceipt.ts');
 assert.ok(await receipt.verifyAdminReceipt(manifest,accepted.result.grant,recipient.actorId,[manifest]));
 assert.ok(await receipt.verifyAdminReceipt(manifest,accepted.result.grant,recipient.actorId,[]),'new recipient can verify before importing the node');
 assert.equal(await receipt.verifyAdminReceipt(manifest,accepted.result.grant,attacker.actorId,[manifest]),null);
 const edited=structuredClone(accepted.result.grant);edited.payload.allowedActions.push('payment.transfer');assert.equal(await receipt.verifyAdminReceipt(manifest,edited,recipient.actorId,[manifest]),null);
 const limited=owner.seal({...manifest,attrs:{...manifest.attrs,administration:{...manifest.attrs.administration,allowedActions:['node.workspace.read']}},meta:{...manifest.meta,version:2}});assert.equal(await receipt.verifyAdminReceipt(limited,accepted.result.grant,recipient.actorId,[limited]),null,'cannot expand a narrower controller authorization');
 assert.equal(await receipt.verifyAdminReceipt(manifest,accepted.result.grant,recipient.actorId,[manifest],Date.now()+301000),null);
 console.log('OK: delegate enrollment, credential recovery, new device proof, restart, guest password change, revocation, HTTP, real owner/device signatures, explicit node-key pin, hashed tokens, acceptance, same-device retry, competing recipients, expiry, consent, cancellation, issuer and device revocation, limited actions and five-minute signed receipts. Isolated simulation only; not a production deployment.');
}finally{if(vite)await vite.close();server.closeAllConnections();await new Promise(r=>server.close(r));store.close();rmSync(dir,{recursive:true,force:true});}
