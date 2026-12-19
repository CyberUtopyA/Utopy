import {META_WEBHOOK_PATH,sameMetaToken,verifyMetaSignature,normalizeMetaWebhook} from './communication-meta.mjs';
/** Shared provider identity routing; each adapter verifies its own webhook signature. */
export function communicationWebhook(communication,{metaVerifyToken=process.env.META_WEBHOOK_VERIFY_TOKEN,metaAppSecret=process.env.META_APP_SECRET}={}){return async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname===META_WEBHOOK_PATH){
   if(req.method==='GET'){
    if(!metaVerifyToken){res.statusCode=503;res.end(JSON.stringify({error:'META_NOT_CONFIGURED'}));return;}
    const params=url.searchParams,challenge=params.get('hub.challenge');
    if(params.getAll('hub.mode').length!==1||params.getAll('hub.verify_token').length!==1||params.getAll('hub.challenge').length!==1||params.get('hub.mode')!=='subscribe'||!sameMetaToken(params.get('hub.verify_token'),metaVerifyToken)||!challenge||challenge.length>4096){res.statusCode=403;res.end(JSON.stringify({error:'WEBHOOK_REJECTED'}));return;}
    res.setHeader('Content-Type','text/plain; charset=utf-8');res.statusCode=200;res.end(challenge);return;
   }
   if(req.method!=='POST'){res.setHeader('Allow','GET, POST');res.statusCode=405;res.end(JSON.stringify({error:'METHOD_NOT_ALLOWED'}));return;}
   if(!metaAppSecret||!communication){res.statusCode=503;res.end(JSON.stringify({error:'META_NOT_CONFIGURED'}));return;}
   let size=0;const chunks=[];for await(const data of req){const bytes=Buffer.from(data);size+=bytes.length;if(size>1024*1024){res.statusCode=413;res.end(JSON.stringify({error:'REQUEST_TOO_LARGE'}));return;}chunks.push(bytes);}
   const raw=Buffer.concat(chunks);
   try{verifyMetaSignature(raw,req.headers['x-hub-signature-256'],metaAppSecret);}catch{res.statusCode=403;res.end(JSON.stringify({error:'WEBHOOK_REJECTED'}));return;}
   let events;try{events=normalizeMetaWebhook(JSON.parse(raw.toString('utf8')));}catch{res.statusCode=400;res.end(JSON.stringify({error:'INVALID_META_EVENT'}));return;}
   try{const result=communication.receiveMeta(events);res.statusCode=200;res.end(JSON.stringify(result));}catch{res.statusCode=500;res.end(JSON.stringify({error:'WEBHOOK_PERSISTENCE_FAILED'}));}return;
  }
  const shared=/^\/api\/communication\/v1\/webhook\/(telegram)\/([0-9]{1,30})$/.exec(url.pathname);
  const legacy=/^\/api\/communication\/webhook\/([a-zA-Z0-9:._-]{1,160})\/(telegram)$/.exec(url.pathname);
  if(req.method!=='POST'||!shared&&!legacy)throw Error('INVALID_WEBHOOK');
  let size=0;const chunks=[];for await(const data of req){const bytes=Buffer.from(data);size+=bytes.length;if(size>65536)throw Error('REQUEST_TOO_LARGE');chunks.push(bytes);}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const result=shared?await communication.receiveAccount(shared[1],shared[2],req.headers,body):await communication.receive(legacy[1],legacy[2],req.headers,body);
  res.statusCode=200;res.end(JSON.stringify(result));
 }catch{res.statusCode=403;res.end(JSON.stringify({error:'WEBHOOK_REJECTED'}));}
};}
