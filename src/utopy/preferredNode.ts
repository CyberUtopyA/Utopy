import {resolveCurrentIdentityContext} from './identityContext';
import {mtLiveSnapshot} from '../mt/mt.liveStore';
import {nodePanelPath} from './nodePanelRoute.mjs';
export function lastManagedNode(){try{return localStorage.getItem('utopy:last-managed-node')||'';}catch{return '';}}
export function rememberManagedNode(nodeId:string){try{localStorage.setItem('utopy:last-managed-node',nodeId);}catch{}}
// Navigation preference only. Every panel independently verifies server authority.
export async function rememberNodeHome(manifest:any){
 const context=await resolveCurrentIdentityContext({allLive:mtLiveSnapshot()});
 try{localStorage.setItem(`utopy.home.${context.actorId}`,JSON.stringify({nodeId:manifest.attrs.nodeId,slug:manifest.attrs.slug||manifest.attrs.nodeId}));}catch{}
}
export async function preferredNodeHome(){
 const context=await resolveCurrentIdentityContext({allLive:mtLiveSnapshot()});
 try{const value=JSON.parse(localStorage.getItem(`utopy.home.${context.actorId}`)||'null');if(typeof value?.nodeId==='string'&&typeof value.slug==='string')return nodePanelPath(value.slug);}catch{}
 return '/market';
}
