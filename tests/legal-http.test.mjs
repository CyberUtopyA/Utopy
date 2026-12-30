import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {livingBookingHandler} from '../server/booking/http.mjs';
test('HTTP: origen, sesión ausente y seguimiento tras reapertura de SQLite',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'legal-http-')),file=join(dir,'db');
 const store={db:new DatabaseSync(file),now:Date.now,access(){throw Error('FORBIDDEN')},transaction(fn){this.db.exec('BEGIN');try{const r=fn();this.db.exec('COMMIT');return r}catch(e){this.db.exec('ROLLBACK');throw e}}};
 const publicOrigin='https://market.utopy.live';
 const server=createServer(livingBookingHandler(store,{publicOrigin}));
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const post=(op,input={},origin=publicOrigin)=>fetch('http://127.0.0.1:'+server.address().port+'/api/living-booking',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({nodeId:'utopy.market',op:'legal.'+op,...input})});
  assert.equal((await post('open',{},'https://invalid.example')).status,403);
  assert.equal((await post('admin.list')).status,403);
  assert.equal((await post('self')).status,403);
  const response=await post('open',{contact:'test@example.invalid',kind:'Meta'});
  assert.equal(response.status,200);
  const {result:{code}}=await response.json();
  store.db.close();store.db=new DatabaseSync(file);
  const status=await (await post('status',{code})).json();
  assert.equal(status.result.state,'Pendiente de verificación');
  assert.match(status.result.events[0].event,/v1\.2 \(2026-12-30\)/);
  assert.ok(!JSON.stringify(status).includes('test@example.invalid'));
 }finally{server.close();store.db.close();rmSync(dir,{recursive:true,force:true})}
});
