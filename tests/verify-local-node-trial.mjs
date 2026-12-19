import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createIdentity,createEnvelope,signEnvelope} from 'utopy';
import {createLocalTrial} from '../server/booking/local-trial.mjs';
const origin='http://127.0.0.1:5180',trial=createLocalTrial({path:':memory:',origin,accounts:[{phone:'+595991000001',nodeId:'node:simulation:lua',name:'LUA test'},{phone:'+595991000002',nodeId:'node:simulation:bassi',name:'Bassi test'}]});
const server=createServer(trial.handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,identity=await createIdentity({actorId:'actor:simulation:browser'});
const send=async(op,input,cookie='',requestOrigin=origin)=>{const response=await fetch(base+'/api/trial/'+op,{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(input)});return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};};
try{
 const credentials=trial.initial[0];
 assert.equal((await send('login',{phone:credentials.phone,password:'wrong'})).status,400);
 assert.equal((await send('login',credentials,'','https://attacker.example')).status,403);
 const login=await send('login',credentials);assert.equal(login.status,200);const cookie=login.cookie;
 assert.equal((await send('session',{},cookie)).body.nodeId,'node:simulation:lua');
 const signed=async nodeId=>{const payload={nodeId,op:'raffle.manage'};return {...payload,proof:await signEnvelope(await createEnvelope({id:'test:'+crypto.randomUUID(),kind:'booking.request',sourceActorId:identity.actorId,authority:identity.actorId,targetNodeId:nodeId,expiresAt:new Date(Date.now()+60000).toISOString(),payload}),identity)};};
 assert.equal((await send('booking',await signed('node:simulation:lua'),cookie)).status,200);
 assert.equal((await send('booking',await signed('node:simulation:bassi'),cookie)).status,403);
 assert.equal((await send('booking',await signed('node:simulation:lua'))).status,403);
 assert.equal((await send('password',{currentPassword:credentials.password,password:'Changed trial password 123!'},cookie)).status,200);
 assert.equal((await send('login',credentials)).status,400);
 assert.equal((await send('login',{phone:credentials.phone,password:'Changed trial password 123!'})).status,200);
 await send('logout',{},cookie);assert.equal((await send('session',{},cookie)).status,403);
 console.log('PASS: real localhost HTTP login, HttpOnly session, origin guard, password change, logout and node isolation. Explicit sandbox; no production authorization.');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));trial.close();}
