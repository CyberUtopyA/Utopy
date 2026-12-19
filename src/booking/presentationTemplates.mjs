/** Declarative presentation only. No identity, customers, schedules or authority. */
export const BOOKING_PRESENTATION_TEMPLATES = Object.freeze({
brow:{"id":"brow","label":"Devora Gauto","category":"Cejas","heroCaption":"Brow Lamination • Diseño Personalizado · Tinte & Henna","heroTitle":"Cejas definidas, alineadas y naturales.","services":["Brow Lamination","Diseño personalizado de cejas","Tinte","Henna"],"categories":["Cejas"],"categoryIcons":{},"tokens":{"background":"#faf4ea","accent":"#74533e","ink":"#282521"},"welcomeTitle":"Cejas definidas, alineadas y naturales.","bookingLabel":"Agendá tu horario ↓","reservationTitle":"Agendar cita","reservationIntro":"Elegí servicio y profesional","navigation":[["home","Inicio"],["services","Servicios"],["inspiration","Galería"],["appointments","Citas"],["account","Mi cuenta"]]},

technical:{"id":"technical","label":"ASTECCELL","category":"Servicio técnico","heroCaption":"Reparación y renovación de celulares","heroTitle":"Servicio técnico","services":[],"categories":[],"categoryIcons":{},"tokens":{"background":"#fafbf7","accent":"#006d50","ink":"#282521"},"welcomeTitle":"Servicio técnico","bookingLabel":"Agendá tu horario ↓","reservationTitle":"Agendar cita","reservationIntro":"Elegí servicio y profesional","navigation":[["home","Inicio"],["services","Servicios"],["inspiration","Galería"],["appointments","Citas"],["account","Mi cuenta"]]},
 'bassi-editorial-salon': Object.freeze({
  id:'bassi-editorial-salon', label:'Salón editorial', capability:'living-booking',
  categories:['Femenino','Masculino','Cortes','Barbería','Coloración','Skincare','Cejas','Makeup'],
  tokens:{background:'#151925',ink:'#fff7e9',accent:'#e2b467'},
  heroCaption:'Femenino · Masculino', bookingLabel:'Reservar cita', reservationTitle:'Agendar cita',
  heroTitle:'welcome', welcomeTitle:'Bienvenido', reservationIntro:'Elegí tu servicio, fecha, horario y profesional.',
  navigation:[['home','Inicio'],['services','Servicios'],['inspiration','Inspiración'],['appointments','Citas'],['account','Mi cuenta']],
  categoryIcons:{Femenino:'person',Masculino:'person',Cortes:'scissors',Barbería:'scissors',Coloración:'brush',Skincare:'droplets',Cejas:'eye',Makeup:'brush'},
 }),
});
export const bookingPresentationTemplate=id=>BOOKING_PRESENTATION_TEMPLATES[id]||null;

export function addRaquelToLua(config){
 if(config.presentation?.preset!=='lua-editorial-spa')return config;
 const id='professional:raquel-nails';
 if(config.resources.some(r=>r.id===id||r.name.trim().toLowerCase()==='raquel nails'))return config;
 const services=['Manicura','Pedicura','Esmaltado semipermanente','Nail art','Extensiones','Mantenimiento'].map((name,i)=>({
  id:'raquel-nails-'+i,name,category:'Uñas',description:'Raquel Nails',image:'',price:null,currency:'PYG',
  durationMinutes:null,active:false,professionalIds:[id],resourceIds:[],acceptsReferences:false
 }));
 if(config.services.some(s=>services.some(n=>n.id===s.id)))return config;
 return {...config,resources:[...config.resources,{id,name:'Raquel Nails',kind:'professional',windows:[],blocks:[]}],services:[...config.services,...services]};
}

export const repairSymptoms=['Pantalla rota','Batería degradada','No enciende','Puerto de carga','Cámara','Humedad','Software','Diagnóstico general'];
export const serviceSpaces=[
 {slug:'asteccell',model:BOOKING_PRESENTATION_TEMPLATES.technical,offerings:[...repairSymptoms,'Tasación y renovación de celulares']},
 {slug:'devora-gauto',model:BOOKING_PRESENTATION_TEMPLATES.brow,offerings:BOOKING_PRESENTATION_TEMPLATES.brow.services}
].map(({slug,model,offerings})=>({slug,title:model.label,catalogCategory:model.category,offerings,tokens:model.tokens,searchText:[slug.replaceAll('-',''),model.heroCaption,...offerings].join(' ')}));
