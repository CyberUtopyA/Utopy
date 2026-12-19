import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from 'node:http';import {once} from 'node:events';
import {createHostMedia} from '../server/booking/host-media.mjs';
import {nodeMediaProcessor} from '../server/booking/content-processor.mjs';
const directory=await mkdtemp(join(tmpdir(),'utopy-media-'));
let server;
try{
 const host=await createHostMedia({directory,publicOrigin:'https://fixture.invalid'});
 const processor=nodeMediaProcessor({ffmpeg:'utopy-intentionally-unavailable-codec',ffprobe:'utopy-intentionally-unavailable-codec'});
 const image=await readFile('public/assets/node-media/bassi/posters/bassi-cortes.webp');
 const prepared=await processor({bytes:image,mime:'image/webp'});assert.deepEqual(prepared.bytes,image);
 const first=await host.uploadMedia({nodeId:'node:one',bytes:image,mime:'image/webp'});
 assert.equal(first.url,(await host.uploadMedia({nodeId:'node:one',bytes:image,mime:'image/webp'})).url);
 assert.notEqual(first.url,(await host.uploadMedia({nodeId:'node:other',bytes:image,mime:'image/webp'})).url);
 await assert.rejects(host.uploadMedia({nodeId:'node:one',bytes:Buffer.from('<svg onload="x"/>'),mime:'image/svg+xml'}),/INVALID_MEDIA/);
 await assert.rejects(processor({bytes:Buffer.alloc(40),mime:'video/mp4'}),/INVALID_VIDEO/);
 const bytes=await readFile('public/assets/node-media/bassi/videos/bassi-cortes.mp4');
 const video=await processor({bytes,mime:'video/mp4'});assert(video.durationSeconds>0);assert.equal(video.mime,'video/mp4');
 const uploaded=await host.uploadMedia({nodeId:'node:one',...video});
 // Reopen the provider: storage must survive process restarts.
 const reopened=await createHostMedia({directory,publicOrigin:'https://fixture.invalid'});
 server=createServer(async(req,res)=>{if(!await reopened.serveMedia(req,res)){res.statusCode=404;res.end();}});server.listen(0,'127.0.0.1');await once(server,'listening');
 const endpoint='http://127.0.0.1:'+server.address().port;
 const imageResponse=await fetch(endpoint+new URL(first.url).pathname);assert.equal(imageResponse.status,200);assert.equal(imageResponse.headers.get('content-type'),'image/webp');assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),image);
 const path=new URL(uploaded.url).pathname;
 assert.equal((await fetch(endpoint+path.replace('/api/living-booking',''),{method:'HEAD'})).status,200);
 const partial=await fetch(endpoint+path,{headers:{Range:'bytes=10-99'}});assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),`bytes 10-99/${bytes.length}`);assert.deepEqual(Buffer.from(await partial.arrayBuffer()),bytes.subarray(10,100));
 assert.equal((await fetch(endpoint+path,{method:'HEAD'})).headers.get('content-length'),String(bytes.length));
 assert.equal((await fetch(endpoint+path,{headers:{Range:'bytes=999999999-'}})).status,416);
 assert.equal((await fetch(endpoint+'/api/living-booking/media/not-a-file.webp')).status,404);
 console.log('OK: actual image/video persistence, no-codec fallback, node separation, restart, real HTTP image bytes and video Range/HEAD, rejected invalid media and paths. Local fixtures; hosting not claimed updated.');
}finally{if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}await rm(directory,{recursive:true,force:true});}
