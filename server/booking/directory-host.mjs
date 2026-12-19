import {readFile} from 'node:fs/promises';
import {createNodeBookingHost,privatePath} from './node-host.mjs';
const config=JSON.parse(await readFile(await privatePath(process.env.UTOPY_HOST_CONFIG),'utf8'));
if(!Array.isArray(config.nodes)||!config.nodes.length||config.nodes.length>100)throw Error('CONFIGURED_NODES_REQUIRED');
const hosts=new Map();
for(const node of config.nodes){const host=await createNodeBookingHost(node);const id=host.runtime.identity.nodeId;if(hosts.has(id))throw Error('DUPLICATE_NODE');hosts.set(id,host);}
export const nodeIds=[...hosts.keys()];
export const runtime=hosts.values().next().value.runtime;
export const runtimeForNode=async nodeId=>hosts.get(nodeId)?.runtime;
export const getManifest=async nodeId=>{const host=hosts.get(nodeId);if(!host)throw Error('NODE_NOT_CONFIGURED');return host.getManifest(nodeId);};
export const authorizeNode=async input=>{const host=hosts.get(input.nodeId);return !!host&&host.authorizeNode(input);};
