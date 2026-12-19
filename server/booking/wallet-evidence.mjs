import {verifyRuntimeWalletEvidence} from 'utopy/identity/server';
import {setTimeout as delay} from 'node:timers/promises';

// Use the same five-second transport window as runtimeBookingAuthorizer.
// Validate before waiting, then revalidate at the actual server time: no future
// certificate, expired grant or invalid signature is accepted early.
export async function verifyWalletEvidence(envelope,{now=Date.now,sleep=delay}={}){
 const signedAt=Date.parse(envelope?.payload?.dv?.meta?.ownership?.signedAt);
 const ahead=signedAt-now();
 if(ahead>5000)throw Error('DEVICE_CLOCK_AHEAD');
 if(ahead>0){
  verifyRuntimeWalletEvidence(envelope,signedAt);
  await sleep(Math.ceil(ahead)+1);
 }
 return verifyRuntimeWalletEvidence(envelope,now());
}
