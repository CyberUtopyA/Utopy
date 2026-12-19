import {telegramCommunicationAdapter} from './communication-telegram.mjs';

/** One backend deployment; node/account routing is resolved by the shared store. */
export function sharedCommunicationHost(host, publicOrigin) {
 let origin;
 if(publicOrigin){
  const url=new URL(publicOrigin);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('COMMUNICATION_PUBLIC_ORIGIN_REQUIRED');
  origin=url.origin;
 }
 return {...host,
  adapters:{telegram:telegramCommunicationAdapter(),...host.adapters},
  webhookUrl:host.webhookUrl || (origin ? (_node,channel,accountId)=>(['whatsapp','instagram','messenger'].includes(channel)?origin+'/api/communication/v1/webhooks/meta':`${origin}/api/communication/v1/webhook/${encodeURIComponent(channel)}/${encodeURIComponent(accountId)}`) : undefined),
 };
}
