import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalTrial} from '../server/booking/local-trial.mjs';
import {createHash} from 'node:crypto';
import {projectPublishedMedia} from '../src/media/publishedMedia.mjs';
const feed=JSON.parse(readFileSync(new URL('../public/assets/node-media/bassi/feed.json',import.meta.url),'utf8'));
const posts=projectPublishedMedia(feed,'node:simulation:media','bassi');
assert.equal(posts.length,5);assert.equal(new Set(posts.map(p=>p.id)).size,5);
for(const post of posts){assert.equal(post.nodeId,'node:simulation:media');assert.equal(post.referenceType,'service');assert.ok(post.referenceId);for(const asset of [...post.assets,post.coverAsset]){const bytes=readFileSync(new URL('../public'+asset.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.checksum);assert.ok(bytes.length<6*1024*1024);if(asset.kind==='video'){assert.equal(bytes.toString('ascii',4,8),'ftyp');assert.ok(bytes.indexOf('moov')<bytes.indexOf('mdat'),'faststart');}else assert.equal(bytes.toString('ascii',8,12),'WEBP');}assert.equal(readFileSync(new URL('../public'+post.assets[0].poster,import.meta.url)).toString('ascii',8,12),'WEBP');}
assert.throws(()=>projectPublishedMedia(feed,'node:simulation:other','other'),/INVALID_PUBLIC_MEDIA/);
assert.throws(()=>projectPublishedMedia({...feed,posts:[{...feed.posts[0],cover:'/assets/node-media/../private'}]},'node:simulation:media','bassi'),/INVALID_PUBLIC_MEDIA/);
console.log('PASS: five original videos, checksums, WebP covers, faststart, size limits, node-scoped projection, no invented service references and unsafe-path rejection.');

const folder=mkdtempSync(join(tmpdir(),'utopy-media-install-')),db=join(folder,'trial.sqlite'),nodeId='node:simulation:media';
const options={path:db,origin:'http://127.0.0.1:5180',accounts:[],publishedMediaSeeds:[{nodeId,slug:'bassi',feed}]};
let trial=createLocalTrial(options);
try{assert.equal(trial.store.db.prepare('SELECT COUNT(*) n FROM node_content_posts WHERE node_id=?').get(nodeId).n,5);assert.equal(trial.store.db.prepare('SELECT COUNT(*) n FROM node_content_posts WHERE node_id=?').get('node:simulation:other').n,0);trial.store.db.prepare('DELETE FROM node_content_posts WHERE node_id=? AND id=?').run(nodeId,posts[0].id);trial.close();trial=createLocalTrial(options);assert.equal(trial.store.db.prepare('SELECT COUNT(*) n FROM node_content_posts WHERE node_id=?').get(nodeId).n,4);console.log('PASS: same durable media library, cross-node separation and deleted content stays deleted after restart. Local simulation only.');}finally{trial.close();for(const suffix of ['', '-wal','-shm']){try{unlinkSync(db+suffix);}catch{}}rmdirSync(folder);}
