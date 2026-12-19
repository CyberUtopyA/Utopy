import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {validateMedia} from './host-media.mjs';
const exec=promisify(execFile);
/** Use the node host's codec tools, without a browser encoder or AI dependency. */
export function nodeMediaProcessor({ffmpeg=process.env.UTOPY_FFMPEG||'ffmpeg',ffprobe=process.env.UTOPY_FFPROBE||'ffprobe'}={}){return async({bytes,mime})=>{
 const dir=await mkdtemp(join(tmpdir(),'utopy-content-'));try{const input=join(dir,'input'),output=join(dir,mime.startsWith('video/')?'output.mp4':'output.webp');await writeFile(input,bytes);
  const run=(args)=>exec(ffmpeg,['-nostdin','-v','error',...args],{timeout:120000,maxBuffer:1024*1024,windowsHide:true});
  if(!mime.startsWith('video/')){await run(['-i',input,'-frames:v','1','-vf',"scale='min(1600,iw)':-2",'-map_metadata','-1','-quality','82','-y',output]);return {bytes:await readFile(output),mime:'image/webp'};}
  const {stdout}=await exec(ffprobe,['-v','quiet','-show_streams','-show_format','-of','json',input],{timeout:15000,maxBuffer:1024*1024,windowsHide:true});const info=JSON.parse(stdout),video=info.streams.find(s=>s.codec_type==='video');if(!video||Number(info.format.duration)>300)throw Error('INVALID_VIDEO');
  const compatible=mime==='video/mp4'&&video.codec_name==='h264'&&['yuv420p','yuvj420p'].includes(video.pix_fmt)&&Math.max(video.width,video.height)<=1920&&info.streams.filter(s=>s.codec_type==='audio').every(s=>s.codec_name==='aac');
  await run(['-i',input,...(compatible?['-map','0:v:0','-map','0:a?','-c','copy']:['-vf',"scale='min(1080,iw)':-2",'-c:v','libx264','-preset','fast','-crf','24','-pix_fmt','yuv420p','-c:a','aac']),'-map_metadata','-1','-movflags','+faststart','-y',output]);const poster=join(dir,'poster.webp');await run(['-i',output,'-frames:v','1','-vf',"scale='min(720,iw)':-2",'-quality','80','-y',poster]);return {bytes:await readFile(output),mime:'video/mp4',poster:await readFile(poster),durationSeconds:Number(info.format.duration)};
 }catch(e){if(e.code==='ENOENT'){if(!['image/webp','image/jpeg','image/png','video/mp4'].includes(mime))throw Error('MEDIA_CODEC_UNSUPPORTED');validateMedia(bytes,mime);const details=mime==='video/mp4'?validateCompatibleMp4(bytes):{};return {bytes,mime,...details};}throw e;}finally{await rm(dir,{recursive:true,force:true});}
};}
function validateCompatibleMp4(bytes){
 let video=false,durationSeconds;
 function walk(start,end,depth=0){if(depth>8)throw Error('INVALID_VIDEO');for(let p=start;p<end;){if(p+8>end)throw Error('INVALID_VIDEO');let size=bytes.readUInt32BE(p),header=8;const type=bytes.toString('ascii',p+4,p+8);if(size===1){if(p+16>end)throw Error('INVALID_VIDEO');const wide=bytes.readBigUInt64BE(p+8);if(wide>BigInt(end-p))throw Error('INVALID_VIDEO');size=Number(wide);header=16;}else if(!size)size=end-p;if(size<header||p+size>end)throw Error('INVALID_VIDEO');const data=p+header;
  if(['moov','trak','mdia','minf','stbl'].includes(type))walk(data,p+size,depth+1);
  if(type==='mvhd'){const version=bytes[data],offset=version===1?20:12;if(![0,1].includes(version)||data+offset+(version===1?12:8)>p+size)throw Error('INVALID_VIDEO');const scale=bytes.readUInt32BE(data+offset),duration=version===1?Number(bytes.readBigUInt64BE(data+offset+4)):bytes.readUInt32BE(data+offset+4);durationSeconds=duration/scale;if(!Number.isFinite(durationSeconds)||durationSeconds<=0||durationSeconds>300)throw Error('INVALID_VIDEO');}
  if(type==='stsd'){if(data+8>p+size)throw Error('INVALID_VIDEO');let pos=data+8;const count=bytes.readUInt32BE(data+4);if(count<1||count>16)throw Error('INVALID_VIDEO');for(let i=0;i<count;i++){if(pos+8>p+size)throw Error('INVALID_VIDEO');const length=bytes.readUInt32BE(pos),codec=bytes.toString('ascii',pos+4,pos+8);if(length<8||pos+length>p+size)throw Error('INVALID_VIDEO');if(!['avc1','avc3','mp4a'].includes(codec))throw Error('MEDIA_CODEC_UNSUPPORTED');if(codec.startsWith('avc'))video=true;pos+=length;}}
  p+=size;
 }}walk(0,bytes.length);if(!video||!durationSeconds)throw Error('MEDIA_CODEC_UNSUPPORTED');return {durationSeconds};
}
