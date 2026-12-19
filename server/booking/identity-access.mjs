import {randomBytes,createHash,scrypt as scryptCallback,timingSafeEqual,webcrypto} from 'node:crypto';
import {promisify} from 'node:util';
import {isDeepStrictEqual} from 'node:util';
import {check,identifier} from '../../src/booking/contracts.mjs';
import {verifyWalletEvidence} from './wallet-evidence.mjs';
const scrypt=promisify(scryptCallback),subtle=webcrypto.subtle;
const hash=value=>createHash('sha256').update(value).digest('hex');
const phone=value=>String(value||'').replace(/[ ()-]/g,'');
const password=value=>check(typeof value==='string'&&value.length>=12&&value.length<=256,'INVALID_CREDENTIALS');
function envelope(value){
 check(value?.protocol==='utopy.wallet.recovery/2'&&typeof value.ownerDid==='string'&&value.kdf?.name==='PBKDF2'&&value.kdf.hash==='SHA-256'&&value.kdf.iterations===600000&&value.cipher?.name==='AES-GCM','INVALID_RECOVERY');
 check(typeof value.cipher.data==='string'&&value.cipher.data.length<2000000&&Buffer.from(value.kdf.salt,'base64url').length===16&&Buffer.from(value.cipher.iv,'base64url').length===12,'INVALID_RECOVERY');return value;
}
async function encryptionKey(pass,salt){const material=await subtle.importKey('raw',Buffer.from(pass),'PBKDF2',false,['deriveKey']);return subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
export async function openRecovery(value,pass){
 envelope(value);password(pass);const key=await encryptionKey(pass,Buffer.from(value.kdf.salt,'base64url'));
 try{return JSON.parse(Buffer.from(await subtle.decrypt({name:'AES-GCM',iv:Buffer.from(value.cipher.iv,'base64url'),additionalData:Buffer.from(value.ownerDid)},key,Buffer.from(value.cipher.data,'base64url'))).toString());}catch{throw Error('INVALID_CREDENTIALS');}
}
async function reseal(value,clear,pass){
 const salt=randomBytes(16),iv=randomBytes(12),key=await encryptionKey(pass,salt),data=await subtle.encrypt({name:'AES-GCM',iv,additionalData:Buffer.from(value.ownerDid)},key,Buffer.from(JSON.stringify(clear)));
 return {...value,createdAt:new Date().toISOString(),kdf:{name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:salt.toString('base64url')},cipher:{name:'AES-GCM',iv:iv.toString('base64url'),data:Buffer.from(data).toString('base64url')}};
}
async function boundRecovery(clear,value,manifest){
 const owner=manifest.meta?.ownership;
 check(clear.ownerDid===value.ownerDid&&clear.manifest?.ownerDid===owner?.ownerDid&&value.ownerDid===owner.ownerDid,'RECOVERY_OWNER_MISMATCH');
 check(isDeepStrictEqual(clear.manifest.rootHistory,owner.rootHistory),'RECOVERY_ROOT_MISMATCH');
 const publicRoot={...clear.rootPrivateJwk};delete publicRoot.d;delete publicRoot.key_ops;
 const expected={...owner.rootHistory.at(-1).publicKeyJwk};delete expected.key_ops;
 check(isDeepStrictEqual(publicRoot,expected),'RECOVERY_ROOT_MISMATCH');
 try{
  const privateKey=await subtle.importKey('jwk',clear.rootPrivateJwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const publicKey=await subtle.importKey('jwk',owner.rootHistory.at(-1).publicKeyJwk,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  const challenge=randomBytes(32),signature=await subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,challenge);
  check(await subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,signature,challenge),'RECOVERY_ROOT_MISMATCH');
 }catch{throw Error('RECOVERY_ROOT_MISMATCH');}
}
/** Private encrypted recovery of the existing identity. No account creation or role grants over HTTP. */
export class NodeIdentityAccess{
 constructor(store,host,{adminInvitations}={}){this.store=store;this.host=host;this.adminInvitations=adminInvitations;this.busy=0;store.db.exec(`
 CREATE TABLE IF NOT EXISTS node_identity_access(phone TEXT PRIMARY KEY,owner_did TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,recovery TEXT NOT NULL,version INTEGER NOT NULL,status TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS node_identity_access_nodes(phone TEXT NOT NULL,node_id TEXT NOT NULL,PRIMARY KEY(phone,node_id));
 CREATE TABLE IF NOT EXISTS node_identity_attempts(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until_ms INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS node_identity_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,node_id TEXT NOT NULL,subject TEXT NOT NULL,event TEXT NOT NULL,at_ms INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS node_identity_devices(node_id TEXT NOT NULL,actor_id TEXT NOT NULL,key_id TEXT NOT NULL,phone TEXT NOT NULL,evidence TEXT NOT NULL,PRIMARY KEY(node_id,actor_id,key_id));
 CREATE TABLE IF NOT EXISTS node_identity_connections(request_id TEXT PRIMARY KEY,node_id TEXT NOT NULL,digest TEXT NOT NULL,result TEXT NOT NULL);
 `);}
 async manifest(nodeId){check(identifier(nodeId)&&typeof this.host.getManifest==='function','INVALID_NODE');return this.host.getManifest(nodeId);}
 async accountGrant(nodeId,ownerDid){return this.adminInvitations?this.adminInvitations().accountGrant(nodeId,ownerDid):null;}
 async accountAllowed(manifest,ownerDid){return manifest.meta?.ownership?.ownerDid===ownerDid||!!await this.accountGrant(manifest.attrs.nodeId,ownerDid);}
 async enrollDelegate(nodeId,input){
  check(input.consent===true&&this.adminInvitations,'CONSENT_REQUIRED');
  const request={nodeId,op:'identity.delegate.enroll',phoneHash:hash(phone(input.phone)),recoveryHash:hash(JSON.stringify(input.identityBackup)),deviceProofHash:hash(JSON.stringify(input.deviceProof)),consent:true};
  const context=await this.store.access(input.proof,nodeId,'booking.manage',request);
  const evidence=await this.signedDeviceEvidence(input.deviceProof);
  check(input.deviceProof.kind==='identity.access.device'&&input.deviceProof.attrs?.nodeId===nodeId&&evidence.actorId===context.actorId&&evidence.owner.keyId===input.proof.ownership?.keyId,'FORBIDDEN');
  const expires=Date.parse(input.deviceProof.meta?.expiresAt),ts=Date.parse(input.deviceProof.meta?.ts);
  check(ts<=this.store.now()+5000&&expires>this.store.now()&&expires>ts&&expires-ts<=120000,'FORBIDDEN');
  const bind=await this.adminInvitations().prepareAccountDevice(nodeId,evidence);
  const commit=await this.prepareAccount({...input,nodeId},{meta:{ownership:input.deviceProof.meta.ownership}});
  this.store.transaction(()=>{check(expires>this.store.now()&&Date.parse(input.proof.expiresAt)>this.store.now(),'FORBIDDEN');bind();commit();});
  return {enrolled:true,nodeId};
 }
 audit(nodeId,key,event){this.store.db.prepare('INSERT INTO node_identity_audit(node_id,subject,event,at_ms) VALUES(?,?,?,?)').run(nodeId,key,event,this.store.now());}
 limit(key,max){const now=this.store.now();const row=this.store.db.prepare('SELECT * FROM node_identity_attempts WHERE key=?').get(key);check(!row||row.until_ms<now||row.count<max,'TOO_MANY_ATTEMPTS');this.store.db.prepare('INSERT INTO node_identity_attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until_ms<? THEN 1 ELSE count+1 END,until_ms=CASE WHEN until_ms<? THEN excluded.until_ms ELSE until_ms END').run(key,now+900000,now,now);}
 async prepareAccount({nodeId,phone:raw,password:pass,identityBackup},manifest){
  const number=phone(raw);check(/^\+[1-9]\d{7,14}$/.test(number),'INVALID_PHONE');password(pass);
  const clear=await openRecovery(identityBackup,pass);await boundRecovery(clear,identityBackup,manifest);
  const existing=this.store.db.prepare('SELECT * FROM node_identity_access WHERE phone=?').get(number);
  if(existing){
   check(existing.owner_did===identityBackup.ownerDid,'PHONE_ALREADY_BOUND');
   check(existing.status==='active'&&timingSafeEqual(Buffer.from(await scrypt(pass,existing.salt,64)),Buffer.from(existing.hash,'hex')),'INVALID_CREDENTIALS');
   const old=await openRecovery(JSON.parse(existing.recovery),pass);let replacement=null;
   if(!isDeepStrictEqual(old.manifest.rootHistory,clear.manifest.rootHistory)){
    check(old.manifest.rootHistory.every((root,index)=>isDeepStrictEqual(root,clear.manifest.rootHistory[index])),'RECOVERY_ROOT_MISMATCH');
    const records=new Map();for(const dv of [...(old.dataDvs||[]),...(clear.dataDvs||[])]){const prior=records.get(dv.id);if(dv.meta?.ownership?.ownerDid===identityBackup.ownerDid&&(!prior||Number(dv.meta.version||0)>=Number(prior.meta.version||0)))records.set(dv.id,dv);}
    replacement=JSON.stringify(await reseal(identityBackup,{...clear,dataDvs:[...records.values()].slice(-5000)},pass));
   }
   return ()=>{const current=this.store.db.prepare('SELECT version,status FROM node_identity_access WHERE phone=?').get(number);check(current?.version===existing.version&&current.status==='active','VERSION_CONFLICT');if(replacement)this.store.db.prepare('UPDATE node_identity_access SET recovery=?,version=version+1 WHERE phone=?').run(replacement,number);this.store.db.prepare('INSERT OR IGNORE INTO node_identity_access_nodes VALUES(?,?)').run(number,nodeId);this.audit(nodeId,hash(number),'node.connected');};
  }
  const salt=randomBytes(24).toString('hex'),digest=Buffer.from(await scrypt(pass,salt,64)).toString('hex');
  return ()=>{
   const previous=this.store.db.prepare('SELECT * FROM node_identity_access WHERE phone=?').get(number);
   check(!previous||previous.owner_did===identityBackup.ownerDid,'PHONE_ALREADY_BOUND');
   // Concurrent installation must never silently replace another password/recovery.
   check(!previous,'ACCOUNT_ALREADY_ENROLLED');
   this.store.db.prepare('INSERT INTO node_identity_access VALUES(?,?,?,?,?,1,?)').run(number,identityBackup.ownerDid,salt,digest,JSON.stringify(identityBackup),'active');
   this.store.db.prepare('INSERT INTO node_identity_access_nodes VALUES(?,?)').run(number,nodeId);this.audit(nodeId,hash(number),'enrolled');
  };
 }
 async enroll(input){const commit=await this.prepareAccount(input,await this.manifest(input.nodeId));this.store.transaction(commit);return {enrolled:true,nodeId:input.nodeId};}
 async connect(nodeId,input){
  check(this.host.enrollmentEnabled===true&&typeof this.host.prepareNode==='function','AUTOMATIC_ENROLLMENT_NOT_CONFIGURED');
  check(input.consent===true&&input.manifest?.attrs?.nodeId===nodeId,'CONSENT_REQUIRED');
  const dv=input.connectionProof,now=this.store.now(),ts=Date.parse(dv?.meta?.ts),expires=Date.parse(dv?.meta?.expiresAt);
  check(dv?.kind==='identity.access.connect'&&ts<=now+5000&&expires>now&&expires-ts>0&&expires-ts<=120000,'FORBIDDEN');
  const expected={nodeId,phoneHash:hash(phone(input.phone)),manifestHash:hash(JSON.stringify(input.manifest)),recoveryHash:hash(JSON.stringify(input.identityBackup)),consent:true};
  check(isDeepStrictEqual(dv.attrs,expected),'PROOF_REQUEST_MISMATCH');
  const prepared=await this.host.prepareNode(input.manifest),evidence=await this.deviceEvidence(dv,input.manifest);
  const commitAccount=await this.prepareAccount({...input,nodeId},input.manifest),digest=hash(JSON.stringify(expected));
  const result=this.store.transaction(()=>{
   check(expires>this.store.now(),'FORBIDDEN');
   const prior=this.store.db.prepare('SELECT * FROM node_identity_connections WHERE request_id=?').get(dv.id);
   if(prior){check(prior.node_id===nodeId&&prior.digest===digest,'IDEMPOTENCY_CONFLICT');return JSON.parse(prior.result);}
   prepared.commit();commitAccount();
   this.store.db.prepare('INSERT OR REPLACE INTO node_identity_devices VALUES(?,?,?,?,?)').run(nodeId,evidence.actorId,evidence.owner.keyId,phone(input.phone),JSON.stringify(dv));
   this.store.event(nodeId,'node.access.connected',evidence.actorId,{participants:[evidence.actorId,nodeId],manifestId:input.manifest.id,manifestVersion:input.manifest.meta.version,phoneVerified:false},{ns:'utopy:identity'});
   const response={connected:true,nodeId,slug:input.manifest.attrs.slug,manifest:input.manifest,phoneVerified:false,...(this.host.publicOrigin?{panelUrl:this.host.publicOrigin+'/n/'+encodeURIComponent(input.manifest.attrs.slug)+'/panel'}:{})};
   this.store.db.prepare('INSERT INTO node_identity_connections VALUES(?,?,?,?)').run(dv.id,nodeId,digest,JSON.stringify(response));return response;
  });
  prepared.afterCommit();return result;
 }
 async enrollPersonal(input){
  check(this.host.enrollmentEnabled===true,'AUTOMATIC_ENROLLMENT_NOT_CONFIGURED');
  check(input.consent===true,'CONSENT_REQUIRED');
  const dv=input.deviceProof,now=this.store.now(),ts=Date.parse(dv?.meta?.ts),expires=Date.parse(dv?.meta?.expiresAt);
  check(dv?.kind==='identity.access.account'&&ts<=now+5000&&expires>now&&expires-ts>0&&expires-ts<=120000,'FORBIDDEN');
  const evidence=await this.signedDeviceEvidence(dv);
  check(isDeepStrictEqual(dv.attrs,{actorId:evidence.actorId,phoneHash:hash(phone(input.phone)),recoveryHash:hash(JSON.stringify(input.identityBackup)),consent:true}),'PROOF_REQUEST_MISMATCH');
  const commit=await this.prepareAccount({...input,nodeId:'account'},{meta:{ownership:dv.meta.ownership}});
  this.store.transaction(()=>{check(expires>this.store.now(),'FORBIDDEN');commit();});
  return {schema:'utopy.identity.account/1',actorId:evidence.actorId,registered:true,phoneVerified:false};
 }
 async handle(nodeId,op,input,clientKey){
  check(['identity.account.enroll','identity.account.login','identity.login','identity.recover','identity.password','identity.device','identity.enroll','identity.delegate.enroll'].includes(op),'INVALID_ACTION');check(this.busy<4,'TRY_LATER');this.busy++;
  try{
   const number=phone(input.phone),key=hash(number);check(/^\+[1-9]\d{7,14}$/.test(number),'INVALID_CREDENTIALS');password(input.password);
   this.store.transaction(()=>{this.limit('ip:'+hash(clientKey),30);this.limit('account:'+key,6);});
   if(op==='identity.account.enroll')return await this.enrollPersonal(input);
   if(op==='identity.enroll')return await this.connect(nodeId,input);
   if(op==='identity.delegate.enroll')return await this.enrollDelegate(nodeId,input);
   const row=['identity.login','identity.account.login'].includes(op)?this.store.db.prepare('SELECT * FROM node_identity_access WHERE phone=? AND status=?').get(number,'active'):this.store.db.prepare('SELECT a.* FROM node_identity_access a JOIN node_identity_access_nodes n USING(phone) WHERE a.phone=? AND n.node_id=? AND a.status=?').get(number,nodeId,'active');
   const given=Buffer.from(await scrypt(input.password,row?.salt||'unregistered-identity-access',64));
   check(row&&timingSafeEqual(given,Buffer.from(row.hash,'hex')),'INVALID_CREDENTIALS');
   if(op==='identity.account.login'){
    this.audit('account',key,'recovered');
    const manifests=[];
    for(const node of this.store.db.prepare('SELECT node_id FROM node_identity_access_nodes WHERE phone=? ORDER BY node_id').all(number)){if(node.node_id==='account')continue;let manifest;try{manifest=await this.manifest(node.node_id);}catch(error){if(error.message==='NODE_NOT_CONFIGURED')continue;throw error;}if(await this.accountAllowed(manifest,row.owner_did))manifests.push(manifest);}
    return {schema:'utopy.identity.account/1',identityBackup:JSON.parse(row.recovery),manifests};
   }
   if(op==='identity.login'){
    const slug=input.slug??'';check(typeof slug==='string'&&(!slug||identifier(slug)),'INVALID_NODE');
    const nodes=this.store.db.prepare('SELECT node_id FROM node_identity_access_nodes WHERE phone=? ORDER BY node_id').all(number),manifests=[];
    for(const node of nodes){let candidate;try{candidate=await this.manifest(node.node_id);}catch(error){if(error.message==='NODE_NOT_CONFIGURED')continue;throw error;}if((!slug||candidate.attrs.slug===slug||candidate.attrs.nodeId===slug)&&await this.accountAllowed(candidate,row.owner_did))manifests.push(candidate);}
    // Older installations may have the account and signed node but lack their
    // SQL association. Repair only after proving possession of this node's root.
    // A matching phone, alias or business name never grants another owner access.
    if(!manifests.length&&slug){
     let candidate;
     try{candidate=/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)&&this.host.findNodeBySlug?await this.host.findNodeBySlug(slug):await this.manifest(slug);}catch(error){if(!['NODE_NOT_CONFIGURED','INVALID_NODE'].includes(error.message))throw error;}
     if(candidate?.meta?.ownership?.ownerDid===row.owner_did){
      const backup=JSON.parse(row.recovery);await boundRecovery(await openRecovery(backup,input.password),backup,candidate);
      this.store.transaction(()=>{const current=this.store.db.prepare('SELECT version,status FROM node_identity_access WHERE phone=?').get(number);check(current?.version===row.version&&current.status==='active','VERSION_CONFLICT');this.store.db.prepare('INSERT OR IGNORE INTO node_identity_access_nodes VALUES(?,?)').run(number,candidate.attrs.nodeId);this.audit(candidate.attrs.nodeId,key,'owner.link.repaired');});
      manifests.push(candidate);
     }
    }
    const manifest=manifests[0];check(manifest,'ACCOUNT_NODE_UNAVAILABLE');this.audit(manifest.attrs.nodeId,key,'recovered');
    return {schema:'utopy.identity.access/1',nodeId:manifest.attrs.nodeId,identityBackup:JSON.parse(row.recovery),manifest,manifests};
   }
   const manifest=await this.manifest(nodeId);check(await this.accountAllowed(manifest,row.owner_did),'ACCOUNT_NODE_UNAVAILABLE');
   if(op==='identity.device'){
    const dv=input.deviceProof,ts=Date.parse(dv?.meta?.ts),expires=Date.parse(dv?.meta?.expiresAt),now=this.store.now();
    check(dv?.kind==='identity.access.device'&&dv.attrs?.nodeId===nodeId&&Number.isFinite(ts)&&ts<=now+5000&&expires>now&&expires-ts<=120000,'FORBIDDEN');
    let evidence,bind=()=>{};
    if(manifest.meta.ownership.ownerDid===row.owner_did)evidence=await this.deviceEvidence(dv,manifest);
    else{
     evidence=await this.signedDeviceEvidence(dv);
     const clear=await openRecovery(JSON.parse(row.recovery),input.password);
     check(evidence.did===row.owner_did&&isDeepStrictEqual(dv.meta.ownership.rootHistory,clear.manifest.rootHistory),'FORBIDDEN');
     bind=await this.adminInvitations().prepareAccountDevice(nodeId,evidence);
    }
    check(expires>this.store.now(),'FORBIDDEN');
    this.store.transaction(()=>{bind();this.store.db.prepare('INSERT OR REPLACE INTO node_identity_devices VALUES(?,?,?,?,?)').run(nodeId,evidence.actorId,evidence.owner.keyId,number,JSON.stringify(dv));});
    this.audit(nodeId,key,'device.connected');return {connected:true};
   }
   if(op==='identity.recover'){
    this.audit(nodeId,key,'recovered');return {schema:'utopy.identity.access/1',nodeId,identityBackup:JSON.parse(row.recovery),manifest};
   }
   password(input.newPassword);check(input.password!==input.newPassword,'NEW_PASSWORD_REQUIRED');
   const old=JSON.parse(row.recovery),clear=await openRecovery(old,input.password);await boundRecovery(clear,old,manifest.meta.ownership.ownerDid===row.owner_did?manifest:{meta:{ownership:{ownerDid:row.owner_did,rootHistory:clear.manifest.rootHistory}}});
   const next=await reseal(old,clear,input.newPassword),salt=randomBytes(24).toString('hex'),digest=Buffer.from(await scrypt(input.newPassword,salt,64)).toString('hex');
   this.store.transaction(()=>{
    const result=this.store.db.prepare('UPDATE node_identity_access SET salt=?,hash=?,recovery=?,version=version+1 WHERE phone=? AND version=? AND status=?').run(salt,digest,JSON.stringify(next),number,row.version,'active');
    check(result.changes===1,'VERSION_CONFLICT');this.audit(nodeId,key,'password.changed');
   });return {changed:true};
  }catch(error){this.audit(identifier(nodeId)?nodeId:'unknown',hash(phone(input.phone)),'access.denied');throw error;}finally{this.busy--;}
 }
 async signedDeviceEvidence(dv){
  check(JSON.stringify(dv||{}).length<262144,'FORBIDDEN');
  const m=dv.meta,evidence=await verifyWalletEvidence({id:dv.id,kind:dv.kind,authority:m?.ownership?.ownerDid,sourceActorId:m?.ownership?.controllerActorId,createdAt:m?.ts,expiresAt:m?.expiresAt,payload:{schema:'mo.dv/1',dv}});
  const actorId=`actor:utopy:${hash(`${evidence.did}|utopy.actor|personal`).slice(0,24)}`;
  check(evidence.actorId===actorId,'FORBIDDEN');return {...evidence,actorId};
 }
 async deviceEvidence(dv,manifest){
  const evidence=await this.signedDeviceEvidence(dv);
  check(evidence.did===manifest.meta.ownership.ownerDid&&isDeepStrictEqual(dv.meta.ownership.rootHistory,manifest.meta.ownership.rootHistory),'FORBIDDEN');
  check(!manifest.meta.ownership.revocations?.some(r=>r.deviceId===evidence.owner.deviceId),'FORBIDDEN');return evidence;
 }
 async trustRequest(proof,nodeId){
  const row=this.store.db.prepare('SELECT d.evidence FROM node_identity_devices d JOIN node_identity_access a USING(phone) WHERE d.node_id=? AND d.actor_id=? AND d.key_id=? AND a.status=?').get(nodeId,proof?.sourceActorId||'',proof?.ownership?.keyId||'','active');
  if(!row)return;
  const manifest=await this.manifest(nodeId),dv=JSON.parse(row.evidence);
  // Delegates use their accepted grant, never the business owner's trust path.
  if(dv.meta.ownership.ownerDid!==manifest.meta.ownership.ownerDid)return;
  const evidence=await this.deviceEvidence(dv,manifest);
  const runtime=typeof this.host.runtimeForNode==='function'?await this.host.runtimeForNode(nodeId):this.host.runtime;
  runtime.authorities.trust(evidence.actorId,evidence.owner.keyId,evidence.owner.publicKeyJwk);
 }
 revoke(number){this.store.transaction(()=>{this.store.db.prepare('UPDATE node_identity_access SET status=?,version=version+1 WHERE phone=?').run('revoked',phone(number));this.audit('operator',hash(phone(number)),'revoked');});}
}
