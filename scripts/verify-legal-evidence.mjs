// Receipts only. The release, customer information and receiver credentials stay off GitHub.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const env = process.env, phase = process.argv[2];
const key = createPublicKey({type:'spki',format:'der',key:Buffer.from('MCowBQYDK2VwAyEARERbAs1z3m8DkoNYNSJ0PpvdkY1URV/Oq1lWMoj1ED8=','base64')});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function decode(token, expected) {
  const parts = token.split('.');
  assert.equal(parts.length,2);
  const bytes = Buffer.from(parts[0],'base64url');
  assert(verify(null,bytes,key,Buffer.from(parts[1],'base64url')));
  const data = JSON.parse(bytes);
  assert.equal(data.phase,expected);
  assert.equal(data.commit,env.GITHUB_SHA);
  assert.match(data.commit,/^[0-9a-f]{40}$/);
  for (const name of ['digest','backend','legal','previousIndex','backup']) assert.match(data[name],/^[0-9a-f]{64}$/);
  const left = Date.parse(data.expiresAt)-Date.now();
  assert(left>0 && left<=86400000);
  return data;
}
const data=decode(env.EVIDENCE,phase);
const repo='CyberUtopyA/Utopy';
assert.equal(env.GITHUB_REPOSITORY,repo);
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8'});
const api=path=>JSON.parse(gh('api','repos/'+repo+'/actions/runs/'+path));
function prior(id,name) {
  assert.match(id,/^[1-9][0-9]{0,19}$/);
  const run=api(id);
  assert.equal(run.path,'.github/workflows/market-'+name+'.yml');
  assert.equal(run.head_sha,data.commit);
  assert.equal(run.head_branch,'main');
  assert.equal(run.event,'workflow_dispatch');
  assert.equal(run.actor.login,'CyberUtopyA');
  assert.equal(run.run_attempt,1);
  assert.equal(run.conclusion,'success');
  const dir=mkdtempSync(join(tmpdir(),'market-'));
  gh('run','download',id,'-R',repo,'-n',name+'-receipt','-D',dir);
  const record=JSON.parse(readFileSync(join(dir,'receipt.json'),'utf8'));
  assert.equal(record.id,id);
  const other=decode(record.token,name);
  for (const k of ['commit','digest','backend','legal','previousIndex','backup','expiresAt']) assert.equal(data[k],other[k]);
  return other;
}
const receipt={id:env.GITHUB_RUN_ID,token:env.EVIDENCE};
if (phase==='stage'||phase==='production') {
  assert.equal(data.candidateRun,env.RUN);
  prior(env.RUN,'candidate');
  assert.equal(data.status,'healthy');
  assert.equal(data.active,data.digest);
}
if (phase==='production') {
  assert.equal(data.stageRun,env.STAGE);
  const stage=prior(env.STAGE,'stage');
  assert.equal(stage.candidateRun,env.RUN);
  assert.equal(stage.active,data.digest);
  assert.equal(stage.status,'healthy');
  assert.equal(data.commit,env.SHA);
  assert.equal(data.digest,env.DIGEST);
  const ticket=hash([data.commit,data.digest,env.RUN,env.STAGE,data.backup,data.backend,data.legal,data.previousIndex,data.expiresAt,receipt.id].join(':'));
  assert(api(receipt.id+'/approvals').some(a=>a.state==='approved' && a.user.login==='CyberUtopyA' &&
    a.comment==='AUTORIZO '+ticket+' '+receipt.id && a.environments.some(e=>e.name==='utopy-market-production')));
  receipt.ticket=ticket;
}
writeFileSync('receipt.json',JSON.stringify(receipt),{flag:'wx'});
