import {legal} from './legal.mjs';
import {workshop} from './workshop.mjs';
import {placeSearchHandler} from './place-search.mjs';
import {check,identifier,publicBookingConfig} from '../../src/booking/contracts.mjs';
import {isDeepStrictEqual} from 'node:util';
import {uploadBookingPhoto} from './media.mjs';
/** Mount inside an existing node server. No insecure default identity or CORS wildcard. */
export function livingBookingHandler(store,{uploadMedia,adminInvitations,communication,content,mobility,raffles,identityAccess,publicOrigin}={}){return async(request,response)=>{
 response.setHeader('Content-Type','application/json; charset=utf-8');response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');
 try{
  if(new URL(request.url,'http://localhost').pathname==='/api/places/v1')return placeSearchHandler(request,response);
  const origin=String(request.headers.origin||'');let loopbackEnrollment=false;
  try{const url=new URL(origin);loopbackEnrollment=identityAccess?.host.allowLoopbackEnrollment===true&&['http:','https:'].includes(url.protocol)&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&url.origin===origin;}catch{}
  if(request.method==='OPTIONS'&&loopbackEnrollment){response.setHeader('Access-Control-Allow-Origin',origin);response.setHeader('Vary','Origin');response.setHeader('Access-Control-Allow-Methods','POST');response.setHeader('Access-Control-Allow-Headers','Content-Type');response.statusCode=204;response.end();return;}
  if(request.method==='GET'&&identityAccess&&['/','/api/living-booking','/api/living-booking/'].includes(new URL(request.url,'http://localhost').pathname)){
   response.statusCode=200;response.end(JSON.stringify({schema:'utopy.node.host/1',status:'ready',release:'20261203-personal-identity',accessRevision:4,automaticEnrollment:identityAccess.host.enrollmentEnabled===true,capabilities:{personalIdentityAccess:true,booking:true,delegateIdentityAccess:true,mediaStorage:typeof uploadMedia==='function',mediaProcessing:typeof content?.prepareMedia==='function',raffles:!!raffles,communication:!!communication,location:true}}));return;
  }
  check(request.method==='POST','METHOD_NOT_ALLOWED');check(String(request.headers['content-type']||'').startsWith('application/json'),'JSON_REQUIRED');
  const chunks=[];let size=0;for await(const chunk of request){const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=bytes.length;check(size<=3*1024*1024,'REQUEST_TOO_LARGE');chunks.push(bytes);}const body=Buffer.concat(chunks).toString('utf8');
  const {op,nodeId,proof,...input}=JSON.parse(body);check(identifier(nodeId),'INVALID_NODE');check(typeof op==='string'&&op.length<50,'INVALID_ACTION');let result;
  if(op.startsWith('legal.')){
   check(publicOrigin && origin===publicOrigin && new URL(request.url,'http://localhost').pathname==='/api/living-booking','FORBIDDEN');
   response.setHeader('Cache-Control','no-store');
   result=await legal(store,proof,nodeId,op,input,request.socket?.remoteAddress);
   response.statusCode=200;response.end(JSON.stringify({ok:true,result}));return;
  }
  if(op.startsWith('identity.')){
   check(identityAccess&&publicOrigin,'IDENTITY_ACCESS_NOT_CONFIGURED');
   const localActivation=loopbackEnrollment&&op==='identity.enroll';
   check(localActivation||request.headers.origin===publicOrigin&&!['cross-site','same-site'].includes(request.headers['sec-fetch-site']),'FORBIDDEN');
   if(localActivation){response.setHeader('Access-Control-Allow-Origin',origin);response.setHeader('Vary','Origin');}
   if(op==='identity.lookup'){
    check(typeof identityAccess.host.findNodeBySlug==='function','NODE_NOT_CONFIGURED');
    result={manifest:await identityAccess.host.findNodeBySlug(input.slug)};response.statusCode=200;response.end(JSON.stringify({ok:true,result}));return;
   }
   // The peer IP is used as received from the private listener; forwarded IP headers are not trusted.
   result=await identityAccess.handle(nodeId,op,{...input,proof},request.socket.remoteAddress||'unknown');
   response.statusCode=200;response.end(JSON.stringify({ok:true,result}));return;
  }
  if(op==='admin.manifest'&&identityAccess){result={manifest:await identityAccess.manifest(nodeId)};response.statusCode=200;response.end(JSON.stringify({ok:true,result}));return;}
  if(!['location.get','raffle.public','content.feed','catalog','slots','admin.info','admin.manifest','admin.preview','admin.accept'].includes(op))check(isDeepStrictEqual(proof?.payload,{nodeId,op,...input}),'PROOF_REQUEST_MISMATCH');
  if(new URL(request.url,'http://localhost').pathname==='/api/mobility/v1')check(op.startsWith('mobility.'),'INVALID_ACTION');
  if(new URL(request.url,'http://localhost').pathname==='/api/communication/v1')check(op.startsWith('communication.'),'INVALID_ACTION');
  if(op==='workshop')result=await workshop(store,proof,nodeId,input);
  else if(op==='location.get'||op==='location.save'){
   store.db.exec('CREATE TABLE IF NOT EXISTS node_public_locations(node_id TEXT PRIMARY KEY,version INTEGER,body TEXT)');
   const prior=store.db.prepare('SELECT * FROM node_public_locations WHERE node_id=?').get(nodeId);
   if(op==='location.get')result=prior?{...JSON.parse(prior.body),version:prior.version}:null;
   else{
    const actor=await store.access(proof,nodeId,'node.location.publish',{nodeId,op,...input});
    check(input.consent===true,'LOCATION_CONSENT_REQUIRED');check(input.version===(prior?.version||0),'VERSION_CONFLICT');
    const {lat,lng}=input;check(typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&typeof input.label==='string'&&input.label.length<=200,'INVALID_LOCATION');
    result=store.transaction(()=>{check((store.db.prepare('SELECT version FROM node_public_locations WHERE node_id=?').get(nodeId)?.version||0)===input.version,'VERSION_CONFLICT');const location={nodeId,label:input.label.trim(),geo:{lat,lng},publicLocation:true,locationVisibility:'public'},version=(prior?.version||0)+1;store.db.prepare('INSERT INTO node_public_locations VALUES(?,?,?) ON CONFLICT(node_id) DO UPDATE SET version=excluded.version,body=excluded.body').run(nodeId,version,JSON.stringify(location));store.event(nodeId,'node.location',actor.actorId,location,{public:true,stateId:`node.location:${nodeId}`,version,ns:'utopy:identity'});return {...location,version};});
   }
  }
  else if(op.startsWith('raffle.')){check(raffles,'RAFFLE_NOT_CONFIGURED');result=await raffles.handle(proof,nodeId,op,input);}
  else if(op.startsWith('mobility.')){check(mobility,'MOBILITY_NOT_CONFIGURED');result=await mobility.handle(proof,nodeId,op,input);}
  else if(op.startsWith('content.')){check(content,'CONTENT_NOT_CONFIGURED');result=await content.handle(proof,nodeId,op,input);}
  else if(op.startsWith('communication.')){check(communication,'COMMUNICATION_NOT_CONFIGURED');result=await communication.handle(proof,nodeId,op,input);}
  else if(op.startsWith('admin.')){
   check(adminInvitations,'ADMIN_HOST_NOT_CONFIGURED');
   if(op==='admin.info')result=await adminInvitations.info(nodeId);
   else if(op==='admin.connect')result=await adminInvitations.connect(proof,nodeId,input);
   else if(op==='admin.manifest')result={manifest:(await adminInvitations.manifest(nodeId)).manifest};
   else if(op==='admin.invite')result=await adminInvitations.issue(proof,nodeId,input);
   else if(op==='admin.preview')result=await adminInvitations.preview(nodeId,input);
   else if(op==='admin.accept')result=await adminInvitations.accept(nodeId,input,proof);
   else if(op==='admin.cancel')result=await adminInvitations.cancel(proof,nodeId,input);
   else if(op==='admin.list')result=await adminInvitations.list(proof,nodeId);
   else if(op==='admin.session')result=await adminInvitations.session(proof,nodeId);
   else throw Error('INVALID_ACTION');
  }
  else if(op==='catalog')result=publicBookingConfig(store.config(nodeId));
  else if(op==='configuration'){await store.access(proof,nodeId,'booking.configure',{nodeId,op});result=store.config(nodeId);}
  else if(op==='slots')result=store.slots(nodeId,input.date,input.serviceId,input.professionalId);
  else if(op==='list')result=await store.list(proof,nodeId,input.admin===true);
  else if(op==='configure')result=await store.configure(proof,nodeId,input.config,input.version);
  else if(op==='history')result=await store.history(proof,nodeId);
  else if(op==='export')result=await store.exportData(proof,nodeId);
  else if(op==='command')result=await store.command(proof,nodeId,input.requestKey,input.command);
  else if(op==='media.upload')result=await uploadBookingPhoto(store,uploadMedia,proof,nodeId,input);
  else throw Error('INVALID_ACTION');
  response.statusCode=200;response.end(JSON.stringify({ok:true,result}));
 }catch(error){const code=/^[A-Z_]{1,80}$/.test(String(error.message))?String(error.message):'INTERNAL_ERROR';response.statusCode=code==='INTERNAL_ERROR'||code.startsWith('ADMIN_SYNC_INTERNAL_')?500:code==='FORBIDDEN'?403:/CONFLICT|OCCUPIED/.test(code)?409:/NOT_CONFIGURED/.test(code)?503:400;response.end(JSON.stringify({ok:false,error:code}));}
};}
