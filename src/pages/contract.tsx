import React, { useEffect, useState } from "react";
import styled from "styled-components";
import Sidebar from "../components/sidebar";
import { mtLiveSnapshot } from "../mt/mt.liveStore";
import { requireVerifiedAdult } from "../mt/rental.domain";
import {buildContractText,rentalPDF,rentalTitle} from '../utils/contrato';
import ContractCanvas from '../components/ContractCanvas';

/**
 * CONTRATO: flujo sin login ni base de datos
 * - Dos formularios: Arrendador y Arrendatario (switch en la UI)
 * - Guarda borrador en localStorage (clave: contratoDraft)
 * - Genera vista previa de contrato y permite imprimir/guardar como PDF (Ctrl/Cmd+P)
 * - Enlace compartible sin backend: serializa datos en la URL (#contrato=<base64url>)
 */

// ===== Estilos base (reusa la estética de tu Login) =====
const GlassContainer = styled.div`
  min-height: 100dvh;
  width: 100%;
  background:#f1f2f5;
  display: flex;
  @media(max-width:900px){ flex-direction:column; }
`;

const BodyWrap = styled.div`
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 32px 24px;
  overflow: auto;
  min-width: 0;
  @media(max-width:640px){padding:12px 10px calc(24px + env(safe-area-inset-bottom));}
`;

const Card = styled.div`
  width:100%; max-width:820px; color:#222832;
  box-sizing:border-box;
  min-width:0;
  @media(max-width:640px){padding:0;}
`;

const Title = styled.h2`
  margin-bottom: 16px;
  font-size: 28px;
  font-weight: bold;
`;

const Button = styled.button<{ variant?: "solid" | "ghost" }>`
  min-height:44px;
  @media(max-width:640px){width:100%;white-space:normal;}
  padding: 12px 16px;
  border: ${(p) => (p.variant === "ghost" ? "1px solid rgba(255,255,255,0.5)" : "none")};
  border-radius: 14px;
  font-size: 15px;
  font-weight: 700;
  margin:4px 6px 4px 0; background: ${(p) => (p.variant === "ghost" ? "#36443e" : "#1d2622")};
  color: #fff;
  cursor: pointer;
  transition: 0.2s ease;
  &:hover { opacity: 0.9; }
`;

const Help = styled.p`
  font-size: 13px;
  color: #475569;
  margin: 8px 0 0;
`;

// ===== Datos =====
export type Parte = "arrendador" | "arrendatario";

type DatosPersona = {
  nombreCompleto: string;
  documento: string; // CI/RUC/Pasaporte
  domicilio: string;
  telefono: string;
  email: string;
};

type DatosInmueble = {
  propertyId?: string;
  roomId?: string;
  nombre?: string;
  direccion: string;
  ciudad: string;
  tipo: string; // dpto, monoambiente, casa, etc.
  numeroUnidad?: string;
  piso?: string;
  descripcion?: string;
};

type DatosContrato = {
  canon: string; // monto
  moneda: string; // Gs, USD
  deposito: string; // monto o vacío
  diaVencimiento: string; // 1-31
  plazoMeses: string; // ej 12
  fin?: string;
  inicio: string; // yyyy-mm-dd
  incluyeServicios: string; // texto breve
  politicaMascotas: string; // permitido/no y condiciones
  lecturaMedidores?: string; // opcional
  inventario?: string; // opcional
  clausulasAdicionales?: string; // opcional
  regimenMora?: string;
  condicionesGarantia?: string;
  preaviso?: string;
  jurisdiccion?: string;
  obligacionesLocador?: string;
  obligacionesLocatario?: string;
};

export type Draft = {
  documentText?: string;
  parteActual: Parte;
  arrendador: DatosPersona;
  arrendatario: DatosPersona;
  inmueble: DatosInmueble;
  contrato: DatosContrato;
  rental?: { contractId?: string; holdId?: string; propertyId?: string; unitId?: string; ownerId?: string; landlordActorId?: string; expectedRevision?: number };
};

const baseDraft: Draft = {
  parteActual: "arrendador",
  arrendador: { nombreCompleto: "", documento: "", domicilio: "", telefono: "", email: "" },
  arrendatario: { nombreCompleto: "", documento: "", domicilio: "", telefono: "", email: "" },
  inmueble: { direccion: "", ciudad: "Asunción", tipo: "Monoambiente", numeroUnidad: "", descripcion: "" },
  contrato: {
    canon: "",
    moneda: "Gs",
    deposito: "",
    diaVencimiento: "5",
    plazoMeses: "12",
    inicio: "",
    incluyeServicios: "Agua, expensas comunes (si aplican)",
    politicaMascotas: "Permitidas bajo responsabilidad del arrendatario; daños a su cargo.",
    lecturaMedidores: "",
    inventario: "",
    clausulasAdicionales: ""
  }
};

