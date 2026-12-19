import { useMemo, useState, type ReactNode } from "react";
import { useLivingSpaceNavigation } from "../utopy/livingSpaceNavigation";
import { latestOwnedIntent } from "../utopy/livingSpaceRelevance";
import TerritoryHome from "./TerritoryHome";
import { rankContextualFeed } from "../utopy/contextualFeed";
import { useCapabilityPresence } from "../utopy/useCapabilityPresence";
import { useCircularAtmosphere } from "../pages/useCircularAtmosphere";
type LivingItem = {
  id: string;
  title: string;
  seller: string;
  sellerNodeId?: string;
  image?: string;
  price?: string;
  previousPrice?: string | null;
  badge?: string | null;
  category?: string;
  financeAvailable?: boolean;
  available?: boolean;
  raw: any;
};

type Props = {
  items: LivingItem[];
  highlights?: ReactNode;
  activityCount?: number;
  actorId?: string;
  allLive?: any[];
  catalogStatus?: string;
  territoryMode?: boolean;
  onValue?:()=>void;
  onChat?:()=>void;
  onProjection?: (projection: "feed" | "orbit" | "map") => void;
  onOpenItem: (item: any) => void;
  onAddItem?: (item:any)=>boolean;
  onOpenNode: (item: any, seller: string) => void;
  onSearch: () => void;
  onExplore: () => void;
  onExploreFar: () => void;
  onOffers: () => void;
  onCreate: () => void;
  onContext: (context: "store" | "daily" | "skylines" | "capital") => void;
  onTerritory: (mode: "for_me" | "nearby") => void;
};

export function isFoodLivingCategory(value: string) {
  return /comida|gastronom|cafeter|caf[eé]|coffee|bebida|restaurante|pizza|daily|alimento|food|dulce|fruta|verdura|panader|pasteler|postre|supermercado/.test(value.toLowerCase());
}

export default function UnifiedLivingMarket(props: Props) {
  const [navigation, updateNavigation] = useLivingSpaceNavigation(props.actorId);
  const personalized=navigation.personalized!==false;
  const [zone,setZone]=useState<{actorId:string;lat:number;lng:number}|null>(null);
  const [contextNotice,setContextNotice]=useState('');
  const weatherAllowed=!!zone && zone.actorId===(props.actorId||'') && personalized;
  const atmosphere=useCircularAtmosphere(weatherAllowed?zone!.lat:null,weatherAllowed?zone!.lng:null,weatherAllowed);
  const requestWeather=()=>{
    if(!navigator.geolocation){setContextNotice('Este navegador no permite consultar tu zona. El feed sigue disponible.');return;}
    const actorId=props.actorId||'';
    setContextNotice('Se consultará el clima de una zona aproximada en Open-Meteo, no tu dirección.');
    navigator.geolocation.getCurrentPosition(position=>{setZone({actorId,lat:Number(position.coords.latitude.toFixed(1)),lng:Number(position.coords.longitude.toFixed(1))});setContextNotice('Clima opcional de zona aproximada. Podés desactivarlo cuando quieras.');},()=>setContextNotice('No se autorizó o no se pudo obtener la zona. El feed funciona sin clima.'),{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
  };
  const allLive = props.allLive || [];
  const presence=useCapabilityPresence(allLive);
  const intention = navigation.exploreAll ? "" : navigation.query || (personalized ? latestOwnedIntent(allLive, props.actorId || "") : "");
  const explorerCatalog=useMemo(()=>props.territoryMode?props.items:rankContextualFeed(props.items,{intention,allLive,actorId:props.actorId||'',personalized,exploreAll:navigation.exploreAll,hiddenIds:navigation.hiddenProductIds,weather:atmosphere.observation,presence}).map(entry=>entry.item),[props.items,props.territoryMode,intention,allLive,props.actorId,personalized,navigation.exploreAll,navigation.hiddenProductIds,atmosphere.observation,presence]);
  return <TerritoryHome preferences={<details className="ulm-context-preferences"><summary>Tu feed · preferencias</summary><label><input type="checkbox" checked={personalized} onChange={event=>{updateNavigation({personalized:event.target.checked});if(!event.target.checked)setZone(null);}}/> Recomendaciones según lo que expresé</label><small>La búsqueda que escribís sigue funcionando aunque desactives las recomendaciones. No se infieren datos sensibles.</small>{personalized && <div>{weatherAllowed?<button type="button" onClick={()=>{setZone(null);setContextNotice('Clima desactivado.');}}>Desactivar clima de mi zona</button>:<button type="button" onClick={requestWeather}>Usar clima aproximado · Open-Meteo</button>}</div>}{atmosphere.label&&<small>{atmosphere.label} · Open-Meteo · consulta vigente por hasta 25 min</small>}{contextNotice&&<p role="status">{contextNotice}</p>}{!!navigation.hiddenProductIds?.length&&<button type="button" onClick={()=>updateNavigation({hiddenProductIds:[]})}>Volver a mostrar publicaciones ocultas</button>}</details>} highlights={props.highlights} items={explorerCatalog} allLive={allLive} actorId={props.actorId} catalogStatus={props.catalogStatus} onAddItem={props.onAddItem} onOpenItem={props.onOpenItem} onOpenNode={props.onOpenNode} onMap={props.onExplore} onCreate={props.onCreate} onValue={props.onValue||props.onExplore} onChat={props.onChat||props.onExplore}/>;
}
