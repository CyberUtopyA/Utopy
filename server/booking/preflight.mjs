import {NodeAdminInvitations} from './admin-invitations.mjs';
import {LivingBookingStore} from './store.mjs';
import {createNodeBookingHost} from './node-host.mjs';
import {loadDeployment} from './deployment.mjs';
let host;
if(process.env.UTOPY_BOOKING_IDENTITY_FILE&&process.env.UTOPY_BOOKING_MANIFEST_FILE)host=await createNodeBookingHost({identityFile:process.env.UTOPY_BOOKING_IDENTITY_FILE,manifestFile:process.env.UTOPY_BOOKING_MANIFEST_FILE});
else{await loadDeployment();host=await import('./managed-host.mjs');}
const store=new LivingBookingStore(host.attachStore?process.env.UTOPY_BOOKING_DB:':memory:');
if(host.attachStore)await host.attachStore(store);
try{
 for(const nodeId of host.nodeIds||[host.runtime.identity.nodeId]){
  const manifest=await host.getManifest(nodeId),runtime=host.runtimeForNode?await host.runtimeForNode(nodeId):host.runtime;
  if(manifest.attrs.administration)await new NodeAdminInvitations(store,{...host,runtime}).manifest(nodeId);
 }
 console.log('OK: runtimes y manifiestos firmados verificados. Falta comprobar proxy HTTPS, ingreso y permisos desde el navegador publico.');
}finally{if(host.stopHost)await host.stopHost();else for(const nodeId of host.nodeIds||[host.runtime.identity.nodeId])await (host.runtimeForNode?await host.runtimeForNode(nodeId):host.runtime).stop();store.close();}
