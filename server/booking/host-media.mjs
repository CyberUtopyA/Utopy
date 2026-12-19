import {mkdir,writeFile,stat,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {privatePath} from './node-host.mjs';
import {check} from '../../src/booking/contracts.mjs';
const types={webp:'image/webp',jpg:'image/jpeg',png:'image/png',mp4:'video/mp4'};
/** Files stay outside the document root. Only validated media can be written,
 * through the existing authorized content/photo upload operations. */
export async function createHostMedia({directory,publicOrigin}){
 const base=resolve(directory);await mkdir(base,{recursive:true,mode:0o700});await privatePath(base);
 const origin=new URL(publicOrigin);check(origin.protocol==='https:'&&origin.origin===publicOrigin,'HTTPS_PUBLIC_ORIGIN_REQUIRED');
 const uploadMedia=async({nodeId,bytes,dataUrl,mime})=>{
  const ext=Object.keys(types).find(key=>types[key]===mime);check(ext&&typeof nodeId==='string','INVALID_MEDIA');
  const body=bytes?Buffer.from(bytes):Buffer.from(String(dataUrl).split(',')[1]||'','base64');check(body.length>12&&body.length<=48*1024*1024,'MEDIA_TOO_LARGE');
  validateMedia(body,mime);
  const key=createHash('sha256').update(nodeId).update('\0').update(body).digest('hex')+'.'+ext;
  try{await writeFile(join(base,key),body,{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
  return {confirmed:true,url:origin.origin+'/api/living-booking/media/'+key};
 };
 const serveMedia=async(request,response)=>{
  const path=new URL(request.url,'http://localhost').pathname;
  if(!path.startsWith('/api/living-booking/media/')&&!path.startsWith('/media/'))return false;
  // Passenger may pass either the full URL or strip the application's mount.
  const match=/^(?:\/api\/living-booking)?\/media\/([a-f0-9]{64})\.(webp|jpg|png|mp4)$/.exec(path);
  if(!match||!['GET','HEAD'].includes(request.method)){response.statusCode=404;response.end();return true;}
  let file,info;try{file=await realpath(join(base,match[1]+'.'+match[2]));check(file===join(base,match[1]+'.'+match[2]),'INVALID_MEDIA_PATH');info=await stat(file);check(info.isFile(),'INVALID_MEDIA_PATH');}catch{response.statusCode=404;response.end();return true;}
  response.setHeader('Content-Type',types[match[2]]);response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");response.setHeader('Accept-Ranges','bytes');response.setHeader('Cache-Control','public, max-age=31536000, immutable');
  let start=0,end=info.size-1;const range=request.headers.range;
  if(range){const parts=/^bytes=(\d*)-(\d*)$/.exec(range);if(parts&&(parts[1]||parts[2])){if(parts[1]){start=Number(parts[1]);if(parts[2])end=Number(parts[2]);}else start=Math.max(0,info.size-Number(parts[2]));end=Math.min(end,info.size-1);}else start=info.size;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=info.size){response.statusCode=416;response.setHeader('Content-Range',`bytes */${info.size}`);response.end();return true;}response.statusCode=206;response.setHeader('Content-Range',`bytes ${start}-${end}/${info.size}`);
  }else response.statusCode=200;
  response.setHeader('Content-Length',end-start+1);if(request.method==='HEAD'){response.end();return true;}
  const stream=createReadStream(file,{start,end});stream.on('error',()=>response.destroy());response.on('close',()=>stream.destroy());stream.pipe(response);return true;
 };
 return {uploadMedia,serveMedia};
}
export function validateMedia(bytes,mime){
 check(Buffer.isBuffer(bytes)&&bytes.length>=24,'INVALID_MEDIA');
 if(mime==='image/webp'){check(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length,'INVALID_IMAGE');return;}
 if(mime==='image/jpeg'){check(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217,'INVALID_IMAGE');return;}
 if(mime==='image/png'){check(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0&&bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=40000000,'INVALID_IMAGE');return;}
 check(mime==='video/mp4','INVALID_MEDIA');
 let position=0;const boxes=new Set();while(position<bytes.length){check(position+8<=bytes.length,'INVALID_VIDEO');let size=bytes.readUInt32BE(position),header=8;const kind=bytes.toString('ascii',position+4,position+8);if(size===1){check(position+16<=bytes.length,'INVALID_VIDEO');const wide=bytes.readBigUInt64BE(position+8);check(wide<=BigInt(bytes.length),'INVALID_VIDEO');size=Number(wide);header=16;}else if(size===0)size=bytes.length-position;check(size>=header&&position+size<=bytes.length,'INVALID_VIDEO');boxes.add(kind);position+=size;}
 check(boxes.has('ftyp')&&boxes.has('moov')&&boxes.has('mdat'),'INVALID_VIDEO');
}
