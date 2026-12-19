import {fetchRemoteNodeBySlug} from './adminClient';
/** Public source addresses only. Names, services and authority come from verified DVs. */
export function discoverySlugs(config:any){
 if(config?.schema!=='utopy.discovery.sources/1'||!Array.isArray(config.slugs)||config.slugs.length>100)return [];
 return [...new Set<string>(config.slugs.filter((slug:any)=>typeof slug==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)))];
}
export async function refreshDiscoveryNodes(request:typeof fetch=fetch,lookup=fetchRemoteNodeBySlug){
 const response=await request('/assets/node-discovery.json',{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(15000)});
 if(!response.ok)return [];
 return Promise.allSettled(discoverySlugs(await response.json()).map(slug=>lookup(slug)));
}
