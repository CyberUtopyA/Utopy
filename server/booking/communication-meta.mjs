import {createHmac,timingSafeEqual} from 'node:crypto';
import {COMMUNICATION_SCHEMA} from '../../src/communication/contracts.mjs';
const check=(value,code)=>{if(!value)throw Error(code);};
export const META_WEBHOOK_PATH='/api/communication/v1/webhooks/meta';
export function sameMetaToken(actual,expected){
 if(typeof actual!=='string'||typeof expected!=='string'||!expected||actual.length>4096)return false;
 const a=Buffer.from(actual),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);
}
export function verifyMetaSignature(raw,signature,secret){
 check(typeof secret==='string'&&secret.length>0,'META_NOT_CONFIGURED');
 check(Buffer.isBuffer(raw)&&typeof signature==='string'&&/^sha256=[a-f0-9]{64}$/i.test(signature),'INVALID_WEBHOOK_SIGNATURE');
 const expected=createHmac('sha256',secret).update(raw).digest(),supplied=Buffer.from(signature.slice(7),'hex');
 check(timingSafeEqual(expected,supplied),'INVALID_WEBHOOK_SIGNATURE');
}
const id=value=>typeof value==='string'&&value.length>0&&value.length<=512;
const accountId=value=>typeof value==='string'&&/^\d{1,40}$/.test(value);
const time=(value,seconds=false)=>{const n=Number(value)*(seconds?1000:1);check(Number.isFinite(n)&&n>0&&n<=8640000000000000,'INVALID_META_EVENT');return new Date(n).toISOString();};
const mediaText={image:'Imagen recibida',video:'Video recibido',audio:'Audio recibido',document:'Documento recibido',sticker:'Sticker recibido',location:'Ubicaci\u00f3n recibida',contacts:'Contacto recibido',reaction:'Reacci\u00f3n recibida'};
/** Only identifiers from signed provider fields are eligible for account routing. */
export function normalizeMetaWebhook(body){
 check(body&&typeof body==='object'&&Array.isArray(body.entry)&&body.entry.length<=100,'INVALID_META_EVENT');
 const events=[];
 const push=(channel,externalAccountId,event)=>{check(events.length<1000,'INVALID_META_EVENT');events.push({channel,externalAccountId,event:{schema:COMMUNICATION_SCHEMA,channel,identityLinked:false,...event}});};
 if(body.object==='whatsapp_business_account'){
  for(const entry of body.entry){check(Array.isArray(entry.changes)&&entry.changes.length<=100,'INVALID_META_EVENT');for(const change of entry.changes){
   if(change.field!=='messages')continue;const v=change.value;check(v&&v.messaging_product==='whatsapp'&&accountId(v.metadata?.phone_number_id),'INVALID_META_EVENT');const account=v.metadata.phone_number_id;
   check((v.messages===undefined||Array.isArray(v.messages))&&(v.statuses===undefined||Array.isArray(v.statuses)),'INVALID_META_EVENT');
   for(const m of v.messages||[]){check(id(m.id)&&accountId(m.from),'INVALID_META_EVENT');
    const text=m.type==='text'?m.text?.body:m.button?.text||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||m[m.type]?.caption||mediaText[m.type]||'Mensaje recibido';
    check(typeof text==='string','INVALID_META_EVENT');push('whatsapp',account,{externalEventId:m.id,externalMessageId:m.id,externalConversationId:m.from,sender:{externalId:m.from},direction:'inbound',type:m.type||'message',providerPayload:m,text:text.slice(0,4096),occurredAt:time(m.timestamp,true)});
   }
   for(const status of v.statuses||[]){check(id(status.id)&&accountId(status.recipient_id)&&['sent','delivered','read','failed','deleted'].includes(status.status),'INVALID_META_EVENT');push('whatsapp',account,{externalEventId:status.id+':'+status.status+':'+status.timestamp,externalMessageId:status.id,externalConversationId:status.recipient_id,direction:'outbound',type:'receipt',deliveryStatus:status.status,providerPayload:status,text:'',occurredAt:time(status.timestamp,true)});}
  }}
 }else if(['page','instagram'].includes(body.object)){
  const channel=body.object==='page'?'messenger':'instagram';for(const entry of body.entry){check(accountId(entry.id),'INVALID_META_EVENT');if(entry.messaging===undefined)continue;check(Array.isArray(entry.messaging)&&entry.messaging.length<=100,'INVALID_META_EVENT');for(const m of entry.messaging){
   if(!m.message||m.message.is_echo)continue;check(accountId(m.recipient?.id)&&m.recipient.id===entry.id&&accountId(m.sender?.id)&&id(m.message.mid),'INVALID_META_EVENT');
   const text=m.message.text??(m.message.attachments?.length?'Archivo recibido':'Mensaje recibido');check(typeof text==='string','INVALID_META_EVENT');
   push(channel,entry.id,{externalEventId:m.message.mid,externalMessageId:m.message.mid,externalConversationId:m.sender.id,sender:{externalId:m.sender.id},direction:'inbound',type:'message',providerPayload:m,text:text.slice(0,4096),occurredAt:time(m.timestamp)});
  }}
 } // Other signed Meta subscriptions do not create inbox messages.
 return events;
}
