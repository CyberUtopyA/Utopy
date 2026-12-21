import {buildContractText} from '../utils/contrato';
import type {Draft} from '../pages/contract';
import './contractCanvas.css';

// The actual page, not a regenerated summary, is used for review, signature and PDF.
function editDocument(data:Draft,documentText:string):Draft {
 const party=(key:'arrendador'|'arrendatario',role:string)=>{
  const line=documentText.split('\n').find(value=>value.includes(role+':'));
  const parts=line?.split(role+':')[1]?.match(/^\s*(.*?),\s*C\.I\.\/RUC Nº\s*(.*?),\s*domicilio\s*(.*)$/i);
  if(!parts)return {...data[key],nombreCompleto:'',documento:''};
  return {...data[key],nombreCompleto:parts[1].startsWith('[')?'':parts[1].trim(),documento:parts[2].replace(/\D/g,''),
   domicilio:parts[3].split(/\. (?:Tel|Email):/)[0].replace(/\.$/,'')};
 };
 const term=documentText.match(/Plazo:\s*(\d+) meses, desde el (.*?) hasta el (.*?)\. Renovable/);
 const amount=documentText.match(/canon es de (.*?) mensuales/i)?.[1];
 const address=documentText.match(/ubicado en (.*?), [^\n]*\.\n/)?.[1];
 return {...data,documentText,arrendador:party('arrendador','LOCADOR'),arrendatario:party('arrendatario','LOCATARIO'),
  inmueble:{...data.inmueble,direccion:address==='—'?'':address||''},
  contrato:{...data.contrato,plazoMeses:term?.[1]||'',inicio:term?.[2]==='—'?'':term?.[2]||'',
   fin:term?.[3]==='—'?'':term?.[3]||'',canon:amount?.replace(/[^0-9,]/g,'').replace(',','.')||''}};
}

export default function ContractCanvas({data,onChange,readOnly=false}:{data:Draft;onChange:(draft:Draft)=>void;readOnly?:boolean}){
 const text=buildContractText(data as any);
 return <section className="cc-paper">
  <div className="cc-note">{readOnly?'Vista previa':'Editá directamente sobre la hoja. Los cambios se guardan en este dispositivo.'}</div>
  <div className="cc-page">
   <article aria-hidden={!readOnly}>{text}{!readOnly?'\n ':''}</article>
   {!readOnly&&<textarea aria-label="Texto del contrato" spellCheck lang="es" value={text}
      onChange={event=>onChange(editDocument(data,event.currentTarget.value))}/>}
  </div>
  <div className="cc-signatures">{[data.arrendador,data.arrendatario].map((person,i)=><div key={i}><strong>{i?'LOCATARIO':'LOCADOR'}</strong><br/>{person.nombreCompleto}</div>)}</div>
 </section>;
}
