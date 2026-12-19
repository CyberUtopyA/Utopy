import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer,transformWithEsbuild} from 'vite';
import {interpretProductionIntent} from '../src/utopy/productionIntent.mjs';
import {needRecord,proposalRecord,agreementEvent,projectAgreement} from '../src/utopy/needContracts.mjs';
for(const [text,id] of [['Vender producto','product'],['Ofrecer servicio','service'],['Subir video','content'],['Crear negocio','node'],['Cambiar horarios','schedule'],['Buscar colaborador','collaborate'],['Ofrecer habilidades','resume'],['Cobrar','collect'],['Busco mi nodo','find'],['Responder clientes','communication']])assert(interpretProductionIntent(text).some(action=>action.id===id));
assert.equal(interpretProductionIntent('texto sin una tarea conocida').length,0);
assert(interpretProductionIntent('producto y servicio').length>1,'Ambiguity remains an explicit choice');
const vite=await createServer({configFile:false,server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
try{
 const resume=await vite.ssrLoadModule('/src/social/livingResume.ts'),symbiosis=await vite.ssrLoadModule('/src/mt/utopy.symbiosis.ts');
 const data={...resume.emptyLivingResume(),headline:'Trabajo personal',skills:['Costura'],education:[{id:'e',role:'Curso',organization:'Instituto',period:'2025',description:'Formación'}],certifications:[{id:'c',role:'Certificado',organization:'Emisor',period:'2025',description:'Declarado por la persona'}],projects:[{id:'p',role:'Proyecto',organization:'Personal',period:'2026',description:'Trabajo'}]};
 const privateDV=resume.buildLivingResumeDV('actor:personal',data);assert.equal(privateDV.attrs.capabilities.length,0);assert.equal(resume.projectLivingResume([privateDV],'actor:personal','actor:other'),null);
 const publicDV=resume.buildLivingResumeDV('actor:personal',{...data,public:true});assert.equal(publicDV.attrs.capabilities.length,1);assert.equal(symbiosis.readCapabilityContracts(publicDV).length,1);
 const restored=resume.projectLivingResume([publicDV],'actor:personal','actor:other');assert.equal(restored.education[0].role,'Curso');assert.equal(restored.certifications[0].id,'c');assert.equal(restored.projects[0].id,'p');
 const need=needRecord({id:'need:personal',actorId:'actor:requester',text:'Necesito costura',participants:['actor:personal']});
 const quote=await proposalRecord({id:'quote:personal',need,nodeId:'actor:personal',steps:[{nodeId:'actor:personal',capabilityRef:publicDV.id,summary:'Costura'}],conditions:'Revisar medidas antes de comenzar'});
 const accepted=[agreementEvent(quote,'actor:requester','accept'),agreementEvent(quote,'actor:personal','accept')];assert.equal(projectAgreement(quote,accepted).accepted,true);assert.equal(projectAgreement(quote,accepted.slice(0,1)).accepted,false);
 for(const file of ['src/components/ProductionIntent.tsx','src/components/LivingCollaboration.tsx','src/components/LivingCreationWorkspace.tsx','src/components/LivingProfileQuickView.tsx','src/components/LivingResume.tsx','src/pages/BusinessWorkspace.tsx','src/pages/mercado.tsx','src/booking/BookingSetup.tsx'])await transformWithEsbuild(readFileSync(file,'utf8'),file,{loader:'tsx'});
 console.log('OK: ten intent routes, ambiguity, public skills reused by SYMBIOSIS, private CV isolation, education/certificates/projects round-trip and personal proposal requiring both consents. Domain/component compilation; no live hosting claim.');
}finally{await vite.close();}
