// Read-only place lookup. No coordinates or searches enter the DV/catalog stores.
const cache=new Map();let nextRequest=0;
export async function placeSearchHandler(request,response){
 const send=(status,body)=>{response.statusCode=status;response.setHeader('Content-Type','application/json; charset=utf-8');response.setHeader('Cache-Control','no-store');response.end(JSON.stringify(body));};
 try{
  if(request.method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
  let body='';for await(const chunk of request){body+=chunk;if(Buffer.byteLength(body)>4096)return send(413,{error:'REQUEST_TOO_LARGE'});}
  const {query,near}=JSON.parse(body);if(typeof query!=='string'||query.trim().length<3||query.length>200)return send(400,{error:'INVALID_QUERY'});
  const focus=near&&Number.isFinite(near.lat)&&Number.isFinite(near.lng)&&Math.abs(near.lat)<=90&&Math.abs(near.lng)<=180?{lat:Math.round(near.lat*100)/100,lng:Math.round(near.lng*100)/100}:null;
  const q=query.trim(),key=q.toLocaleLowerCase()+JSON.stringify(focus);const old=cache.get(key);
  if(old&&Date.now()-old.at<15*60_000)return send(200,old.value);
  if(Date.now()<nextRequest){response.setHeader('Retry-After','2');return send(429,{error:'SEARCH_RATE_LIMIT'});}
  nextRequest=Date.now()+1200;
  const url=new URL(process.env.UTOPY_PLACE_SEARCH_URL||'https://photon.komoot.io/api/');
  url.searchParams.set('q',q);url.searchParams.set('limit','12');
  if(focus){url.searchParams.set('lat',String(focus.lat));url.searchParams.set('lon',String(focus.lng));url.searchParams.set('location_bias_scale','0.1');}
  const upstream=await fetch(url,{headers:{Accept:'application/json','User-Agent':'UTOPY MS Market place lookup'},signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!upstream.ok)throw Error('provider');const raw=await upstream.text();if(raw.length>256_000)throw Error('size');
  const features=JSON.parse(raw).features;if(!Array.isArray(features))throw Error('shape');
  const results=features.slice(0,12).flatMap(feature=>{
   const [lng,lat]=feature.geometry?.coordinates||[],p=feature.properties||{};
   if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return [];
   const label=[...new Set([p.name,[p.street,p.housenumber].filter(Boolean).join(' '),p.district,p.city,p.state,p.country].filter(value=>typeof value==='string'&&value.trim()))].join(', ').slice(0,240);
   return label?[{label,lat,lng,source:'place-search'}]:[];
  });
  if(focus){const distance=p=>{const rad=Math.PI/180,a=(p.lat-focus.lat)*rad,b=(p.lng-focus.lng)*rad;return Math.sin(a/2)**2+Math.cos(focus.lat*rad)*Math.cos(p.lat*rad)*Math.sin(b/2)**2;};results.sort((a,b)=>distance(a)-distance(b));}
  results.splice(6);const value={results,attribution:'OpenStreetMap · Photon'};
  cache.set(key,{at:Date.now(),value});while(cache.size>200)cache.delete(cache.keys().next().value);
  return send(200,value);
 }catch{return send(502,{error:'PLACE_SEARCH_UNAVAILABLE'});}
}
