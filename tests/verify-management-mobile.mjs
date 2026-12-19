import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createServer as httpServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const require=createRequire(new URL('../../lyv/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const entry=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import Sidebar from '/src/components/ManagementSidebar.tsx';import Catalog from '/src/booking/ServiceCatalogEditor.tsx';import Resources from '/src/booking/BookingResources.tsx';
import '/src/components/businessWorkspace.css';import '/src/booking/booking.css';import '/src/booking/bookingManager.css';import '/src/booking/bassiEditorial.css';
function Fixture(){const [tab,setTab]=useState('Servicios'),[draft,setDraft]=useState({resources:[],services:Array.from({length:6},(_,i)=>({id:'fixture:'+i,name:i?'Tratamiento de cuidado personal '+i:'Servicio con un nombre bastante largo para probar el celular',price:null,currency:'PYG',image:'',description:'',category:'',active:false,visible:true,professionalIds:[],resourceIds:[],extraFields:[]}))});return <main className="ub-workspace" style={{padding:16,boxSizing:'border-box'}}><div className="ub-management-layout"><Sidebar name="Nodo de prueba visual" items={['Agenda','Servicios','Horarios','Contenido','Sorteos','Ubicación','Comunicación','Configuración']} value={tab} onChange={setTab}/><div className="ub-management-main"><div hidden={tab!=='Servicios'} className="living-booking lb-manager" data-preset="bassi-editorial-salon"><Catalog draft={draft} onChange={setDraft} entry={{}} endpoint="" mediaEnabled={false}/><Resources draft={draft} onChange={setDraft}/></div>{tab!=='Servicios'&&<h1>{tab}</h1>}</div></div></main>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
const vite=await createServer({configFile:false,esbuild:{jsx:'automatic'},plugins:[{name:'management-mobile-fixture',resolveId(id){if(id==='/management-mobile-fixture.tsx')return id;},load(id){if(id==='/management-mobile-fixture.tsx')return entry;}}],optimizeDeps:{include:['react','react-dom/client','react/jsx-runtime']},server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
const server=httpServer(async(req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml('/',`<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#faf8f4}</style><div id="root"></div><script type="module" src="/management-mobile-fixture.tsx"></script>`));return;}vite.middlewares(req,res,()=>{res.statusCode=404;res.end();});});
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const page=await browser.newPage();await page.emulateMedia({reducedMotion:'reduce'});const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded',timeout:90000});await page.getByRole('heading',{name:'Servicios',exact:true}).waitFor();
 for(const width of [360,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll('body *')).filter(el=>{const b=el.getBoundingClientRect();return b.width&&b.right>innerWidth+1}).map(el=>({tag:el.tagName,className:el.className,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right})).slice(0,12));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflow at '+width+' '+JSON.stringify(overflow));
  if(width<=800){
   await page.getByRole('button',{name:'Abrir menú de gestión'}).click();
   const drawer=page.getByRole('dialog',{name:'Menú de gestión'});await drawer.waitFor();
   await drawer.getByRole('button',{name:'Horarios',exact:true}).click();assert.equal(await drawer.isVisible(),false);
   await page.getByRole('button',{name:'Abrir menú de gestión'}).click();await page.keyboard.press('Escape');assert.equal(await drawer.isVisible(),false);
   await page.getByRole('button',{name:'Abrir menú de gestión'}).click();await drawer.getByRole('button',{name:'Servicios',exact:true}).click();
  }else{assert(await page.getByRole('navigation',{name:'Herramientas de gestión',exact:true}).isVisible());}
 }
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:/Servicio con un nombre bastante largo/}).click();
 const editor=page.getByRole('dialog');await editor.waitFor();
 assert(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth),'Editor horizontal overflow');
 await editor.getByLabel('Nombre del servicio').fill('Servicio editado en celular');
 assert(await editor.getByLabel('Nombre del servicio').evaluate(el=>getComputedStyle(el).fontSize==='16px'),'Input must avoid mobile focus zoom');
 await editor.getByRole('button',{name:'Listo',exact:true}).click();
 assert(await page.getByRole('button',{name:/Servicio editado en celular/}).isVisible(),'Changes preserved after closing editor');
 await mkdir('artifacts/mobile-management',{recursive:true});
 await page.screenshot({path:'artifacts/mobile-management/services-390.png',fullPage:true});
 await page.getByRole('button',{name:'Abrir menú de gestión'}).click();await page.screenshot({path:'artifacts/mobile-management/sidebar-390.png'});
 assert.deepEqual(errors,[]);
 console.log('OK: real management components in Edge, 360/390/768/1280 widths, no horizontal overflow, sidebar selection/Escape, editor sizing, 16px inputs and service edits preserved. Isolated UI data; no production account or booking changes.');
}finally{await browser?.close();await vite.close();await new Promise(resolve=>server.close(resolve));}
