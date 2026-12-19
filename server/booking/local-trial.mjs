import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {runtimeBookingAuthorizer} from './runtime-adapter.mjs';
import {LivingBookingStore} from './store.mjs';
import {livingBookingHandler} from './http.mjs';
import {NodeRaffles} from './raffles.mjs';
import {NodeContent} from './node-content.mjs';
import {projectPublishedMedia} from '../../src/media/publishedMedia.mjs';
import {check} from '../../src/booking/contracts.mjs';
const digest=v=>createHash('sha256').update(v).digest('hex');
const phone=v=>String(v||'').replace(/[ ()-]/g,'');
const passwordHash=(v,salt)=>scryptSync(v,salt,64).toString('hex');
// Explicit loopback-only test host. This module is NEVER mounted by production run.mjs.
export function createLocalTrial({path,origin,accounts,publishedMediaSeeds=[]}){
 const context=new AsyncLocalStorage(),sessions=new Map(),attempts=new Map();
 const signed=runtimeBookingAuthorizer({runtime:{authorities:{accepts:()=>true}},authorizeNode:()=>true});
 const store=new LivingBookingStore(path,{authorize:async input=>{
  const session=context.getStore();check(session,'FORBIDDEN');const a=store.db.prepare('SELECT * FROM trial_accounts WHERE id=?').get(session.accountId);check(a,'FORBIDDEN');
  check(input.nodeId===a.node_id||a.role==='client'&&input.action==='booking.self','FORBIDDEN');
  check(['booking.self','booking.configure','booking.manage'].includes(input.action),'FORBIDDEN');check(a.role==='manager'||input.action==='booking.self','FORBIDDEN');
  const verified=await signed(input);return {...verified,participantId:`trial:${a.id}`};
 }});
 const event=store.event.bind(store);store.event=(nodeId,kind,actorId,attrs,options)=>event(nodeId,kind,actorId,{...attrs,simulation:true,nonTradable:true},options);
 store.db.exec('CREATE TABLE IF NOT EXISTS trial_accounts(id TEXT PRIMARY KEY,phone TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,hash TEXT NOT NULL,node_id TEXT NOT NULL,role TEXT NOT NULL,name TEXT NOT NULL)');
 const initial=[];
 for(const a of accounts){check(/^\+[1-9]\d{7,14}$/.test(phone(a.phone)),'INVALID_PHONE');if(store.db.prepare('SELECT id FROM trial_accounts WHERE phone=?').get(phone(a.phone)))continue;const password=randomBytes(18).toString('base64url'),salt=randomBytes(24).toString('hex');store.db.prepare('INSERT INTO trial_accounts VALUES(?,?,?,?,?,?,?)').run(randomUUID(),phone(a.phone),salt,passwordHash(password,salt),a.nodeId,'manager',a.name);initial.push({phone:phone(a.phone),name:a.name,password});}
 const raffles=new NodeRaffles(store),content=new NodeContent(store,{}),booking=livingBookingHandler(store,{raffles,content});
 // Test seed uses the SAME content tables and editor. Never overwrite edits/deletions on restart.
 store.db.exec('CREATE TABLE IF NOT EXISTS trial_media_installs(node_id TEXT,slug TEXT,PRIMARY KEY(node_id,slug))');
 for(const seed of publishedMediaSeeds){if(store.db.prepare('SELECT 1 FROM trial_media_installs WHERE node_id=? AND slug=?').get(seed.nodeId,seed.slug))continue;
  const posts=projectPublishedMedia(seed.feed,seed.nodeId,seed.slug);store.transaction(()=>{for(const post of posts){for(const asset of [...post.assets,...(post.coverAsset?[{...post.coverAsset,nodeId:seed.nodeId}]:[])])store.db.prepare('INSERT OR IGNORE INTO node_content_assets VALUES(?,?,?)').run(seed.nodeId,asset.checksum,JSON.stringify(asset));store.db.prepare('INSERT OR IGNORE INTO node_content_posts VALUES(?,?,?,?)').run(seed.nodeId,post.id,post.version,JSON.stringify(post));}store.db.prepare('INSERT INTO trial_media_installs VALUES(?,?)').run(seed.nodeId,seed.slug);content.projection(seed.nodeId,seed.nodeId);});
 }
 const view=a=>({name:a.name,nodeId:a.node_id,role:a.role,phone:a.phone,simulation:true,nonTradable:true});
 const send=(res,status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(value));};
 const sessionFor=req=>{const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('utopy_trial='))?.slice(12);const found=token?sessions.get(digest(token)):null;if(!found||found.expires<Date.now())return null;return found;};
 const handler=async(req,res)=>{
  try{
   check(['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress),'FORBIDDEN');
   check(req.method==='POST'&&req.headers.origin===origin&&String(req.headers['content-type']||'').startsWith('application/json'),'FORBIDDEN');
   const url=new URL(req.url,origin),session=sessionFor(req);
   if(url.pathname==='/api/trial/booking'){check(session,'FORBIDDEN');return context.run(session,()=>booking(req,res));}
   let raw='';for await(const chunk of req){raw+=chunk;check(Buffer.byteLength(raw)<=4096,'REQUEST_TOO_LARGE');}const body=JSON.parse(raw||'{}');
   if(url.pathname==='/api/trial/login'){
    const key=phone(body.phone),now=Date.now(),old=attempts.get(key)||{count:0,until:now+900000};if(old.until<now){old.count=0;old.until=now+900000;}check(old.count<6,'TOO_MANY_ATTEMPTS');old.count++;attempts.set(key,old);while(attempts.size>1000)attempts.delete(attempts.keys().next().value);
    check(typeof body.password==='string'&&body.password.length<=256,'INVALID_LOGIN');const a=store.db.prepare('SELECT * FROM trial_accounts WHERE phone=?').get(key),salt=a?.salt||'invalid-account-salt';const given=Buffer.from(passwordHash(body.password,salt),'hex');check(a&&timingSafeEqual(given,Buffer.from(a.hash,'hex')),'INVALID_LOGIN');attempts.delete(key);
    const token=randomBytes(32).toString('base64url');sessions.set(digest(token),{accountId:a.id,expires:now+8*3600000});while(sessions.size>1000)sessions.delete(sessions.keys().next().value);
    res.setHeader('Set-Cookie',`utopy_trial=${token}; HttpOnly; SameSite=Strict; Path=/api/trial; Max-Age=28800`);return send(res,200,view(a));
   }
   if(url.pathname==='/api/trial/register'){
    check(/^\+[1-9]\d{7,14}$/.test(phone(body.phone))&&typeof body.password==='string'&&body.password.length>=12&&body.password.length<=256,'INVALID_REGISTRATION');check(body.consent===true,'CONSENT_REQUIRED');
    check(store.db.prepare('SELECT COUNT(*) n FROM trial_accounts').get().n<200,'TRIAL_FULL');check(!store.db.prepare('SELECT id FROM trial_accounts WHERE phone=?').get(phone(body.phone)),'ACCOUNT_EXISTS');
    const salt=randomBytes(24).toString('hex');store.db.prepare('INSERT INTO trial_accounts VALUES(?,?,?,?,?,?,?)').run(randomUUID(),phone(body.phone),salt,passwordHash(body.password,salt),'','client',String(body.name||'Participante').slice(0,80));return send(res,200,{created:true});
   }
   check(session,'FORBIDDEN');const a=store.db.prepare('SELECT * FROM trial_accounts WHERE id=?').get(session.accountId);check(a,'FORBIDDEN');
   if(url.pathname==='/api/trial/session')return send(res,200,view(a));
   if(url.pathname==='/api/trial/logout'){for(const [key,value] of sessions)if(value===session)sessions.delete(key);res.setHeader('Set-Cookie','utopy_trial=; HttpOnly; SameSite=Strict; Path=/api/trial; Max-Age=0');return send(res,200,{closed:true});}
   if(url.pathname==='/api/trial/password'){
    check(typeof body.currentPassword==='string'&&body.currentPassword.length<=256&&typeof body.password==='string'&&body.password.length>=12&&body.password.length<=256,'INVALID_PASSWORD');check(timingSafeEqual(Buffer.from(passwordHash(body.currentPassword,a.salt),'hex'),Buffer.from(a.hash,'hex')),'INVALID_LOGIN');const salt=randomBytes(24).toString('hex');store.db.prepare('UPDATE trial_accounts SET salt=?,hash=? WHERE id=?').run(salt,passwordHash(body.password,salt),a.id);for(const [key,value] of sessions)if(value.accountId===a.id&&value!==session)sessions.delete(key);return send(res,200,{changed:true});
   }
   throw Error('INVALID_ACTION');
  }catch(error){return send(res,error.message==='FORBIDDEN'?403:400,{error:/^[A-Z_]+$/.test(error.message)?error.message:'TRIAL_ERROR'});}
 };
 return {store,handler,initial,close:()=>store.close()};
}
