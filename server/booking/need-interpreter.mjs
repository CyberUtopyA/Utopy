// Optional host adapter for the existing SYMBIOSIS core. No browser model downloads.
export function llamaNeedAdapter({endpoint,model,fetchImpl=fetch}){
 const url=new URL(endpoint);
 if(!['http:','https:'].includes(url.protocol)||!model)throw Error('Invalid interpreter configuration');
 return async({text,signal})=>{
  const response=await fetchImpl(url,{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model,temperature:0,max_tokens:240,stream:false,response_format:{type:'json_object'},messages:[{role:'system',content:'Extract a need. Return only JSON with query (original user text), type (general, mobility, delivery, shipment, distribution, nearby), constraints (array of explicit short strings). No actions, prices, locations or availability may be invented. /no_think'},{role:'user',content:text}]})});
  if(!response.ok)throw Error('Interpreter unavailable');
  const body=await response.text();if(body.length>32768)throw Error('Interpreter output too large');
  const value=JSON.parse(body);return JSON.parse(value.choices?.[0]?.message?.content||'null');
 };
}
