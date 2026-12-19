import {randomUUID,createHash} from 'node:crypto';
import {MOBILITY_SCHEMA,mobilityPoint,mobilityPrice,publicMobilityTrip} from '../../src/mobility/contracts.mjs';
import {check,identifier} from '../../src/booking/contracts.mjs';

/** Transactional domain on the existing private node DB and existing DV event log. */
export class NodeMobility{
 constructor(store,host={}){
  this.store=store;this.db=store.db;this.host=host;
  this.db.exec(`CREATE TABLE IF NOT EXISTS mobility_trips(id TEXT PRIMARY KEY,node_id TEXT,passenger TEXT,driver TEXT,vehicle TEXT,status TEXT,version INTEGER,hold_until INTEGER,body TEXT);
   CREATE TABLE IF NOT EXISTS mobility_requests(node_id TEXT,actor_id TEXT,request_key TEXT,digest TEXT,result TEXT,PRIMARY KEY(node_id,actor_id,request_key));
   CREATE TABLE IF NOT EXISTS mobility_availability(node_id TEXT,driver TEXT,available INTEGER,PRIMARY KEY(node_id,driver));`);
  for(const [index,column] of [['mobility_driver_active','driver'],['mobility_vehicle_active','vehicle']]){
   const old=this.db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name=?").get(index);
   if(old&&!old.sql.includes('cancel_requested'))this.db.exec(`DROP INDEX ${index}`);
   this.db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ${index} ON mobility_trips(${column}) WHERE ${column} IS NOT NULL AND status IN ('held','assigned','in_progress','cancel_requested')`);
  }
 }
 now(){return this.store.now();}
 async eligible(nodeId,driverActorId,vehicleId){
  check(typeof this.host.verifyEligibility==='function','MOBILITY_ELIGIBILITY_NOT_CONFIGURED');
  const result=await this.host.verifyEligibility({nodeId,driverActorId,vehicleId,now:this.now(),schema:MOBILITY_SCHEMA});
  check(result?.verified===true&&result.nodeId===nodeId&&result.passengerTransport===true&&identifier(result.complianceRef)&&result.validUntil>this.now(),'MOBILITY_NOT_AUTHORIZED');
  if(driverActorId)check(result.driverActorId===driverActorId&&result.driverVerified===true&&result.vehicleVerified===true&&identifier(result.vehicleId),'MOBILITY_NOT_AUTHORIZED');
  if(vehicleId)check(result.vehicleId===vehicleId,'MOBILITY_NOT_AUTHORIZED');
  return result;
 }
 read(node,id){const row=this.db.prepare('SELECT body FROM mobility_trips WHERE node_id=? AND id=?').get(node,id);check(row,'TRIP_NOT_FOUND');return JSON.parse(row.body);}
 write(trip){this.db.prepare('INSERT INTO mobility_trips VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET driver=excluded.driver,vehicle=excluded.vehicle,status=excluded.status,version=excluded.version,hold_until=excluded.hold_until,body=excluded.body').run(trip.id,trip.nodeId,trip.passengerActorId,trip.driverActorId||null,trip.vehicleId||null,trip.status,trip.version,trip.holdUntil||0,JSON.stringify(trip));}
 event(trip,actor,op){
  return this.store.event(trip.nodeId,`mobility.${op}`,actor,{schema:MOBILITY_SCHEMA,threadId:`mobility:${trip.id}`,tripId:trip.id,status:trip.status,version:trip.version,participants:[...new Set([actor,trip.passengerActorId,trip.nodeId,...(trip.driverActorId?[trip.driverActorId]:[])])],paymentStatus:trip.paymentStatus||'unconfirmed'},{ns:'utopy:mobility',threadId:`mobility:${trip.id}`,traits:['utopy:mobility']});
 }
 expire(){for(const row of this.db.prepare("SELECT body FROM mobility_trips WHERE status='held' AND hold_until<=?").all(this.now())){const trip=JSON.parse(row.body);trip.status='requested';trip.driverActorId=null;trip.vehicleId=null;trip.acceptedProposalId=null;delete trip.agreedPrice;trip.holdUntil=0;trip.version++;this.write(trip);this.event(trip,trip.passengerActorId,'hold.expired');}}
 async flushNotifications(communication){
  if(!communication||typeof this.host.notificationFor!=='function')return;
  this.db.exec('CREATE TABLE IF NOT EXISTS mobility_notification_cursor(id INTEGER PRIMARY KEY CHECK(id=1),sequence INTEGER)');
  let cursor=this.db.prepare('SELECT sequence FROM mobility_notification_cursor WHERE id=1').get()?.sequence||0;
  const rows=this.db.prepare('SELECT sequence,node_id,body FROM living_booking_events WHERE sequence>? ORDER BY sequence LIMIT 100').all(cursor);
  for(const row of rows){
   const event=JSON.parse(row.body);
   if(event.attrs?.schema===MOBILITY_SCHEMA){
    // Host resolves only real authorized channels/recipients; existing queue
    // revalidates operation, consent and connection before accepting and sending.
    const messages=await this.host.notificationFor(event);
    check(Array.isArray(messages)&&messages.length<=20,'INVALID_NOTIFICATION');
    for(const message of messages){
     check(message.nodeId===row.node_id,'NODE_MISMATCH');
     const requestKey=`mobility:${createHash('sha256').update(`${event.id}:${message.channel}:${message.recipient}`).digest('hex')}`;
     await communication.enqueue(row.node_id,{...message,requestKey});
    }
   }
   cursor=row.sequence;
   this.db.prepare('INSERT INTO mobility_notification_cursor VALUES(1,?) ON CONFLICT(id) DO UPDATE SET sequence=excluded.sequence').run(cursor);
  }
 }
 async handle(proof,nodeId,op,input){
  const driver=input.asDriver===true;
  const context=await this.store.access(proof,nodeId,driver?'mobility.drive':'mobility.self',{nodeId,op,...input});
  const actor=context.actorId;
  if(op==='mobility.status')return {schema:MOBILITY_SCHEMA,nodeId,eligible:await this.eligible(nodeId,driver?actor:undefined).then(()=>true).catch(()=>false),available:driver&&this.db.prepare('SELECT available FROM mobility_availability WHERE node_id=? AND driver=?').get(nodeId,actor)?.available===1,routingReady:false,liveTrackingReady:false,electronicPaymentReady:false};
  check(['mobility.list','mobility.command','mobility.availability'].includes(op),'INVALID_ACTION');
  let eligibility;
  if(driver)eligibility=await this.eligible(nodeId,actor);
  if(op==='mobility.list'){
   return this.store.transaction(()=>{this.expire();return {schema:MOBILITY_SCHEMA,trips:this.db.prepare(`SELECT body FROM mobility_trips WHERE node_id=? ${driver?"AND (status IN ('requested','proposed') OR driver=?)": 'AND passenger=?'} ORDER BY rowid DESC LIMIT 100`).all(nodeId,actor).map(row=>publicMobilityTrip(JSON.parse(row.body),actor,driver))};});
  }
  if(op==='mobility.availability'){
   check(driver&&typeof input.available==='boolean','FORBIDDEN');
   this.store.transaction(()=>{
    const stateId=`mobility.availability:${nodeId}:${actor}`;
    const old=this.db.prepare("SELECT body FROM living_booking_events WHERE json_extract(body,'$.id')=? ORDER BY sequence DESC LIMIT 1").get(stateId);
    this.db.prepare('INSERT INTO mobility_availability VALUES(?,?,?) ON CONFLICT(node_id,driver) DO UPDATE SET available=excluded.available').run(nodeId,actor,input.available?1:0);
    this.store.event(nodeId,'mobility.availability',actor,{schema:MOBILITY_SCHEMA,available:input.available,participants:[actor,nodeId]},{ns:'utopy:mobility',stateId,version:old?JSON.parse(old.body).meta.version+1:1,traits:['utopy:mobility']});
   });
   return {schema:MOBILITY_SCHEMA,available:input.available};
  }
  check(identifier(input.requestKey),'INVALID_IDEMPOTENCY_KEY');
  const cmd=structuredClone(input.command||{});
  check(['request','propose','accept','confirm','start','complete','cancel','reject','incident'].includes(cmd.op),'INVALID_ACTION');
  if(cmd.op==='request'){check(!driver&&cmd.consent===true,'CONSENT_REQUIRED');mobilityPoint(cmd.origin);mobilityPoint(cmd.destination);eligibility=await this.eligible(nodeId);}
  if(cmd.op==='propose'){check(driver,'FORBIDDEN');mobilityPrice(cmd.price);check(this.db.prepare('SELECT available FROM mobility_availability WHERE node_id=? AND driver=?').get(nodeId,actor)?.available===1,'DRIVER_UNAVAILABLE');}
  if(['confirm','start','complete'].includes(cmd.op))check(driver,'FORBIDDEN');
  if(cmd.op==='accept')check(!driver&&cmd.consent===true,'CONSENT_REQUIRED');
  if(cmd.op==='accept'){
   const trip=this.read(nodeId,cmd.id),proposal=trip.proposals.find(item=>item.id===cmd.proposalId);
   check(proposal,'PROPOSAL_NOT_FOUND');eligibility=await this.eligible(nodeId,proposal.driverActorId,proposal.vehicleId);
  }
  return this.store.transaction(()=>{
   this.expire();
   if(eligibility)check(eligibility.validUntil>this.now(),'MOBILITY_NOT_AUTHORIZED');
   const digest=createHash('sha256').update(JSON.stringify({driver,cmd})).digest('hex');
   const prior=this.db.prepare('SELECT digest,result FROM mobility_requests WHERE node_id=? AND actor_id=? AND request_key=?').get(nodeId,actor,input.requestKey);
   if(prior){check(prior.digest===digest,'IDEMPOTENCY_CONFLICT');return JSON.parse(prior.result);}
   let trip=cmd.op==='request'?{id:`trip:${randomUUID()}`,schema:MOBILITY_SCHEMA,nodeId,passengerActorId:actor,origin:mobilityPoint(cmd.origin),destination:mobilityPoint(cmd.destination),consent:true,status:'requested',version:0,proposals:[],paymentStatus:'unconfirmed',createdAt:new Date(this.now()).toISOString()}:this.read(nodeId,cmd.id);
   if(cmd.op==='request'){
    check(this.db.prepare("SELECT count(*) n FROM mobility_trips WHERE passenger=? AND status NOT IN ('completed','cancelled')").get(actor).n<3,'REQUEST_LIMIT');
    check(this.db.prepare('SELECT count(*) n FROM mobility_trips WHERE passenger=? AND json_extract(body,\'$.createdAt\')>?').get(actor,new Date(this.now()-3600000).toISOString()).n<30,'REQUEST_LIMIT');
   }
   if(cmd.op!=='request'){
    check(cmd.version===trip.version,'VERSION_CONFLICT');
    check(driver?(!trip.driverActorId||trip.driverActorId===actor):trip.passengerActorId===actor,'FORBIDDEN');
    if(driver&&!['propose','reject'].includes(cmd.op))check(trip.driverActorId===actor,'FORBIDDEN');
    if(driver&&['confirm','start','complete'].includes(cmd.op))check(eligibility.vehicleId===trip.vehicleId,'MOBILITY_NOT_AUTHORIZED');
   }
   if(cmd.op==='propose'){
    check(actor!==trip.passengerActorId,'FORBIDDEN');
    check(['requested','proposed'].includes(trip.status),'INVALID_TRANSITION');
    trip.proposals=trip.proposals.filter(item=>item.driverActorId!==actor);
    check(trip.proposals.length<50,'PROPOSAL_LIMIT');
    trip.proposals.push({id:`proposal:${randomUUID()}`,driverActorId:actor,vehicleId:eligibility.vehicleId,price:mobilityPrice(cmd.price),expiresAt:this.now()+10*60000});trip.status='proposed';
   }else if(cmd.op==='accept'){
    check(['requested','proposed'].includes(trip.status),'INVALID_TRANSITION');
    const proposal=trip.proposals.find(item=>item.id===cmd.proposalId);check(proposal&&proposal.expiresAt>this.now(),'PROPOSAL_EXPIRED');
    trip={...trip,driverActorId:proposal.driverActorId,vehicleId:proposal.vehicleId,acceptedProposalId:proposal.id,agreedPrice:proposal.price,status:'held',holdUntil:this.now()+120000};
   }else if(cmd.op==='confirm'){
    check(trip.status==='held'&&trip.driverActorId===actor&&trip.holdUntil>this.now(),'INVALID_TRANSITION');trip.status='assigned';trip.holdUntil=0;
   }else if(cmd.op==='start'||cmd.op==='complete'){
    check(trip.driverActorId===actor&&trip.status===(cmd.op==='start'?'assigned':'in_progress'),'INVALID_TRANSITION');trip.status=cmd.op==='start'?'in_progress':'completed';
   }else if(cmd.op==='cancel'){
    check(!['completed','cancelled'].includes(trip.status)&&cmd.consent===true,'INVALID_TRANSITION');
    trip.status=!driver&&['in_progress','cancel_requested'].includes(trip.status)?'cancel_requested':'cancelled';trip.holdUntil=0;
   }else if(cmd.op==='reject'){
    check(driver&&['requested','proposed'].includes(trip.status),'INVALID_TRANSITION');trip.proposals=trip.proposals.filter(item=>item.driverActorId!==actor);
   }else if(cmd.op==='incident'){
    check(typeof cmd.text==='string'&&cmd.text.trim()&&cmd.text.length<=1000,'INVALID_REPORT');
    check((trip.incidents||[]).length<20,'REPORT_LIMIT');
    // Sensitive incident text is private transactional data, never a public map signal.
    trip.incidents=[...(trip.incidents||[]),{actorId:actor,text:cmd.text.trim(),at:this.now()}];

   }
   trip.version++;trip.updatedAt=new Date(this.now()).toISOString();
   try{this.write(trip);}catch(error){if(/UNIQUE constraint failed: mobility_trips\.(driver|vehicle)/.test(error.message))throw Error('DRIVER_ALREADY_ASSIGNED');throw error;}
   const event=this.event(trip,actor,cmd.op);
   const result={schema:MOBILITY_SCHEMA,trip:publicMobilityTrip(trip,actor,driver),event};
   this.db.prepare('INSERT INTO mobility_requests VALUES(?,?,?,?,?)').run(nodeId,actor,input.requestKey,digest,JSON.stringify(result));
   return result;
  });
 }
}
