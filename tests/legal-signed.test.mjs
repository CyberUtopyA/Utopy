import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthorityRegistry,createIdentity,createEnvelope,signEnvelope} from 'utopy';
import {LivingBookingStore} from '../server/booking/store.mjs';
import {runtimeBookingAuthorizer} from '../server/booking/runtime-adapter.mjs';
import {legal} from '../server/booking/legal.mjs';

test('Identidad Viva: firma, titular, replay, retención y aislamiento del administrador',async()=>{
 const authorities=new AuthorityRegistry(),nodeId='node:simulation';
 const [user,admin,other]=await Promise.all(['user','admin','other'].map(name=>createIdentity({actorId:'actor:simulation:'+name})));
 for(const who of [user,admin,other])authorities.trust(who.actorId,who.keyId,who.publicKeyJwk);
 const store=new LivingBookingStore(':memory:',{authorize:runtimeBookingAuthorizer({runtime:{authorities}})});
 process.env.UTOPY_LEGAL_ADMIN_ACTOR=admin.actorId;
 process.env.UTOPY_LEGAL_ADMIN_NODE=nodeId;
 store.db.exec(`CREATE TABLE node_identity_access(phone,owner_did,status,recovery,salt,hash,version);
 INSERT INTO node_identity_access VALUES('+595999111222','test:A','active','secret','salt','hash',1),('+595999111223','test:B','active','untouched','salt','hash',1);
 CREATE TABLE node_identity_devices(phone,actor_id,node_id,key_id);
 CREATE TABLE node_identity_identifiers(phone,owner_did,identifier);
 CREATE TABLE node_identity_access_nodes(phone,node_id);`);
 store.db.prepare('INSERT INTO node_identity_devices VALUES(?,?,?,?)').run('+595999111222',user.actorId,nodeId,user.keyId);
 const sign=async(who,op,input)=>signEnvelope(await createEnvelope({id:'legal:'+crypto.randomUUID(),kind:'booking.request',sourceActorId:who.actorId,authority:who.actorId,targetNodeId:nodeId,scopes:['private'],expiresAt:new Date(Date.now()+60000).toISOString(),payload:{nodeId,op,...input}}),who);
 const invoke=async(who,op,input={},proof)=>legal(store,proof||await sign(who,op,input),nodeId,op,input,'local');
 try{
  const data={kind:'Eliminar'},proof=await sign(user,'legal.self',data);
  await assert.rejects(invoke(user,'legal.self',{kind:'Meta'},proof),/MISMATCH/);
  await assert.rejects(invoke(other,'legal.self',data),/FORBIDDEN/);
  await invoke(user,'legal.self',data,proof);
  await assert.rejects(invoke(user,'legal.self',data,proof),/FORBIDDEN/);
  await assert.rejects(invoke(user,'legal.admin.list'),/FORBIDDEN/);
  const {id}=(await invoke(admin,'legal.admin.list')).rows[0];
  await invoke(admin,'legal.admin.process',{id});
  await invoke(admin,'legal.admin.done',{id,confirm:true,retained:true,reason:'Obligación fiscal o contable'});
  assert.deepEqual(store.db.prepare('SELECT recovery FROM node_identity_access ORDER BY phone').all().map(r=>r.recovery),['','untouched']);
 }finally{store.db.close()}
});
