import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=await mkdtemp(join(tmpdir(),'utopy-startup-'));
try{
 const app=join(root,'app'),outside=join(root,'outside');await mkdir(join(app,'server','booking'),{recursive:true});await mkdir(outside);
 await copyFile(resolve('deploy/lua-node/app.cjs'),join(app,'app.cjs'));
 await writeFile(join(app,'server','booking','deployment.mjs'),`import {writeFile} from 'node:fs/promises';export async function start(){await writeFile('cwd.txt',process.cwd());throw Object.assign(new Error('password=must-not-appear'),{code:'ENOENT'});}`);
 const result=spawnSync(process.execPath,[join(app,'app.cjs')],{cwd:outside,encoding:'utf8'});
 assert.equal(result.status,1);assert.equal(await readFile(join(app,'cwd.txt'),'utf8'),app);
 assert.match(result.stderr,/UTOPY startup.*ENOENT/);assert(!result.stderr.includes('must-not-appear'));
 console.log('OK: cPanel startup uses application root from foreign cwd and logs a safe error code without secret error messages.');
}finally{await rm(root,{recursive:true,force:true});}
