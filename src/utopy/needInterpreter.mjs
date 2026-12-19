// Advisory interpreter. Never emits DVs or executes capabilities.
export function deterministicNeed(text){
 const query=String(text||'').trim().slice(0,500);
 const normalized=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const type=/traslado|transporte|llevame|\bviaj(?:ar|e|es)\b/.test(normalized)?'mobility':/delivery/.test(normalized)?'delivery':/envio|encomienda/.test(normalized)?'shipment':/distribucion/.test(normalized)?'distribution':/cerca/.test(normalized)?'nearby':'general';
 return {query,type,constraints:[],source:'deterministic'};
}
export async function interpretLivingNeed(text,adapter,{timeoutMs=800}={}){
 const fallback=deterministicNeed(text);
 if(!adapter)return fallback;
 const controller=new AbortController();let timer;
 try{
  const raw=await Promise.race([adapter({text:fallback.query,signal:controller.signal}),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('timeout'));},timeoutMs);})]);
  if(!raw||typeof raw!=='object'||Object.keys(raw).some(key=>!['query','type','constraints'].includes(key)))return fallback;
  if(typeof raw.query!=='string'||raw.query.length>500||!['general','mobility','delivery','shipment','distribution','nearby'].includes(raw.type)||!Array.isArray(raw.constraints)||raw.constraints.length>12||raw.constraints.some(value=>typeof value!=='string'||value.length>160))return fallback;
  // Preserve the user's statement; a model cannot silently replace the request.
  return {...fallback,type:raw.type,constraints:raw.constraints,source:'adapter'};
 }catch{return fallback;}finally{clearTimeout(timer);controller.abort();}
}
