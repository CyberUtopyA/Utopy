export const productionActions=[
 {id:'find',label:'Buscar mi nodo',hint:'Encontrar, visitar o solicitar acceso',terms:/\b(busco mi nodo|buscar nodo|buscar mi nodo|encontrar nodo|vincular nodo)\b/},
 {id:'communication',label:'Responder clientes',hint:'Tus conversaciones',terms:/\b(responder|clientes|conversaciones|mensajes)\b/},
 {id:'product',label:'Vender un producto',hint:'Preparar una publicación',terms:/\b(vender|producto|publicacion|publicar|oferta)\b/},
 {id:'service',label:'Ofrecer un servicio',hint:'Capacidades y disponibilidad',terms:/\b(servicio|ofrecer (?:un |mis |mi )?(?:servicio|electricidad|costura|plomeria|reparaciones|clases)|atender)\b/},
 {id:'content',label:'Subir un video',hint:'Contenido de tu nodo',terms:/\b(video|foto|contenido|multimedia)\b/},
 {id:'node',label:'Crear un negocio',hint:'Preparar tu Nodo Vivo',terms:/\b(crear (?:mi |un |el )?(?:negocio|nodo)|nuevo negocio|nuevo nodo|empresa)\b/},
 {id:'schedule',label:'Cambiar horarios',hint:'Agenda de tu nodo',terms:/\b(horario|horarios|agenda|turnos)\b/},
 {id:'collaborate',label:'Buscar colaboración',hint:'Solicitudes y propuestas',terms:/\b(colaborar|colaboracion|colaborador|delivery|distribucion|solicitar|necesito ayuda)\b/},
 {id:'resume',label:'Ofrecer mis habilidades',hint:'Tu Currículum Vivo',terms:/\b(habilidad|habilidades|curriculum|experiencia|trabajar|empleo)\b/},
 {id:'collect',label:'Cobrar',hint:'Preparar un cobro en Mi Valor',terms:/\b(cobrar|cobro|pago|valor)\b/}
];
// Interpretation selects an existing editor. It never grants authority or executes it.
export function interpretProductionIntent(value){const text=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().slice(0,500);return text?productionActions.filter(action=>action.terms.test(text)):[];}
