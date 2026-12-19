import {randomInt,randomUUID} from 'node:crypto';
import {check,identifier} from '../../src/booking/contracts.mjs';
// Same private database, permissions and DV outbox as booking. No money or purchase entries.
export class NodeRaffles{
 constructor(store){this.store=store;store.db.exec(`
 CREATE TABLE IF NOT EXISTS node_raffles(id TEXT PRIMARY KEY,node_id TEXT NOT NULL,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS node_raffle_entries(raffle_id TEXT NOT NULL,participant TEXT NOT NULL,actor_id TEXT NOT NULL,spins INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(raffle_id,participant));
 CREATE TABLE IF NOT EXISTS node_raffle_spins(id TEXT PRIMARY KEY,raffle_id TEXT NOT NULL,participant TEXT NOT NULL,request_key TEXT NOT NULL,body TEXT NOT NULL,UNIQUE(raffle_id,participant,request_key));`);}
 read(nodeId,id){const row=this.store.db.prepare('SELECT body FROM node_raffles WHERE id=? AND node_id=?').get(id,nodeId);check(row,'RAFFLE_NOT_FOUND');return JSON.parse(row.body);}
 publicView(c){return {id:c.id,title:c.title,nodeId:c.nodeId,status:c.status,capacity:c.capacity,spinLimit:c.spinLimit,closesAt:c.closesAt,terms:c.terms,prizes:c.prizes.map(({id,label,color})=>({id,label,color})),enrolled:this.store.db.prepare('SELECT COUNT(*) n FROM node_raffle_entries WHERE raffle_id=?').get(c.id).n};}
 async handle(proof,nodeId,op,input){
  if(op==='raffle.public')return this.store.db.prepare('SELECT body FROM node_raffles WHERE node_id=?').all(nodeId).map(r=>JSON.parse(r.body)).filter(c=>c.status!=='draft').map(c=>this.publicView(c));
  const admin=['raffle.create','raffle.status','raffle.manage','raffle.entries'].includes(op);
  const ctx=await this.store.access(proof,nodeId,admin?'booking.configure':'booking.self',{nodeId,op,...input});
  const participant=ctx.participantId||ctx.actorId;
  if(op==='raffle.manage')return this.store.db.prepare('SELECT body FROM node_raffles WHERE node_id=? ORDER BY rowid DESC').all(nodeId).map(r=>this.publicView(JSON.parse(r.body)));
  if(op==='raffle.create'){
   const {title,terms,capacity,spinLimit,closesAt,prizes,consent}=input;
   check(consent===true,'CONSENT_REQUIRED');check(typeof title==='string'&&title.trim().length>0&&title.length<=100&&typeof terms==='string'&&terms.trim().length>=10&&terms.length<=2000,'INVALID_RAFFLE');
   check(Number.isInteger(capacity)&&capacity>=1&&capacity<=10000&&Number.isInteger(spinLimit)&&spinLimit>=1&&spinLimit<=10,'INVALID_LIMIT');
   check(Number.isFinite(Date.parse(closesAt))&&Date.parse(closesAt)>this.store.now()&&Date.parse(closesAt)<this.store.now()+366*86400000,'INVALID_DATE');
   check(Array.isArray(prizes)&&prizes.length>=1&&prizes.length<=12,'INVALID_PRIZES');
   const clean=prizes.map(p=>{check(typeof p.label==='string'&&p.label.trim()&&p.label.length<=70&&Number.isInteger(p.quantity)&&p.quantity>=1&&p.quantity<=100000&&Number.isInteger(p.weight)&&p.weight>=1&&p.weight<=1000,'INVALID_PRIZES');return {id:randomUUID(),label:p.label.trim(),quantity:p.quantity,weight:p.weight,color:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#dbc4b4'};});
   return this.store.transaction(()=>{const c={id:`raffle:${randomUUID()}`,nodeId,title:title.trim(),terms:terms.trim(),capacity,spinLimit,closesAt,prizes:clean,status:'draft',version:1};this.store.db.prepare('INSERT INTO node_raffles VALUES(?,?,?)').run(c.id,nodeId,JSON.stringify(c));this.store.event(nodeId,'raffle.created',ctx.actorId,{raffleId:c.id,participants:[ctx.actorId,nodeId],version:1});return this.publicView(c);});
  }
  check(identifier(input.id),'INVALID_RAFFLE');
  if(op==='raffle.status')return this.store.transaction(()=>{check(input.consent===true&&['open','closed'].includes(input.status),'CONSENT_REQUIRED');const c=this.read(nodeId,input.id);check(c.status!=='closed'&&Date.parse(c.closesAt)>this.store.now(),'RAFFLE_CLOSED');c.status=input.status;c.version++;this.store.db.prepare('UPDATE node_raffles SET body=? WHERE id=?').run(JSON.stringify(c),c.id);this.store.event(nodeId,'raffle.status',ctx.actorId,{raffleId:c.id,status:c.status,participants:[ctx.actorId,nodeId],version:c.version});return this.publicView(c);});
  if(op==='raffle.entries'){this.read(nodeId,input.id);return this.store.db.prepare('SELECT actor_id actorId,spins FROM node_raffle_entries WHERE raffle_id=?').all(input.id);}
  if(op==='raffle.mine'){this.read(nodeId,input.id);return {entry:this.store.db.prepare('SELECT spins FROM node_raffle_entries WHERE raffle_id=? AND participant=?').get(input.id,participant)||null,results:this.store.db.prepare('SELECT body FROM node_raffle_spins WHERE raffle_id=? AND participant=? ORDER BY rowid').all(input.id,participant).map(r=>JSON.parse(r.body))};}
  check(['raffle.enroll','raffle.spin'].includes(op),'INVALID_ACTION');
  return this.store.transaction(()=>{
   const c=this.read(nodeId,input.id);
   if(op==='raffle.spin'){check(identifier(input.requestKey),'INVALID_IDEMPOTENCY_KEY');const prior=this.store.db.prepare('SELECT body FROM node_raffle_spins WHERE raffle_id=? AND participant=? AND request_key=?').get(c.id,participant,input.requestKey);if(prior)return JSON.parse(prior.body);}
   check(c.status==='open'&&Date.parse(c.closesAt)>this.store.now(),'RAFFLE_CLOSED');
   const entry=this.store.db.prepare('SELECT spins FROM node_raffle_entries WHERE raffle_id=? AND participant=?').get(c.id,participant);
   if(op==='raffle.enroll'){
    check(input.consent===true,'CONSENT_REQUIRED');if(entry)return entry;
    check(this.publicView(c).enrolled<c.capacity,'RAFFLE_FULL');
    this.store.db.prepare('INSERT INTO node_raffle_entries VALUES(?,?,?,0)').run(c.id,participant,ctx.actorId);this.store.event(nodeId,'raffle.enrolled',ctx.actorId,{raffleId:c.id,consent:true,participants:[ctx.actorId,nodeId]});return {spins:0};
   }
   check(entry,'ENROLL_FIRST');check(input.consent===true,'CONSENT_REQUIRED');check(entry.spins<c.spinLimit,'SPIN_LIMIT');
   const available=c.prizes.filter(p=>p.quantity>0),total=available.reduce((n,p)=>n+p.weight,0);check(total>0,'NO_PRIZES');
   let selected=available[0],draw=randomInt(total);for(const p of available){if(draw<p.weight){selected=p;break;}draw-=p.weight;}
   selected.quantity--;c.version++;
   const result={id:`raffle.result:${randomUUID()}`,raffleId:c.id,nodeId,prizeId:selected.id,label:selected.label,spin:entry.spins+1,at:new Date(this.store.now()).toISOString(),status:'pending-redemption',nonTradable:true};
   this.store.db.prepare('UPDATE node_raffles SET body=? WHERE id=?').run(JSON.stringify(c),c.id);
   this.store.db.prepare('UPDATE node_raffle_entries SET spins=spins+1 WHERE raffle_id=? AND participant=?').run(c.id,participant);
   this.store.db.prepare('INSERT INTO node_raffle_spins VALUES(?,?,?,?,?)').run(result.id,c.id,participant,input.requestKey,JSON.stringify(result));
   this.store.event(nodeId,'raffle.result',ctx.actorId,{...result,participants:[ctx.actorId,nodeId]});return result;
  });
 }
}
