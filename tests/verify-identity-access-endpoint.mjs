import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,entries:[]},server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
const old=globalThis.location;globalThis.location={origin:'https://market.utopy.live'};
try{
 const {identityAccessEndpoint,recoverNodeIdentity}=await vite.ssrLoadModule('/src/booking/identityAccessClient.ts');
 assert.equal(identityAccessEndpoint({nodeId:'node:existing'}),'https://market.utopy.live/api/living-booking');
 assert.equal(identityAccessEndpoint({nodeId:'node:own',manifest:{attrs:{endpoints:{identityAccess:'https://own.invalid/access'}}}}),'https://own.invalid/access');
 assert.throws(()=>identityAccessEndpoint({}));
 assert.throws(()=>identityAccessEndpoint({nodeId:'node:bad',manifest:{attrs:{endpoints:{identityAccess:'http://unsafe.invalid'}}}}));
 const originalFetch=globalThis.fetch,calls=[];
 try{
  globalThis.fetch=async (_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return Response.json(body.op==='identity.login'?{ok:false,error:'INVALID_ACTION'}:body.op==='identity.lookup'?{ok:true,result:{manifest:{attrs:{nodeId:'node:bassi',slug:'bassi'}}}}:{ok:false,error:'INVALID_CREDENTIALS'});};
  await assert.rejects(recoverNodeIdentity(null,'+595000000000','fixture-only','bassi'),/Revisá el celular/);
  assert.deepEqual(calls.map(x=>x.op),['identity.login','identity.lookup','identity.recover']);
  assert.equal(calls[2].nodeId,'node:bassi');
  calls.length=0;globalThis.fetch=async (_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({ok:false,error:'TOO_MANY_ATTEMPTS'});};
  await assert.rejects(recoverNodeIdentity(null,'+595000000000','fixture-only','bassi'),/Demasiados intentos/);
  assert.equal(calls.length,1);
  globalThis.fetch=async()=>{throw TypeError('Failed to fetch');};
  globalThis.location={origin:'http://127.0.0.1:5180'};
  await assert.rejects(recoverNodeIdentity(null,'+595000000000','fixture-only','bassi'),error=>error.code==='ONLINE_PANEL_REQUIRED'&&error.message.includes('panel online'));
  globalThis.location={origin:'https://market.utopy.live'};
  await assert.rejects(recoverNodeIdentity(null,'+595000000000','fixture-only','bassi'),error=>error.code==='ACCESS_NETWORK_ERROR');
 }finally{globalThis.fetch=originalFetch;}
 console.log('OK: legacy nodes use shared HTTPS access; explicit hosts and HTTPS validation preserved.');
}finally{globalThis.location=old;await vite.close();}
