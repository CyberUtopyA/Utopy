import {readFile,mkdir,writeFile,chmod} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {privatePath} from './node-host.mjs';
export async function loadDeployment(){
 const path=process.env.UTOPY_HOST_CONFIG||resolve('.private/host.json');
 let config;
 try{config=JSON.parse(await readFile(await privatePath(path),'utf8'));}catch(error){
  if(error.code!=='ENOENT')throw error;
  const settings=JSON.parse(await readFile(resolve('deployment.json'),'utf8'));
  const origin=new URL(settings.publicOrigin);if(origin.protocol!=='https:'||origin.origin!==settings.publicOrigin)throw Error('HTTPS_PUBLIC_ORIGIN_REQUIRED');
  const directory=resolve(path,'..');await mkdir(directory,{recursive:true,mode:0o700});await privatePath(directory);await chmod(directory,0o700);
  config={publicOrigin:settings.publicOrigin,database:resolve(directory,'utopy.sqlite'),nodes:[],allowNodeEnrollment:settings.allowNodeEnrollment===true,allowLoopbackEnrollment:settings.allowLoopbackEnrollment===true,maxNodes:settings.maxNodes||1000};
  try{await writeFile(path,JSON.stringify(config,null,2),{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;config=JSON.parse(await readFile(await privatePath(path),'utf8'));}
 }
 const origin=new URL(config.publicOrigin);if(origin.protocol!=='https:'||origin.origin!==config.publicOrigin)throw Error('HTTPS_PUBLIC_ORIGIN_REQUIRED');
 process.env.UTOPY_HOST_CONFIG=path;
 process.env.UTOPY_BOOKING_DB=config.database;
 process.env.UTOPY_BOOKING_HOST_MODULE=fileURLToPath(new URL('./managed-host.mjs',import.meta.url));
 process.env.UTOPY_IDENTITY_PUBLIC_ORIGIN=config.publicOrigin;
 return config;
}
export async function start(){
 // Preserve hosts that already use the original explicit runtime configuration.
 if(!process.env.UTOPY_BOOKING_HOST_MODULE||!process.env.UTOPY_BOOKING_DB)await loadDeployment();
 await import('./run.mjs');
}
