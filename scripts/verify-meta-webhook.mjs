import {createHmac,randomBytes} from 'node:crypto';
import {META_WEBHOOK_PATH} from '../server/booking/communication-meta.mjs';
// Run privately on the host. Never put secrets in arguments, URLs printed to
// stdout, VITE_ variables, or a public test endpoint. No real messages are sent.
try{
 const value=process.argv.find(a=>a.startsWith('--url='))?.slice(6)||(process.env.UTOPY_COMMUNICATION_PUBLIC_ORIGIN?new URL(META_WEBHOOK_PATH,process.env.UTOPY_COMMUNICATION_PUBLIC_ORIGIN).href:'');
 if(!value)throw Error('PUBLIC_WEBHOOK_URL_REQUIRED');const url=new URL(value);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!==META_WEBHOOK_PATH)throw Error('INVALID_PUBLIC_WEBHOOK_URL');
 const token=process.env.META_WEBHOOK_VERIFY_TOKEN,secret=process.env.META_APP_SECRET;if(!token||!secret)throw Error('META_SERVER_VARIABLES_REQUIRED');
 const request=(target,options={})=>fetch(target,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
 const challenge=randomBytes(24).toString('hex'),get=new URL(url);get.search=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':token,'hub.challenge':challenge}).toString();
 let r=await request(get);if(r.status!==200||!/^text\/plain\b/i.test(r.headers.get('content-type')||'')||await r.text()!==challenge)throw Error('PUBLIC_GET_CHALLENGE_FAILED');
 get.searchParams.set('hub.verify_token',randomBytes(32).toString('hex'));r=await request(get);if(r.status!==403)throw Error('PUBLIC_GET_REJECTION_FAILED');
 const raw=Buffer.from('{"object":"page","entry":[]}'),signature='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
 r=await request(url,{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature},body:raw});
 if(r.status!==200||!/^application\/json\b/i.test(r.headers.get('content-type')||''))throw Error('PUBLIC_POST_FAILED');
 const result=await r.json();if(result.accepted!==true||result.received!==0)throw Error('PUBLIC_POST_FAILED');
 r=await request(url,{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':'sha256='+'0'.repeat(64)},body:raw});if(r.status!==403)throw Error('PUBLIC_SIGNATURE_REJECTION_FAILED');
 console.log(JSON.stringify({url:url.href,https:true,getChallenge:'PASS',invalidToken:'PASS',signedPost:'PASS',invalidSignature:'PASS',note:'Empty signed notification only; real Meta subscription, accounts and inbox delivery still need provider verification.'},null,2));
}catch(error){
 const safe=new Set(['PUBLIC_WEBHOOK_URL_REQUIRED','INVALID_PUBLIC_WEBHOOK_URL','META_SERVER_VARIABLES_REQUIRED','PUBLIC_GET_CHALLENGE_FAILED','PUBLIC_GET_REJECTION_FAILED','PUBLIC_POST_FAILED','PUBLIC_SIGNATURE_REJECTION_FAILED']);
 console.error(safe.has(error.message)?error.message:'PUBLIC_WEBHOOK_NETWORK_OR_RESPONSE_FAILED');process.exitCode=1;
}
