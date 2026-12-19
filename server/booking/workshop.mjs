import {check,iso} from '../../src/booking/contracts.mjs';
const field=v=>{check(typeof v==='string'&&v.trim()&&v.length<=500,'INVALID_FIELD');return v.trim()};
export async function workshop(store,proof,nodeId,input){
 const {action,id,version}=input;
 const admin=!['Reparar','Renovar','Seguimiento','Aprobar','Rechazar','Consultar'].includes(action);
 const {actorId}=await store.access(proof,nodeId,admin?'booking.configure':'booking.self',{op:'workshop',nodeId,...input});
 return store.transaction(()=>{
 const db=store.db,now=store.now();
 db.exec('CREATE TABLE IF NOT EXISTS workshop_orders(node TEXT,owner TEXT,id TEXT,body TEXT,PRIMARY KEY(node,id))');
 if(['Seguimiento','Cola'].includes(action)){
 const rows=db.prepare('SELECT body FROM workshop_orders WHERE node=? AND (?=1 OR owner=?) ORDER BY rowid DESC').all(nodeId,+admin,actorId);
 return {now,orders:rows.map(r=>JSON.parse(r.body))};
 }
 let o;
 if(['Reparar','Renovar'].includes(action)){
 check(store.config(nodeId).presentation.preset==='technical','FORBIDDEN');
 check(typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id),'INVALID_ID');
 o={id,owner:actorId,kind:action,device:field(input.device),detail:field(input.detail),stage:0,version:0,history:[],work:0,wait:0};
 db.prepare('INSERT INTO workshop_orders VALUES(?,?,?,?)').run(nodeId,actorId,id,'{}');
 }else{
 const row=db.prepare('SELECT body FROM workshop_orders WHERE node=? AND id=?').get(nodeId,id);
 check(row,'FORBIDDEN');o=JSON.parse(row.body);
 check(admin||actorId===o.owner,'FORBIDDEN');check(version===o.version,'VERSION_CONFLICT');
 const stop=()=>{if(o.timer)o[o.timer]+=now-o.since;o.timer=null};
 if(o.kind==='Renovar'){
 if(action==='Ofertar'){
 check(o.answer!=='Aprobar'&&Number.isSafeInteger(input.amount)&&input.amount>=0,'INVALID_PRICE');
 check(['Compra','Parte de pago','Intercambio','Reparar antes de vender'].includes(input.type)&&typeof input.final==='boolean','INVALID_FIELD');
 o.offer={type:input.type,amount:input.amount,final:input.final,terms:field(input.note)};o.answer=null;
 }else{
 check(o.offer?.final&&!o.answer&&['Aprobar','Rechazar'].includes(action),'INVALID_TRANSITION');o.answer=action;
 }
 }else if(action==='Consultar'){check(o.quote,'INVALID_TRANSITION');o.question=field(input.note)}
 else if(action==='Aprobar'||action==='Rechazar'){
 check(o.stage===4&&!o.answer,'INVALID_TRANSITION');o.answer=action;
 }else if(action==='Cotizar'){
 check([2,3,4].includes(o.stage)&&o.answer!=='Aprobar','INVALID_TRANSITION');
 const {parts,labor}=input;
 check([parts,labor,parts+labor].every(n=>Number.isSafeInteger(n)&&n>=0),'INVALID_PRICE');
 o.quote={parts,labor,diagnosis:field(input.note),warranty:field(input.warranty),eta:iso(input.eta)};
 check(Date.parse(o.quote.eta)>now,'INVALID_DATE');o.answer=null;o.stage=3;
 }else if(action==='Avanzar'){
 check([0,1,3,5,6,7].includes(o.stage),'INVALID_TRANSITION');
 if(!o.stage){o.received=now;o.tech=field(input.note)}
 if(o.stage===5)stop();
 if(o.stage===6)o.tests=field(input.note);
 if(o.stage===7)o.end=now;
 o.stage++;
 }else{
 check(['Iniciar','Pausar','Repuestos'].includes(action)&&o.answer==='Aprobar'&&[4,5].includes(o.stage),'INVALID_TRANSITION');
 check(o.stage===5||action==='Iniciar','INVALID_TRANSITION');
 stop();o.stage=5;o.since=now;o.timer=action==='Iniciar'?'work':action==='Repuestos'?'wait':null;
 }
 }
 o.version++;o.history.push({action,stage:o.stage,at:now,note:o.question&&action==='Consultar'?o.question:undefined,offer:o.offer,quote:action==='Cotizar'?o.quote:undefined});
 db.prepare('UPDATE workshop_orders SET body=? WHERE node=? AND id=?').run(JSON.stringify(o),nodeId,id);
 store.event(nodeId,'workshop.change',actorId,{orderId:id,stage:o.stage,version:o.version,action,participants:[nodeId,o.owner]});
 return {id};
 });
}
