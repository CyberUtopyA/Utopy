import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {verifyRuntimeWalletEvidence} from 'utopy/identity/server';
import {verifyWalletEvidence} from '../server/booking/wallet-evidence.mjs';

const canonical=v=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
const pair=()=>{const p=generateKeyPairSync('ec',{namedCurve:'prime256v1'});return {...p,jwk:{...p.publicKey.export({format:'jwk'}),key_ops:['verify'],ext:true}};};
const signature=(key,value)=>sign('sha256',Buffer.from(canonical(value)),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
const now=Date.now(),iso=value=>new Date(value).toISOString(),first=pair(),root=pair(),device=pair();
const did='did:utopy:'+createHash('sha256').update(canonical(first.jwk)).digest('base64url').slice(0,40),actorId='actor:fixture:clock';
const firstRecord={sequence:1,keyId:did+'#root-1',publicKeyJwk:first.jwk,activeFrom:iso(now-60000)};
const transition={protocol:'utopy.root.rotation/1',sequence:2,keyId:did+'#root-2',publicKeyJwk:root.jwk,activeFrom:iso(now-30000),previousKeyId:firstRecord.keyId};
const {protocol:_,...record}=transition;
const rootRecord={...record,transition:{previousSignature:signature(first.privateKey,transition),nextSignature:signature(root.privateKey,transition)}};
const certificate={protocol:'utopy.device.certificate/1',ownerDid:did,deviceId:'device:fixture',keyId:did+'#device:fixture',rootKeyId:rootRecord.keyId,publicKeyJwk:device.jwk,permissions:['sign'],issuedAt:iso(now-10000)};
certificate.signature=signature(root.privateKey,certificate);
function evidence(ahead=0,revocations=[],cert=certificate){
 const ownership={protocol:'utopy.owner/2',ownerDid:did,controllerActorId:actorId,deviceId:cert.deviceId,keyId:cert.keyId,publicKeyJwk:device.jwk,deviceCertificate:cert,rootHistory:[firstRecord,rootRecord],revocations,custody:'device',recovery:'encrypted',signedAt:iso(now+ahead)};
 const dv={id:'fixture:clock',kind:'utopy.node.manifest',attrs:{actorId},meta:{ts:iso(now),ownership}};
 ownership.signature={alg:'ES256',value:signature(device.privateKey,dv)};
 return {id:dv.id,kind:dv.kind,authority:did,sourceActorId:actorId,createdAt:dv.meta.ts,payload:{schema:'mo.dv/1',dv}};
}
// Exact production error reproduced with valid signatures and two root keys.
const future=evidence(1500);
assert.throws(()=>verifyRuntimeWalletEvidence(future,now),/runtime-device-certificate/);
let clock=now,waits=0;
const options={now:()=>clock,sleep:async ms=>{waits++;clock+=ms;}};
assert.equal((await verifyWalletEvidence(future,options)).did,did);
assert.equal(waits,1);assert(clock>=now+1500,'Never accept before server time reaches signedAt');
// The unchanged SDK verifier must also pass at the actual post-wait clock.
assert.equal(verifyRuntimeWalletEvidence(future,clock).did,did);
// Recovery on a new phone also creates a freshly issued device certificate.
const recoveredCertificate={...certificate,issuedAt:iso(now+1000)};delete recoveredCertificate.signature;
recoveredCertificate.signature=signature(root.privateKey,recoveredCertificate);
clock=now;waits=0;
assert.equal((await verifyWalletEvidence(evidence(1500,[],recoveredCertificate),options)).did,did);assert.equal(waits,1);
clock=now;waits=0;
assert.equal((await verifyWalletEvidence(evidence(),options)).did,did);assert.equal(waits,0);
await assert.rejects(()=>verifyWalletEvidence(evidence(5001),options),/DEVICE_CLOCK_AHEAD/);assert.equal(waits,0);
const tampered=evidence(1500);tampered.payload.dv.attrs.actorId='actor:attacker';
await assert.rejects(()=>verifyWalletEvidence(tampered,options),/runtime-owned-dv-signature/);assert.equal(waits,0);
const invalid=evidence(1500);invalid.payload.dv.meta.ownership.deviceCertificate={...certificate,signature:'invalid'};
await assert.rejects(()=>verifyWalletEvidence(invalid,options),/runtime-device-certificate/);assert.equal(waits,0);
const revocation={protocol:'utopy.device.revocation/1',ownerDid:did,deviceId:certificate.deviceId,rootKeyId:rootRecord.keyId,revokedAt:iso(now-1)};
revocation.signature=signature(root.privateKey,revocation);
await assert.rejects(()=>verifyWalletEvidence(evidence(1500,[revocation]),options),/runtime-revoked-signing-device/);assert.equal(waits,0);
console.log('OK: exact runtime-device-certificate reproduced at +1.5s; wait then unchanged SDK verification; rotated roots, >5s skew, tampering, invalid certificates and revoked devices tested.');
