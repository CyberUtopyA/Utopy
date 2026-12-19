import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createServer as viteServer} from 'vite';
import {createServer} from 'node:http';
import {createEnvelope,signEnvelope} from 'utopy';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {LivingBookingStore} from '../server/booking/store.mjs';
import {NodeIdentityAccess} from '../server/booking/identity-access.mjs';
import {NodeAdminInvitations,NODE_ADMIN_ACTIONS} from '../server/booking/admin-invitations.mjs';
import {runtimeBookingAuthorizer} from '../server/booking/runtime-adapter.mjs';
import {livingBookingHandler} from '../server/booking/http.mjs';
import {NodeContent} from '../server/booking/node-content.mjs';
import {nodeMediaProcessor} from '../server/booking/content-processor.mjs';
import {NodeCommunication} from '../server/booking/communication.mjs';
import {sharedCommunicationHost} from '../server/booking/communication-host.mjs';
import {NodeRaffles} from '../server/booking/raffles.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const directory=await mkdtemp(join(tmpdir(),'utopy-auto-access-')),configPath=join(directory,'host.json'),dbPath=join(directory,'utopy.sqlite'),previousConfig=process.env.UTOPY_HOST_CONFIG;
await writeFile(configPath,JSON.stringify({publicOrigin:'https://fixture.invalid',database:dbPath,nodes:[],allowNodeEnrollment:true,allowLoopbackEnrollment:true,maxNodes:20}));process.env.UTOPY_HOST_CONFIG=configPath;
const vite=await viteServer({configFile:false,optimizeDeps:{noDiscovery:true,entries:[]},server:{middlewareMode:true},appType:'custom',logLevel:'silent'});let store,server,host;
try{
 host=await import('../server/booking/managed-host.mjs');let access;
 const authorize=runtimeBookingAuthorizer({...host,trustRequest:(proof,nodeId)=>access.trustRequest(proof,nodeId)});
 store=new LivingBookingStore(dbPath,{authorize});await host.attachStore(store);access=new NodeIdentityAccess(store,host);
 const content=new NodeContent(store,{uploadMedia:host.uploadMedia,prepareMedia:nodeMediaProcessor({ffmpeg:'utopy-missing-fixture-codec',ffprobe:'utopy-missing-fixture-codec'})});
 const communication=new NodeCommunication(store,sharedCommunicationHost(host.communication,'https://fixture.invalid'));
 const instances=new Map();
 const adminInvitations=new Proxy({}, {get:(_target,method)=>async(...args)=>{const nodeId=typeof args[0]==='string'?args[0]:args[1];if(!instances.has(nodeId))instances.set(nodeId,new NodeAdminInvitations(store,{...host,runtime:await host.runtimeForNode(nodeId)}));return instances.get(nodeId)[method](...args);}});
 server=createServer(livingBookingHandler(store,{identityAccess:access,adminInvitations,publicOrigin:'https://fixture.invalid',uploadMedia:host.uploadMedia,content,communication,raffles:new NodeRaffles(store)}));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const endpoint='http://127.0.0.1:'+server.address().port+'/api/living-booking';
 const post=async(body,origin='https://fixture.invalid',url=endpoint)=>{const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});return {status:response.status,...await response.json()};};
 const health=await fetch(endpoint);assert.equal((await health.json()).automaticEnrollment,true);
 const preflight=await fetch(endpoint,{method:'OPTIONS',headers:{Origin:'http://127.0.0.1:5180'}});assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'http://127.0.0.1:5180');
 assert.equal((await post({op:'identity.recover',nodeId:'unknown'},'http://127.0.0.1:5180')).status,403);
 const fixtures=[];
 for(const [index,slug] of ['lua','bassi'].entries()){
  const owner=await vite.ssrLoadModule('/src/utopy/ownership.ts?auto-owner-'+slug),password='Fixture-only-auto-password-123!';
  const identityBackup=JSON.parse(await (await owner.createEncryptedRecovery(password)).text()),wallet=await owner.getWalletStatus(),actorId='actor:utopy:'+hash(wallet.ownerDid+'|utopy.actor|personal').slice(0,24),nodeId='node:fixture:auto:'+slug;
  const ts=new Date().toISOString(),manifest=await owner.sealOwnedDV({id:'manifest:'+nodeId,kind:'utopy.node.manifest',attrs:{nodeId,nodeName:slug,slug,status:'active',simulation:true,actorId,endpoints:{livingBooking:'https://fixture.invalid/api/living-booking',identityAccess:'https://fixture.invalid/api/living-booking'},booking:{schema:'utopy.living-booking/1',nodeId,name:slug,timeZone:'America/Asuncion',confirmation:'approval',slotMinutes:15,resources:[],services:[],gallery:[],presentation:{preset:'standard'}}},traits:[],meta:{authority:nodeId,originNode:nodeId,ns:'utopy:node',scopes:['public'],ts,updatedAt:ts,version:1}},actorId);
  fixtures.push({owner,password,identityBackup,actorId,nodeId,manifest,phone:'+59599191000'+index});
 }
 async function enrollment(fixture,manifest=fixture.manifest,extras={}){
  const attrs={nodeId:fixture.nodeId,phoneHash:hash(fixture.phone),manifestHash:hash(JSON.stringify(manifest)),recoveryHash:hash(JSON.stringify(fixture.identityBackup)),consent:true},ts=new Date().toISOString();
  const connectionProof=await fixture.owner.sealOwnedDV({id:'connect:'+crypto.randomUUID(),kind:'identity.access.connect',attrs,traits:[],meta:{ts,expiresAt:new Date(Date.now()+110000).toISOString(),scopes:['private']}},fixture.actorId);
  return {op:'identity.enroll',nodeId:fixture.nodeId,phone:fixture.phone,password:fixture.password,identityBackup:fixture.identityBackup,manifest,connectionProof,consent:true,...extras};
 }
 const firstBody=await enrollment(fixtures[0]);assert.equal((await post(firstBody,'https://other.invalid')).status,403);assert.equal((await post({...firstBody,consent:false})).ok,false);
 for(const fixture of fixtures){const body=fixture===fixtures[0]?firstBody:await enrollment(fixture);const result=await post(body,fixture===fixtures[0]?'http://127.0.0.1:5180':'https://fixture.invalid');assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.result.nodeId,fixture.nodeId);assert.equal(result.result.phoneVerified,false);}
 store.db.exec('DELETE FROM node_identity_attempts');
 for(const fixture of fixtures){const login=await post({op:'identity.login',nodeId:'account',slug:fixture.manifest.attrs.slug,phone:fixture.phone,password:fixture.password});assert.equal(login.ok,true,JSON.stringify(login));assert.equal(login.result.nodeId,fixture.nodeId);assert.equal(login.result.identityBackup.ownerDid,fixture.identityBackup.ownerDid);}
 const account=await post({op:'identity.login',nodeId:'account',phone:fixtures[0].phone,password:fixtures[0].password});assert.equal(account.ok,true,JSON.stringify(account));assert.equal(account.result.manifests.length,1);assert.equal(account.result.manifests[0].attrs.nodeId,fixtures[0].nodeId);
 assert.equal((await post({op:'identity.login',nodeId:'account',slug:'bassi',phone:fixtures[0].phone,password:fixtures[0].password})).error,'ACCOUNT_NODE_UNAVAILABLE');
 // A legacy missing association can be repaired only with the correct root,
 // never by entering another business's slug with a valid unrelated account.
 const legacy=fixtures[1];store.db.prepare('DELETE FROM node_identity_access_nodes WHERE phone=? AND node_id=?').run(legacy.phone,legacy.nodeId);
 const repaired=await post({op:'identity.login',nodeId:'account',slug:'bassi',phone:legacy.phone,password:legacy.password});assert.equal(repaired.ok,true,JSON.stringify(repaired));assert.equal(repaired.result.nodeId,legacy.nodeId);
 assert.equal(store.db.prepare('SELECT node_id FROM node_identity_access_nodes WHERE phone=?').get(legacy.phone).node_id,legacy.nodeId);
 assert.equal((await post({op:'identity.login',nodeId:'account',slug:'lua',phone:fixtures[0].phone,password:'Wrong-password-only-123'})).error,'INVALID_CREDENTIALS');
 store.db.exec('DELETE FROM node_identity_attempts');
 const events=store.db.prepare('SELECT COUNT(*) n FROM living_booking_events').get().n;
 const retry=await post(firstBody);assert.equal(retry.ok,true,JSON.stringify(retry));assert.equal(store.db.prepare('SELECT COUNT(*) n FROM living_booking_events').get().n,events,'Retry cannot duplicate activation events');
 for(const fixture of fixtures){
  const found=await post({op:'identity.lookup',nodeId:'lookup',slug:fixture.manifest.attrs.slug});assert.equal(found.result.manifest.attrs.nodeId,fixture.nodeId);
  const owner=await fixture.owner.getOrCreateOwnerIdentity();
  const proof=await signEnvelope(await createEnvelope({kind:'booking.request',sourceActorId:fixture.actorId,authority:fixture.actorId,targetNodeId:fixture.nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload:{op:'configuration',nodeId:fixture.nodeId}}),{actorId:fixture.actorId,keyId:owner.keyId,privateKey:owner.privateKey,publicKey:owner.publicKey,publicKeyJwk:owner.publicKeyJwk});
  const allowed=await post({op:'configuration',nodeId:fixture.nodeId,proof});assert.equal(allowed.ok,true,JSON.stringify(allowed));assert.equal(allowed.result.nodeId,fixture.nodeId);
  const denied=await post({op:'configuration',nodeId:fixtures.find(x=>x!==fixture).nodeId,proof});assert.equal(denied.ok,false);
  const send=async(op,input={})=>{const payload={nodeId:fixture.nodeId,op,...input},signed=await signEnvelope(await createEnvelope({kind:'booking.request',sourceActorId:fixture.actorId,authority:fixture.actorId,targetNodeId:fixture.nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload}),{actorId:fixture.actorId,keyId:owner.keyId,privateKey:owner.privateKey,publicKey:owner.publicKey,publicKeyJwk:owner.publicKeyJwk});return post({...payload,proof:signed});};
  const library=await send('content.list');assert.equal(library.ok,true,JSON.stringify(library));assert.equal(library.result.canUpload,true);assert.equal(library.result.canProcess,true);
  const contact=await send('communication.status');assert.equal(contact.ok,true,JSON.stringify(contact));assert(contact.result.channels.every(channel=>channel.status==='not_configured'),'No external channel falsely marked connected');
  const phoneSaved=await send('communication.phone.save',{phone:fixture.phone,enabled:true,consent:true,version:0});assert.equal(phoneSaved.ok,true,JSON.stringify(phoneSaved));assert.equal((await send('communication.phone.get')).result.attrs.phone,fixture.phone);assert.equal((await send('communication.phone.save',{phone:fixture.phone,enabled:true,consent:true,version:0})).error,'VERSION_CONFLICT');
  const location={lat:-25.3,lng:-57.6,label:'Fixture authorized public shop',version:0,consent:true};
  assert.equal((await send('location.save',{...location,consent:false})).error,'LOCATION_CONSENT_REQUIRED');
  const located=await send('location.save',location);assert.equal(located.ok,true,JSON.stringify(located));
  assert.equal((await send('location.save',location)).error,'VERSION_CONFLICT');
  assert.deepEqual((await post({nodeId:fixture.nodeId,op:'location.get'})).result.geo,{lat:location.lat,lng:location.lng});
  const image=await readFile('public/assets/node-media/bassi/posters/bassi-cortes.webp'),checksum=hash(image);
  const started=await send('content.begin',{mime:'image/webp',size:image.length,checksum});assert.equal(started.ok,true,JSON.stringify(started));
  assert.equal((await send('content.chunk',{uploadId:started.result.uploadId,position:0,base64:image.toString('base64')})).ok,true);
  const finished=await send('content.finish',{uploadId:started.result.uploadId});assert.equal(finished.ok,true,JSON.stringify(finished));assert.match(finished.result.asset.url,/\/api\/living-booking\/media\/[a-f0-9]{64}\.webp$/);
  const published=await send('content.save',{post:{id:'fixture:story',assetIds:[checksum],title:'Fixture story',layout:'story',status:'published',order:0},version:0,publicationConsent:true});assert.equal(published.ok,true,JSON.stringify(published));
  assert.equal((await post({nodeId:fixture.nodeId,op:'content.feed'})).result.posts.length,1);
 }
 store.db.exec('DELETE FROM node_identity_attempts');
 const second=fixtures[1],ts=new Date().toISOString(),renamed=await second.owner.sealOwnedDV({...second.manifest,attrs:{...second.manifest.attrs,slug:'lua'},meta:{...second.manifest.meta,ownership:undefined,ts,updatedAt:ts,version:2}},second.actorId);
 assert.equal((await post(await enrollment(second,renamed))).error,'SLUG_ALREADY_CONNECTED');
 assert.equal(store.db.prepare('SELECT COUNT(*) n FROM node_hosted_nodes').get().n,2);
 const attackerBody=await enrollment({...second,manifest:fixtures[0].manifest,nodeId:fixtures[0].nodeId,identityBackup:fixtures[0].identityBackup});assert.equal((await post(attackerBody)).ok,false);
 assert.equal((await post({...firstBody,phone:second.phone})).ok,false,'Changing the phone invalidates the signed consent');
 store.db.exec('DELETE FROM node_identity_attempts');
 const contenders=[];
 for(const [index,fixture] of fixtures.entries()){
  const nodeId=fixture.nodeId+':race',ts=new Date().toISOString();
  const manifest=await fixture.owner.sealOwnedDV({...fixture.manifest,id:'manifest:'+nodeId,attrs:{...fixture.manifest.attrs,nodeId,slug:'shared-link',booking:{...fixture.manifest.attrs.booking,nodeId}},meta:{...fixture.manifest.meta,ownership:undefined,authority:nodeId,originNode:nodeId,ts,updatedAt:ts}},fixture.actorId);
  contenders.push(await enrollment({...fixture,nodeId,manifest}));
 }
 const raced=await Promise.all(contenders.map(body=>post(body)));assert.equal(raced.filter(result=>result.ok).length,1,'Only one node may claim a slug');assert.equal(store.db.prepare('SELECT COUNT(*) n FROM node_hosted_nodes').get().n,3);
 // Install the owner-signed invitation key over HTTP; never require manual files.
 const inviter=fixtures[0],nodeId=inviter.nodeId;
 // The Node harness has no IndexedDB. Model the browser's persistent custody
 // only in this isolated signer so invitation checks exercise device evidence.
 (await inviter.owner.getOrCreateOwnerIdentity()).custody='device';
 const signedPost=async(fixture,op,input)=>{
  const owner=await fixture.owner.getOrCreateOwnerIdentity(),payload={nodeId,op,...input};
  const proof=await signEnvelope(await createEnvelope({id:'request:'+crypto.randomUUID(),kind:'booking.request',sourceActorId:fixture.actorId,authority:fixture.actorId,targetNodeId:nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload}),{actorId:fixture.actorId,keyId:owner.keyId,privateKey:owner.privateKey,publicKey:owner.publicKey,publicKeyJwk:owner.publicKeyJwk});return post({...payload,proof});
 };
 const info=(await post({nodeId,op:'admin.info'})).result;
 const current=await host.getManifest(nodeId),adminTs=new Date().toISOString();
 const connected=await inviter.owner.sealOwnedDV({...current,attrs:{...current.attrs,administration:{keyId:info.keyId,publicKeyJwk:info.publicKeyJwk,allowedActions:NODE_ADMIN_ACTIONS}},meta:{...current.meta,ownership:undefined,version:Number(current.meta.version)+1,ts:adminTs,updatedAt:adminTs}},inviter.actorId);
 assert.equal((await signedPost(inviter,'admin.connect',{manifest:connected,consent:false})).error,'CONSENT_REQUIRED');
 assert.equal((await signedPost(fixtures[1],'admin.connect',{manifest:connected,consent:true})).ok,false,'Another owner cannot install invitation permissions');
 const signer=await inviter.owner.getOrCreateOwnerIdentity();signer.custody='ephemeral';
 const temporary=await inviter.owner.sealOwnedDV({...connected,meta:{...connected.meta,ownership:undefined}},inviter.actorId);signer.custody='device';
 assert.equal((await signedPost(inviter,'admin.connect',{manifest:temporary,consent:true})).error,'FORBIDDEN');
 assert.equal((await host.getManifest(nodeId)).meta.version,current.meta.version,'Rejected custody cannot modify the hosted manifest');
 const changed=await inviter.owner.sealOwnedDV({...connected,attrs:{...connected.attrs,nodeName:'Unauthorized unrelated edit'},meta:{...connected.meta,ownership:undefined}},inviter.actorId);
 assert.equal((await signedPost(inviter,'admin.connect',{manifest:changed,consent:true})).error,'ADMIN_MANIFEST_CONFLICT');
 const wrongKey=await inviter.owner.sealOwnedDV({...connected,attrs:{...connected.attrs,administration:{...connected.attrs.administration,keyId:'wrong-key'}},meta:{...connected.meta,ownership:undefined}},inviter.actorId);
 assert.equal((await signedPost(inviter,'admin.connect',{manifest:wrongKey,consent:true})).error,'ADMIN_KEY_NOT_AUTHORIZED');
 const synced=await signedPost(inviter,'admin.connect',{manifest:connected,consent:true});assert.equal(synced.ok,true,JSON.stringify(synced));
 assert.deepEqual((await host.getManifest(nodeId)).attrs.administration,connected.attrs.administration);
 const issued=await signedPost(inviter,'admin.invite',{consent:true,expiresAt:new Date(Date.now()+86400000).toISOString(),validUntil:new Date(Date.now()+7*86400000).toISOString()});assert.equal(issued.ok,true,JSON.stringify(issued));
 const preview=await post({nodeId,op:'admin.preview',invitationId:issued.result.id,token:issued.result.token});assert.equal(preview.ok,true,JSON.stringify(preview));
 assert.equal((await signedPost(inviter,'admin.connect',{manifest:current,consent:true})).ok,false,'Cannot roll back the installed invitation key');
 console.log('OK: signed invitation synchronization, consent, key binding, unrelated edits and other owners rejected; private invite created and previewed over HTTP.');
 const stored=store.db.prepare('SELECT * FROM node_hosted_nodes').all();assert(stored.every(row=>!row.identity_sealed.includes('privateKeyJwk')));assert(stored.every(row=>!JSON.stringify(row).includes(fixtures[0].password)));
 // Restart the actual deployment entry, without manual files, node IDs or manifests.
 server.closeAllConnections();await new Promise(resolve=>server.close(resolve));server=null;store.close();store=null;
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const deployed=spawn(process.execPath,['--experimental-sqlite','--input-type=module','-e',"import('./server/booking/deployment.mjs').then(m=>m.start())"],{env:{...process.env,UTOPY_HOST_CONFIG:configPath,UTOPY_BOOKING_PORT:String(port)},stdio:'ignore'});
 try{
  let result;for(let i=0;i<100;i++){try{result=await post({op:'identity.lookup',nodeId:'lookup',slug:'bassi'},'https://fixture.invalid','http://127.0.0.1:'+port+'/api/living-booking');break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
  assert.equal(result?.result?.manifest?.attrs?.nodeId,second.nodeId,'Fresh process resolves node from the shared database');
  const restartedEndpoint='http://127.0.0.1:'+port+'/api/living-booking';
  const health=await (await fetch(restartedEndpoint)).json();assert.equal(health.release,'20261202-panel-storage');assert.equal(health.capabilities.mediaStorage,true);assert.equal(health.capabilities.communication,true);
  assert.equal((await post({op:'location.get',nodeId:second.nodeId},'https://fixture.invalid',restartedEndpoint)).result.version,1);
  const feed=await post({op:'content.feed',nodeId:second.nodeId},'https://fixture.invalid',restartedEndpoint);assert.equal(feed.result.posts.length,1);
  const media=await fetch('http://127.0.0.1:'+port+new URL(feed.result.posts[0].assets[0].url).pathname);assert.equal(media.headers.get('content-type'),'image/webp');assert.equal(media.status,200);await media.arrayBuffer();
  const recovered=await post({op:'identity.recover',nodeId:second.nodeId,phone:second.phone,password:second.password},'https://fixture.invalid','http://127.0.0.1:'+port+'/api/living-booking');assert.equal(recovered.ok,true);assert.equal(recovered.result.identityBackup.ownerDid,second.identityBackup.ownerDid);
 }finally{if(deployed.exitCode===null){deployed.kill();await new Promise(resolve=>deployed.once('exit',resolve));}}
 assert.equal(JSON.parse(await readFile(configPath,'utf8')).nodes.length,0,'No configuration entries per business');
 const {mkdir}=await import('node:fs/promises'),fresh=join(directory,'fresh-host');await mkdir(fresh);await writeFile(join(fresh,'deployment.json'),JSON.stringify({publicOrigin:'https://fixture.invalid',allowNodeEnrollment:true}));
 const bootstrap=spawn(process.execPath,['--experimental-sqlite','--input-type=module','-e','import('+JSON.stringify(pathToFileURL(resolve('server/booking/deployment.mjs')).href)+').then(m=>m.start())'],{cwd:fresh,env:{...process.env,UTOPY_HOST_CONFIG:join(fresh,'.private','host.json'),UTOPY_BOOKING_HOST_MODULE:'',UTOPY_BOOKING_DB:'',UTOPY_BOOKING_PORT:String(port)},stdio:'ignore'});
 try{
  let result;for(let i=0;i<100;i++){try{result=await post({op:'identity.lookup',nodeId:'lookup',slug:'not-created'},'https://fixture.invalid','http://127.0.0.1:'+port+'/api/living-booking');break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
  assert.equal(result?.error,'NODE_NOT_CONFIGURED');const created=JSON.parse(await readFile(join(fresh,'.private','host.json'),'utf8'));assert.equal(created.allowNodeEnrollment,true);assert.deepEqual(created.nodes,[]);
 }finally{if(bootstrap.exitCode===null){bootstrap.kill();await new Promise(resolve=>bootstrap.once('exit',resolve));}}
 console.log('OK: automatic signed enrollment over real HTTP, empty shared host, two separate owners, no per-node files/config/restart, idempotency, slug collision, forgery rejection, encrypted runtime keys, signed management, cross-node denial, lookup and login after full deployment restart. Fixtures only; public hosting not claimed connected.');
}finally{
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}if(store)store.close();
 if(host)await host.stopHost();
 await vite.close();if(previousConfig===undefined)delete process.env.UTOPY_HOST_CONFIG;else process.env.UTOPY_HOST_CONFIG=previousConfig;
 await rm(directory,{recursive:true,force:true});
}
