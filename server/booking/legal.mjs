import {randomBytes,createHash} from 'node:crypto';
import {check} from '../../src/booking/contracts.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(20).toString('hex');
export async function legal(store,proof,nodeId,op,input,ip){
 const {db}=store,now=store.now();
 const query=s=>db.prepare(s);
 const admin=op.startsWith('legal.admin.');
 let actor='';
 if(admin||op==='legal.self'){
  actor=(await store.access(proof,nodeId,'booking.self',{nodeId,op,...input})).actorId;
  if(admin)check(actor===process.env.UTOPY_LEGAL_ADMIN_ACTOR&&nodeId===process.env.UTOPY_LEGAL_ADMIN_NODE,'FORBIDDEN');
 }
 return store.transaction(()=>{
 db.exec(`CREATE TABLE IF NOT EXISTS legal_cases(id TEXT PRIMARY KEY,secret TEXT UNIQUE,contact TEXT,kind TEXT,state TEXT,created INTEGER,otp TEXT,expires INTEGER,tries INTEGER DEFAULT 0,subject TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS legal_open ON legal_cases(contact,kind) WHERE contact IS NOT NULL;
 CREATE TABLE IF NOT EXISTS legal_log(id TEXT,event TEXT,at INTEGER,operator TEXT);
 CREATE TABLE IF NOT EXISTS legal_nodes(id TEXT,node TEXT,state TEXT,PRIMARY KEY(id,node));
 CREATE TABLE IF NOT EXISTS legal_rate(k TEXT PRIMARY KEY,n INTEGER,until_ms INTEGER);`);
 db.exec('CREATE TABLE IF NOT EXISTS legal_proofs(id TEXT PRIMARY KEY,expires INTEGER)');
 if(actor){
  query('DELETE FROM legal_proofs WHERE expires<?').run(now);
  check(query('INSERT OR IGNORE INTO legal_proofs VALUES(?,?)').run(digest(proof.id),now+180000).changes===1,'FORBIDDEN');
 }
 const log=(id,event)=>query('INSERT INTO legal_log VALUES(?,?,?,?)').run(id,event,now,actor?digest(actor):null);
 query("UPDATE legal_cases SET contact=NULL,otp=NULL,state='Vencida' WHERE state='Pendiente de verificación' AND created<?").run(now-7*86400000);
 if(!actor){
  const key=digest(ip||'unknown');
  query('DELETE FROM legal_rate WHERE until_ms<=?').run(now);
  query('INSERT INTO legal_rate VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1').run(key,now+60000);
  check(query('SELECT n FROM legal_rate WHERE k=?').get(key).n<=20,'TRY_LATER');
 }
 const lookup=c=>query("SELECT DISTINCT a.phone,a.owner_did FROM node_identity_access a LEFT JOIN node_identity_identifiers i ON i.phone=a.phone AND i.owner_did=a.owner_did WHERE a.phone=? OR i.identifier=?").all(c,c);
 if(op==='legal.open'||op==='legal.self'){
  const kind=input.kind;
  check(['Eliminar','Meta','WhatsApp','Revocar','Acceso','Rectificar','Consulta'].includes(kind),'INVALID_ACTION');
  let c=String(input.contact||'').trim().toLowerCase();
  if(actor)c=query("SELECT d.phone FROM node_identity_devices d JOIN node_identity_access a USING(phone) WHERE d.actor_id=? AND d.node_id=? AND d.key_id=? AND a.status='active'").get(actor,nodeId,proof.ownership.keyId)?.phone;
  if(actor)check(c,'FORBIDDEN');
  check(c&&c.length<=160&&/^(?:\+[1-9]\d{7,14}|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(c),'INVALID_CONTACT');
  const id=token(),code=token(),state=actor?'Verificada':'Pendiente de verificación';
  const matches=actor?lookup(c):[];
  if(actor)check(matches.length===1,'FORBIDDEN');
  const result=query('INSERT OR IGNORE INTO legal_cases(id,secret,contact,kind,state,created,subject) VALUES(?,?,?,?,?,?,?)').run(id,digest(code),c,kind,state,now,actor?digest(matches[0].owner_did):null);
  check(result.changes===1,'DUPLICATE_REQUEST');log(id,state+' · Privacidad y términos v1.2 (2026-12-30)');return {code,state};
 }
 if(op==='legal.admin.list')return {rows:query('SELECT id,contact,kind,state,created FROM legal_cases ORDER BY created DESC LIMIT 200').all().map(r=>({...r,events:query('SELECT event,at FROM legal_log WHERE id=?').all(r.id),nodes:query('SELECT node,state FROM legal_nodes WHERE id=?').all(r.id)}))};
 const r=admin?query('SELECT * FROM legal_cases WHERE id=?').get(input.id):query('SELECT * FROM legal_cases WHERE secret=?').get(digest(String(input.code)));
 check(r,'FORBIDDEN');
 const state=s=>{query('UPDATE legal_cases SET state=?,otp=NULL WHERE id=?').run(s,r.id);log(r.id,s);return {state:s}};
 if(op==='legal.status')return {state:r.state,events:query('SELECT event,at FROM legal_log WHERE id=?').all(r.id)};
 if(op==='legal.admin.challenge'){
  check(r.state==='Pendiente de verificación'&&(!r.expires||r.expires<=now),'FORBIDDEN');
  const otp=randomBytes(8).toString('hex');
  query('UPDATE legal_cases SET otp=?,expires=?,tries=0 WHERE id=?').run(digest(otp),now+900000,r.id);
  log(r.id,'Código de verificación generado');return {otp};
 }
 if(op==='legal.verify'){
  check(r.otp&&r.expires>now&&r.tries<5,'FORBIDDEN');
  if(digest(String(input.otp))!==r.otp){query('UPDATE legal_cases SET tries=tries+1 WHERE id=?').run(r.id);return {state:'Código incorrecto'}}
  return state('Contacto verificado');
 }
 if(op==='legal.admin.process'){
  check(['Verificada','Contacto verificado'].includes(r.state),'FORBIDDEN');
  const matches=lookup(r.contact);
  check(matches.length<=1,'FORBIDDEN');
  const account=matches[0];
  if(r.subject)check(account&&digest(account.owner_did)===r.subject,'FORBIDDEN');
  if(r.subject&&r.kind==='Eliminar')check(!query('SELECT 1 FROM node_identity_devices WHERE phone=? AND actor_id=?').get(account.phone,actor),'FORBIDDEN');
  const phone=account?.phone;
  if(phone)for(const row of query('SELECT node_id FROM node_identity_access_nodes WHERE phone=?').all(phone))
   query("INSERT OR IGNORE INTO legal_nodes VALUES(?,?,'Pendiente')").run(r.id,row.node_id);
  if(['Eliminar','WhatsApp','Revocar'].includes(r.kind)&&r.contact.startsWith('+')&&query("SELECT 1 FROM sqlite_master WHERE name='communication_consents'").get()){
   const count=query("UPDATE communication_consents SET active=0 WHERE recipient IN (?,?) AND channel='whatsapp' AND active=1").run(r.contact,r.contact.slice(1)).changes;
   log(r.id,'Consentimientos WhatsApp revocados: '+count);
  }
  if(r.kind==='Eliminar'&&r.subject&&account){
   query('DELETE FROM node_identity_devices WHERE phone=?').run(phone);
   query('DELETE FROM node_identity_identifiers WHERE phone=? AND owner_did=?').run(phone,account.owner_did);
   query("UPDATE node_identity_access SET status='revoked',recovery='',salt='',hash='',version=version+1 WHERE phone=? AND owner_did=?").run(phone,account.owner_did);
   log(r.id,'Acceso revocado y credenciales eliminadas');
  }
  return state('En revisión de nodos y conservación');
 }
 if(op==='legal.admin.done'){
  check(r.state==='En revisión de nodos y conservación'&&input.confirm===true,'FORBIDDEN');
  if(input.node){
   check(query("UPDATE legal_nodes SET state='Confirmado' WHERE id=? AND node=? AND state='Pendiente'").run(r.id,input.node).changes===1,'FORBIDDEN');
   log(r.id,'Respuesta del nodo registrada');return {state:r.state};
  }
  check(!query("SELECT 1 FROM legal_nodes WHERE id=? AND state='Pendiente'").get(r.id),'FORBIDDEN');
  query('UPDATE legal_cases SET contact=NULL,subject=NULL WHERE id=?').run(r.id);
  if(input.retained){
   check(['Obligación fiscal o contable','Reclamo o transacción pendiente','Investigación de fraude'].includes(input.reason),'INVALID_REASON');
   log(r.id,'Conservación limitada: '+input.reason);
  }
  return state(input.retained?'Atendida con conservación legal':'Atendida');
 }
 throw Error('INVALID_ACTION');
 });
}

