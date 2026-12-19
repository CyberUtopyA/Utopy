import {bookingEndpoint,bookingRequest} from '../booking/client';
import {compressImageFile} from './imageCompression';
export type MediaAsset={id:string;nodeId:string;kind:'image'|'video';url:string;poster:string;checksum:string;mime:string};
export type MediaPost={id:string;nodeId:string;title:string;description:string;layout:'post'|'carousel'|'story';status:'draft'|'published'|'scheduled'|'archived';order:number;assets:MediaAsset[];assetIds:string[];cover:string;coverId:string;referenceId:string;referenceType:string;serviceId?:string|null;publishAt?:string|null;version:number;searchHints?:string[]};
export type MediaReference={id:string;type:string;name:string;description?:string;durationMinutes?:number;price?:number|null;currency?:string;bookable?:boolean;url?:string};
export const contentEndpoint=(entry:any)=>{const value=entry.manifest?.attrs?.endpoints?.nodeContent;if(!value)return bookingEndpoint(entry);try{const u=new URL(value,location.origin);return !u.username&&!u.password&&(u.origin===location.origin||u.protocol==='https:')?u.href:'';}catch{return '';}};
export const contentRequest=(entry:any,op:string,input:any={})=>{const endpoint=contentEndpoint(entry);if(!endpoint)return Promise.reject(Error('Este nodo todavía no conectó su servidor de contenido.'));return bookingRequest(endpoint,entry.nodeId,`content.${op}`,input,op!=='feed');};
const readData=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('No se pudo leer el archivo.'));r.readAsDataURL(blob);});
export async function uploadNodeAsset(entry:any,file:File,onProgress:(value:number)=>void=()=>{}){
 if(file.size>48*1024*1024)throw Error('Elegí un archivo de hasta 48 MB.');
 if(file.type.startsWith('image/'))file=(await compressImageFile(file,{mimeType:'image/webp'})).file;
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());const checksum=Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('');
 const started=await contentRequest(entry,'begin',{mime:file.type,size:file.size,checksum});if(started.asset){onProgress(100);return started.asset as MediaAsset;}
 for(let offset=0,position=0;offset<file.size;offset+=started.chunkSize,position++){await contentRequest(entry,'chunk',{uploadId:started.uploadId,position,base64:await readData(file.slice(offset,offset+started.chunkSize))});onProgress(Math.round(Math.min(90,(offset+started.chunkSize)/file.size*90)));}
 const result=await contentRequest(entry,'finish',{uploadId:started.uploadId});onProgress(100);return result.asset as MediaAsset;
}
