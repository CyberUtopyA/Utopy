import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createServer as httpServer} from 'node:http';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../lyv/package.json',import.meta.url));
const {chromium}=require('playwright-core');
// Isolated UI harness: only the identity/storage services and credential server are
// replaced. The actual signer component, popup events and rendered actions run.
const stubs={
 '../utopy/ownership':`export async function requireActiveSessionIdentity(){if(!window.fixtureIdentity)throw Error('No identity');} export async function signIdentitySessionProof(p){return {...p,signature:'fixture-signature'};}`,
 '../utopy/identityContext':`export async function resolveCurrentIdentityContext(){return {actorId:'actor:utopy:aaaaaaaaaaaaaaaaaaaaaaaa'};}`,
 '../mt/mt.liveStore':`export const mtLiveSnapshot=()=>[];`,
 '../booking/NodeManagementLogin':`import React from 'react';export default function Login({onAuthenticated}){return <button onClick={()=>{window.fixtureIdentity=true;onAuthenticated({nodeId:'fixture'});}}>Fixture credential login</button>}`,
 '../utopy/WalletPanel':`export default function Wallet(){return null;}`
};
const vite=await createServer({configFile:false,esbuild:{jsx:'automatic'},plugins:[{name:'isolated-signer-services',enforce:'pre',resolveId(id,importer){if(id==='/fixture-entry.tsx')return id;if(importer?.includes('IdentitySessionSigner.tsx')&&id in stubs)return '\0fixture:'+id;},load(id){if(id==='/fixture-entry.tsx')return `import React from 'react';import {createRoot} from 'react-dom/client';import Signer from '/src/pages/IdentitySessionSigner.tsx';createRoot(document.getElementById('root')).render(React.createElement(Signer));`;if(id.startsWith('\0fixture:'))return {code:stubs[id.slice(9)],map:null};},async transform(code,id){if(id.startsWith('\0fixture:')&&code.includes('<button')){const {transformWithEsbuild}=await import('vite');return transformWithEsbuild(code,'fixture.tsx',{loader:'tsx'});}}}],optimizeDeps:{include:['react','react-dom/client','react/jsx-runtime'],force:true},server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
const server=httpServer(async(req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/',`<div id="root"></div><script type="module" src="/fixture-entry.tsx"></script>`));return;}vite.middlewares(req,res,()=>{res.statusCode=404;res.end();});});
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const context=await browser.newContext();const opener=await context.newPage();
 await opener.route('http://localhost:5173/identity-fixture',route=>route.fulfill({contentType:'text/html',body:'<button id="open">Open</button>'}));
 await opener.goto('http://localhost:5173/identity-fixture');
 await opener.evaluate(({origin})=>{window.proofs=[];window.addEventListener('message',event=>{if(event.origin!==origin)return;if(event.data.type==='identity.session.ready'){event.source.postMessage({type:'identity.session.challenge',challenge:{challengeId:'a'.repeat(32),nonce:'b'.repeat(64),audience:'localhost:5173',expiresAt:new Date(Date.now()+120000).toISOString()}},origin);}if(event.data.type==='identity.session.proof'){window.proofs.push(event.data.proof);event.source.postMessage({type:'identity.session.result',challengeId:'a'.repeat(32),ok:false,error:'Runtime trust no conectado'},origin);}});document.querySelector('#open').onclick=()=>window.open(origin);},{origin});
 const popupPromise=opener.waitForEvent('popup');await opener.click('#open');const popup=await popupPromise;popup.on('pageerror',error=>console.error('UI:',error.message));
 await popup.getByRole('button',{name:'Continuar',exact:true}).waitFor();
 await popup.getByRole('button',{name:'Continuar',exact:true}).click();
 await popup.getByRole('button',{name:'Fixture credential login'}).click();
 assert.equal(new URL(popup.url()).origin,origin,'Recovering identity must stay in authorization popup');
 await popup.getByRole('button',{name:'Continuar',exact:true}).click();
 await popup.getByRole('alert').filter({hasText:'Runtime trust no conectado'}).waitFor();
 assert.equal(await opener.evaluate(()=>window.proofs.length),1);
 assert.equal(await popup.getByRole('button',{name:'Continuar',exact:true}).isEnabled(),false,'Consumed challenge cannot be submitted again');
 console.log('PASS: popup handshake, missing identity, embedded credential recovery without navigation, signed proof, backend error acknowledgement and consumed challenge.');
}finally{await browser?.close();await vite.close();await new Promise(resolve=>server.close(resolve));}
