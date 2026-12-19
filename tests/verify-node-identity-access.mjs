import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer as viteServer} from 'vite';
import {createServer} from 'node:http';
import {createIdentity,exportIdentity,createEnvelope,signEnvelope} from 'utopy';
import {createHash} from 'node:crypto';
import {NodeIdentityAccess,openRecovery} from '../server/booking/identity-access.mjs';
import {createNodeBookingHost} from '../server/booking/node-host.mjs';
import {LivingBookingStore} from '../server/booking/store.mjs';
import {runtimeBookingAuthorizer} from '../server/booking/runtime-adapter.mjs';
import {livingBookingHandler} from '../server/booking/http.mjs';
import {execFileSync,spawn} from 'node:child_process';
const directory=await mkdtemp(join(tmpdir(),'utopy-identity-access-'));
const vite=await viteServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
const fixtures=[],hosts=new Map();let store,server;
try{
 for(const [label,number] of [['lua','+595991900001'],['bassi','+595991900002']]){
  const owner=await vite.ssrLoadModule(`/src/utopy/ownership.ts?phone-${label}`),pass='Fixture-only-password-123!',nodeId='node:fixture:'+label;
  const backup=JSON.parse(await (await owner.createEncryptedRecovery(pass)).text()),wallet=await owner.getWalletStatus();
  const {createHash}=await import('node:crypto');const actorId='actor:utopy:'+createHash('sha256').update(`${wallet.ownerDid}|utopy.actor|personal`).digest('hex').slice(0,24);
  const ts=new Date().toISOString();const manifest=await owner.sealOwnedDV({id:'manifest:'+nodeId,kind:'utopy.node.manifest',attrs:{nodeId,nodeName:label,slug:label,status:'active',actorId,endpoints:{livingBooking:'https://fixture.invalid/api/living-booking'}},traits:[],meta:{authority:nodeId,originNode:nodeId,ns:'utopy:node',scopes:['public'],ts,updatedAt:ts,version:1}},actorId);
  const runtimeId=await createIdentity({actorId:nodeId+':runtime',nodeId}),identityFile=join(directory,label+'-runtime.json'),manifestFile=join(directory,label+'-manifest.json');
  await writeFile(identityFile,JSON.stringify(await exportIdentity(runtimeId)),{mode:0o600});await writeFile(manifestFile,JSON.stringify(manifest));
  const host=await createNodeBookingHost({identityFile,manifestFile});hosts.set(nodeId,host);fixtures.push({owner,nodeId,phone:number,password:pass,identityBackup:backup,manifest,actorId});
 }
 const deploymentConfig=join(directory,'installed','host.json');
 for(const fixture of fixtures){
  const file=join(directory,fixture.manifest.attrs.slug+'-install.json');
  await writeFile(file,JSON.stringify({schema:'utopy.node.access.install/1',phone:fixture.phone,manifest:fixture.manifest,identityBackup:fixture.identityBackup}));
  const result=execFileSync(process.execPath,['--experimental-sqlite','server/booking/enroll-access.mjs',file],{encoding:'utf8',env:{...process.env,UTOPY_HOST_CONFIG:deploymentConfig,UTOPY_ENROLL_PASSWORD:fixture.password}});
  assert.match(result,/Acceso instalado/);assert(!result.includes(fixture.password));
 }
 const {readFile}=await import('node:fs/promises');const installed=JSON.parse(await readFile(deploymentConfig,'utf8'));assert.equal(installed.nodes.length,2);assert(!JSON.stringify(installed).includes(fixtures[0].password));
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const deployed=spawn(process.execPath,['--experimental-sqlite','--input-type=module','-e',"import('./server/booking/deployment.mjs').then(m=>m.start())"],{env:{...process.env,UTOPY_HOST_CONFIG:deploymentConfig,UTOPY_BOOKING_PORT:String(port)},stdio:'ignore'});
 try{
  let response;for(let i=0;i<100;i++){try{response=await fetch(`http://127.0.0.1:${port}/api/living-booking`,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://fixture.invalid'},body:JSON.stringify({op:'identity.recover',nodeId:fixtures[1].nodeId,phone:fixtures[1].phone,password:fixtures[1].password})});break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
  assert(response,'Packaged deployment must start');assert.equal(response.status,200);assert.equal((await response.json()).result.identityBackup.ownerDid,fixtures[1].identityBackup.ownerDid);
  const preflight=execFileSync(process.execPath,['--experimental-sqlite','server/booking/preflight.mjs'],{encoding:'utf8',env:{...process.env,UTOPY_HOST_CONFIG:deploymentConfig}});assert.match(preflight,/OK:/);
 }finally{if(deployed.exitCode===null){deployed.kill();await new Promise(resolve=>deployed.once('exit',resolve));}}
 const host={enrollmentEnabled:true,runtime:hosts.values().next().value.runtime,runtimeForNode:async id=>hosts.get(id)?.runtime,getManifest:id=>hosts.get(id).getManifest(id),authorizeNode:input=>hosts.get(input.nodeId).authorizeNode(input)};
 let access;const authorize=runtimeBookingAuthorizer({...host,trustRequest:(proof,id)=>access.trustRequest(proof,id)});
 store=new LivingBookingStore(join(directory,'identity.sqlite'),{authorize});access=new NodeIdentityAccess(store,host);
 for(const fixture of fixtures)assert.equal((await access.enroll(fixture)).enrolled,true);
 await assert.rejects(()=>access.enroll({...fixtures[1],phone:fixtures[0].phone}),/PHONE_ALREADY_BOUND/);
 const handler=livingBookingHandler(store,{identityAccess:access,publicOrigin:'https://fixture.invalid'});
 server=createServer(handler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const endpoint='http://127.0.0.1:'+server.address().port+'/api/living-booking';
 const request=async(fixture,op,extra={},origin='https://fixture.invalid')=>{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({nodeId:fixture.nodeId,phone:fixture.phone,password:fixture.password,op,...extra})});return {status:response.status,...await response.json()};};
 assert.equal((await request(fixtures[0],'identity.recover',{},'https://attacker.invalid')).status,403);
 assert.equal((await request(fixtures[0],'identity.recover',{password:'incorrect-password-123'})).ok,false);
 assert.equal((await request(fixtures[0],'identity.recover',{nodeId:fixtures[1].nodeId})).ok,false);
 for(const fixture of fixtures){
  const recovered=await request(fixture,'identity.recover');assert.equal(recovered.ok,true);assert.equal(recovered.result.identityBackup.ownerDid,fixture.manifest.meta.ownership.ownerDid);
  const device=await vite.ssrLoadModule(`/src/utopy/ownership.ts?new-device-${fixture.phone}`);await device.restoreEncryptedRecovery(recovered.result.identityBackup,fixture.password,'Recovered phone');
  const ts=new Date().toISOString(),dv=await device.sealOwnedDV({id:'identity-device:'+fixture.phone,kind:'identity.access.device',attrs:{nodeId:fixture.nodeId,actorId:fixture.actorId},traits:[],meta:{ts,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},fixture.actorId);
  const registered=await request(fixture,'identity.device',{deviceProof:dv});assert.equal(registered.ok,true,JSON.stringify(registered));
  const owner=await device.getOrCreateOwnerIdentity();const proof=await signEnvelope(await createEnvelope({kind:'booking.request',sourceActorId:fixture.actorId,authority:fixture.actorId,targetNodeId:fixture.nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload:{nodeId:fixture.nodeId,op:'configuration'}}),{actorId:fixture.actorId,keyId:owner.keyId,privateKey:owner.privateKey,publicKey:owner.publicKey,publicKeyJwk:owner.publicKeyJwk});
  assert.equal((await authorize({proof,nodeId:fixture.nodeId,action:'booking.configure',request:proof.payload,now:Date.now()})).actorId,fixture.actorId);
  await assert.rejects(()=>authorize({proof,nodeId:fixtures.find(x=>x!==fixture).nodeId,action:'booking.configure',request:proof.payload,now:Date.now()}),/FORBIDDEN/);
 }
 // Personal recovery must work independently of business membership.
 store.db.exec('DELETE FROM node_identity_attempts');
 const personal=await request(fixtures[0],'identity.account.login',{nodeId:'account'});
 assert.equal(personal.result.schema,'utopy.identity.account/1');
 assert.equal(personal.result.identityBackup.ownerDid,fixtures[0].identityBackup.ownerDid);
 assert.equal(personal.result.manifest,undefined,'Personal login does not grant any business');
 const independent={...fixtures[0],phone:'+595991900099',nodeId:'account'},tsAccount=new Date().toISOString();
 const hashAccount=value=>createHash('sha256').update(value).digest('hex');
 const deviceProof=await fixtures[0].owner.sealOwnedDV({id:'personal-enroll-fixture',kind:'identity.access.account',attrs:{actorId:fixtures[0].actorId,phoneHash:hashAccount(independent.phone),recoveryHash:hashAccount(JSON.stringify(independent.identityBackup)),consent:true},traits:[],meta:{ts:tsAccount,expiresAt:new Date(Date.now()+60000).toISOString(),scopes:['private']}},fixtures[0].actorId);
 const enrolled=await request(independent,'identity.account.enroll',{deviceProof,identityBackup:independent.identityBackup,consent:true});assert.equal(enrolled.ok,true,JSON.stringify(enrolled));
 assert.equal(enrolled.result.phoneVerified,false);
 assert.equal((await request(independent,'identity.account.login')).result.identityBackup.ownerDid,independent.identityBackup.ownerDid);
 assert.equal((await request(independent,'identity.login')).ok,false,'Personal registration cannot invent a business permission');
 assert.equal((await request({...independent,phone:'+595991900098'},'identity.account.enroll',{deviceProof,identityBackup:independent.identityBackup,consent:true})).ok,false,'Signed enrollment binds the phone');
 // Clear test attempt windows so password-change assertions do not hit the intentional six-attempt limit.
 store.db.exec('DELETE FROM node_identity_attempts');
 const first=fixtures[0],next='Replacement-fixture-password-456!';
 assert.equal((await request(first,'identity.password',{newPassword:next})).result.changed,true);
 assert.equal((await request(first,'identity.recover')).ok,false);
 first.password=next;const updated=await request(first,'identity.recover');assert.equal(updated.ok,true);assert.equal((await openRecovery(updated.result.identityBackup,next)).ownerDid,first.identityBackup.ownerDid);
 assert.equal((await request(fixtures[1],'identity.recover')).ok,true,'Other node password is unchanged');
 store.close();store=new LivingBookingStore(join(directory,'identity.sqlite'),{authorize});access=new NodeIdentityAccess(store,host);
 assert.equal((await access.handle(first.nodeId,'identity.recover',first,'restart')).identityBackup.ownerDid,first.identityBackup.ownerDid);
 access.revoke(first.phone);await assert.rejects(()=>access.handle(first.nodeId,'identity.recover',first,'restart'),/INVALID_CREDENTIALS/);
 store.db.exec('DELETE FROM node_identity_attempts');for(let i=0;i<6;i++)await assert.rejects(()=>access.handle(fixtures[1].nodeId,'identity.recover',{...fixtures[1],password:'wrong-password-123'},'rate'),/INVALID_CREDENTIALS/);
 await assert.rejects(()=>access.handle(fixtures[1].nodeId,'identity.recover',fixtures[1],'rate'),/TOO_MANY_ATTEMPTS/);
 const stored=store.db.prepare('SELECT * FROM node_identity_access').all();assert(stored.every(row=>!JSON.stringify(row).includes('rootPrivateJwk')&&!JSON.stringify(row).includes(next)));
 console.log('OK: actual HTTP + signed wallets, LUA/Bassi fixtures isolated, encrypted recovery, recovered-device signed authorization, password change, old password denied, restart, revocation, origin validation, rate limits. No production accounts or hosting verification claimed.');
}finally{if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}store?.close();for(const host of hosts.values())await host.runtime.stop();await vite.close();await rm(directory,{recursive:true,force:true});}
