import {readFile,mkdir,writeFile,rename,chmod,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {isDeepStrictEqual} from 'node:util';
import {createIdentity,exportIdentity} from 'utopy';
import {verifyWalletEvidence} from './wallet-evidence.mjs';
import {createNodeBookingHost,privatePath} from './node-host.mjs';
import {NodeIdentityAccess,openRecovery} from './identity-access.mjs';
import {LivingBookingStore} from './store.mjs';
const bundlePath=process.argv[2];if(!bundlePath)throw Error('Uso: npm run enroll -- /ruta/privada/acceso-nodo.json');
const bundle=JSON.parse(await readFile(await privatePath(resolve(bundlePath)),'utf8'));
if(bundle.schema!=='utopy.node.access.install/1')throw Error('INVALID_INSTALL_BUNDLE');
const manifest=bundle.manifest,m=manifest?.meta;
await verifyWalletEvidence({id:manifest.id,kind:manifest.kind,authority:m?.ownership?.ownerDid,sourceActorId:m?.ownership?.controllerActorId,createdAt:m?.ts,expiresAt:m?.expiresAt||(m?.ttl_ms?new Date(Date.parse(m.ts)+Number(m.ttl_ms)).toISOString():undefined),payload:{schema:'mo.dv/1',dv:manifest}});
if(manifest.kind!=='utopy.node.manifest'||!bundle.identityBackup||!/^\+[1-9]\d{7,14}$/.test(bundle.phone))throw Error('INVALID_INSTALL_BUNDLE');
const endpoint=new URL(manifest.attrs.endpoints?.livingBooking);if(endpoint.protocol!=='https:'||endpoint.pathname!=='/api/living-booking'||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)throw Error('INVALID_PUBLIC_ENDPOINT');
let pass=process.env.UTOPY_ENROLL_PASSWORD;
if(!pass){process.stderr.write('Contraseña elegida al preparar el acceso (no se muestra): ');const silent=new Writable({write(_chunk,_encoding,done){done();}});const prompt=createInterface({input:process.stdin,output:silent,terminal:true});try{pass=await prompt.question('');}finally{prompt.close();process.stderr.write('\n');}}
// Check the encrypted root before writing any runtime or configuration.
const clear=await openRecovery(bundle.identityBackup,pass);if(clear.ownerDid!==m.ownership.ownerDid||!isDeepStrictEqual(clear.manifest.rootHistory,m.ownership.rootHistory))throw Error('RECOVERY_OWNER_MISMATCH');
const configPath=resolve(process.env.UTOPY_HOST_CONFIG||'.private/host.json'),directory=resolve(configPath,'..');await mkdir(directory,{recursive:true,mode:0o700});await privatePath(directory);
let config;try{config=JSON.parse(await readFile(configPath,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;config={publicOrigin:endpoint.origin,database:join(directory,'utopy.sqlite'),nodes:[]};}
if(config.publicOrigin!==endpoint.origin||!Array.isArray(config.nodes))throw Error('CONFIG_ORIGIN_MISMATCH');
const slug=manifest.attrs.slug;if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug||''))throw Error('PUBLIC_SLUG_REQUIRED');
const nodeId=manifest.attrs.nodeId;
if(config.nodes.some(node=>node.nodeId===nodeId||node.slug===slug))throw Error('NODE_ALREADY_INSTALLED_USE_EXISTING_IDENTITY');
const identityFile=join(directory,slug+'-runtime.json'),manifestFile=join(directory,slug+'-manifest.json');
const identity=await createIdentity({nodeId,actorId:nodeId+':runtime'});
await writeFile(identityFile,JSON.stringify(await exportIdentity(identity)),{flag:'wx',mode:0o600});await writeFile(manifestFile,JSON.stringify(manifest),{flag:'wx',mode:0o600});
const host=await createNodeBookingHost({identityFile,manifestFile}),store=new LivingBookingStore(await (async()=>{await privatePath(resolve(config.database,'..'));return config.database;})());
try{
 const access=new NodeIdentityAccess(store,host);await access.enroll({nodeId,phone:bundle.phone,password:pass,identityBackup:bundle.identityBackup});
 // Reuse only an explicitly signed configuration; no staff, services or availability are invented.
 if(manifest.attrs.booking&&!store.db.prepare('SELECT node_id FROM living_booking_configs WHERE node_id=?').get(nodeId)){
  const {validateBookingConfig}=await import('../../src/booking/contracts.mjs');const booking=validateBookingConfig(manifest.attrs.booking);if(booking.nodeId!==nodeId)throw Error('INVALID_NODE');store.db.prepare('INSERT INTO living_booking_configs VALUES(?,?,?)').run(nodeId,1,JSON.stringify(booking));
 }
 config.nodes.push({nodeId,slug,identityFile,manifestFile});await writeFile(configPath+'.next',JSON.stringify(config,null,2),{mode:0o600});await rename(configPath+'.next',configPath);await chmod(configPath,0o600);
 const publicBinding=join(directory,slug+'-node.json');await writeFile(publicBinding,JSON.stringify({nodeId}),{mode:0o600});
 console.log('Acceso instalado para '+slug+'. Copiar solamente '+publicBinding+' a la raíz pública y reiniciar Node. No se imprimieron contraseñas ni claves.');
}finally{pass='';store.close();await host.runtime.stop();}