// ===== Utilidades (share link sin backend) =====
function b64urlEncode(obj: unknown): string {
  const s = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(s))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function b64urlDecode<T = unknown>(b64: string): T | null {
  try {
    const norm = b64.replaceAll("-", "+").replaceAll("_", "/");
    const s = decodeURIComponent(escape(atob(norm)));
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

// ===== Vista previa del contrato =====
function SigningSheet({data,close}:{data:Draft;close:()=>void}){
 const pads=React.useRef<Array<HTMLCanvasElement|null>>([]);
 const [error,setError]=useState('');
 const [signed,setSigned]=useState([false,false]);
 const drawing=React.useRef<HTMLCanvasElement|null>(null);
 const mark=(index:number,value:boolean)=>setSigned(old=>old.map((x,i)=>i===index?value:x));
 return <dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={close} className="rental-signing">
 <style>{`.rental-signing{margin:auto;width:min(94vw,820px);max-height:92dvh;overflow:auto;border-radius:20px;background:white;color:#182332;padding:24px}.rental-signing::backdrop{background:#08172dbb}.rental-signing button{background:#142638;color:white;border-radius:16px;padding:10px 16px;margin:6px}.rental-signing button:disabled{opacity:.45}.rental-signing canvas{touch-action:none;width:100%;background:white;border:1px dashed #728293}.rental-signing section{break-inside:avoid;margin-top:20px}.rental-signing article{white-space:pre-wrap;font:16px/1.6 Georgia;overflow-wrap:anywhere}@media print{body:has(.rental-signing) *{visibility:hidden!important}.rental-signing,.rental-signing *{visibility:visible!important}.rental-signing{position:absolute;inset:0 auto auto 0;max-height:none;overflow:visible;width:100%;padding:0}.rental-signing button,.rental-signing aside,.rental-signing::backdrop{display:none!important}}`}</style>
 <aside><button onClick={close}>Volver sin guardar</button><p>Revisen el documento y firmen en persona. Las firmas solo se conservan en la copia que impriman o guarden como PDF. No se activa el alquiler automáticamente.</p></aside>
 <article>{buildContractText(data as any)}</article>
 {['Locador','Locatario'].map((role,i)=><section key={role}><b>{role} · {(i?data.arrendatario:data.arrendador).nombreCompleto}</b>
 <canvas ref={el=>{pads.current[i]=el}} width={1000} height={300} aria-label={'Firma del '+role}
 onPointerDown={e=>{const c=e.currentTarget,b=c.getBoundingClientRect(),ctx=c.getContext('2d')!;drawing.current=c;c.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo((e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height)}}
 onPointerMove={e=>{const c=e.currentTarget;if(drawing.current!==c||!c.hasPointerCapture(e.pointerId))return;const b=c.getBoundingClientRect(),ctx=c.getContext('2d')!;ctx.lineWidth=3;ctx.lineCap='round';ctx.lineTo((e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height);ctx.stroke();if(!signed[i])mark(i,true)}}
 onLostPointerCapture={()=>drawing.current=null}/>
 <button onClick={()=>{const c=pads.current[i]!;c.getContext('2d')!.clearRect(0,0,c.width,c.height);mark(i,false)}}>Borrar firma</button>
 {i===0&&<label>Cargar mi firma de locador <input type="file" accept="image/png,image/jpeg" onChange={async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{
   if(file.size>5000000||!['image/png','image/jpeg'].includes(file.type))throw Error();
   const img=await createImageBitmap(file);
   try{
    const c=pads.current[0]!;const ctx=c.getContext('2d')!,k=Math.min(c.width/img.width,c.height/img.height);
    ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(img,(c.width-img.width*k)/2,(c.height-img.height*k)/2,img.width*k,img.height*k);
    mark(0,true);setError('');
   }finally{img.close();}
  }catch{setError('Elegí una imagen PNG o JPG de hasta 5 MB.');}
 }}/></label>}</section>)}
 {error&&<p role="alert">{error}</p>}
 <button disabled={!signed.some(Boolean)} onClick={()=>{const pdf=rentalPDF(data as any,pads.current.map((c,i)=>signed[i]?c:null));pdf.doc.save(pdf.fileName)}}>{signed.every(Boolean)?'Descargar PDF con ambas firmas':'Descargar PDF con una firma pendiente'}</button></dialog>;
}

// ===== Formulario =====
export default function Contrato() {
  const [data, setData] = useState<Draft>(baseDraft);
  const [showPreview, setShowPreview] = useState(false);
  const [signing,setSigning]=useState(false);

  const [shareLink, setShareLink] = useState<string>("");
  const [identityNotice, setIdentityNotice] = useState("");

  // Cargar de URL si hay #contrato=...
  useEffect(() => {
    const hash = window.location.hash || "";
    const m = hash.match(/contrato=([^&]+)/);
    if (m?.[1]) {
      const restored = b64urlDecode<Draft>(m[1]);
      if (restored) setData(restored);
    } else {
      const saved = localStorage.getItem("contratoDraft");
      if (saved) {
        try { setData(JSON.parse(saved)); } catch {}
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guardar borrador automático
  useEffect(() => {
    if(data!==baseDraft)localStorage.setItem("contratoDraft", JSON.stringify(data));
  }, [data]);

  const generarEnlace = () => {
    const b64 = b64urlEncode(data);
    const url = `${window.location.origin}${window.location.pathname}#contrato=${b64}`;
    setShareLink(url);
    navigator.clipboard?.writeText(url).catch(() => {});
  };

  const withAdultIdentity = async (action: () => void) => {
    if (!data.inmueble.propertyId && !data.rental?.propertyId) { action(); return; }
    try {
      const allLive = mtLiveSnapshot();
      await requireVerifiedAdult(allLive);
      setIdentityNotice(""); action();
    }
    catch (error: any) { setIdentityNotice(error?.message || "Necesitás verificar tu mayoría de edad en Identidad Viva."); }
  };

  return (
    <GlassContainer>
      <Sidebar />
      <BodyWrap>
        <Card>
          <Title>Contrato de alquiler</Title>
          <Button type="button" variant="ghost" onClick={()=>setShowPreview(value=>!value)}>{showPreview?'Seguir editando':'Vista previa'}</Button>
          <Button type="button" variant="ghost" onClick={()=>void withAdultIdentity(()=>{const pdf=rentalPDF(data as any);pdf.doc.save(pdf.fileName)})}>Descargar PDF</Button>
          <Button type="button" variant="ghost" onClick={()=>void withAdultIdentity(()=>{const old=document.title;document.title=rentalTitle(data as any);try{window.print()}finally{document.title=old}})}>Imprimir</Button>
          {<><Button onClick={async()=>{try{
            if(![data.arrendador.nombreCompleto,data.arrendador.documento,data.arrendatario.nombreCompleto,data.arrendatario.documento,data.inmueble.direccion,data.contrato.inicio,data.contrato.plazoMeses,data.contrato.canon].every(v=>String(v??'').trim()))throw Error('Completá las partes, dirección, fecha de inicio, plazo y canon antes de firmar.');
            await requireVerifiedAdult(mtLiveSnapshot());setIdentityNotice('');setSigning(true);
          }catch(e:any){setIdentityNotice(e.message)}}}>Firmar como locador y locatario</Button>

          {signing&&<SigningSheet data={data} close={()=>setSigning(false)}/>}</>}
          {identityNotice&&<Help role="status">{identityNotice}</Help>}
          <ContractCanvas data={data} readOnly={showPreview} onChange={value=>{setData(value);setShareLink('');}}/>
          {!data.rental&&!data.inmueble.propertyId&&<Button variant="ghost" onClick={generarEnlace}>Crear enlace compartible</Button>}
          {shareLink&&<Help style={{overflowWrap:'anywhere'}}>{shareLink}</Help>}
        </Card>
      </BodyWrap>

      {/* Estilos de impresión simples */}
      <style>{`
        @media print {
          body { background: #fff !important; }
          ${GlassContainer}, ${BodyWrap} {display:block!important;overflow:visible!important;background:white!important;padding:0!important}
          #root, body, html { height: auto; }
          nav, aside, .Sidebar, .sidebar { display: none !important; }
          ${Card} { box-shadow: none !important; background: #fff !important; color: #000 !important; }
          body:not(:has(.rental-signing)) ${Card} > :not(.cc-paper) { display:none!important; }
          a, button { display: none !important; }
        }
      `}</style>
    </GlassContainer>
  );
}
