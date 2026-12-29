const Legal = lazy(() => import('./legal/Legal'));
import LoadingState from './components/LoadingState';
import {preferredNodeHome} from './utopy/preferredNode';
import PreferredAppHome from './components/PreferredAppHome';
import { Suspense, lazy, useEffect } from "react";
import { Routes, Route, Navigate, useParams, useLocation, useNavigate } from "react-router-dom";
import {legacyNodePanelPath} from './utopy/nodePanelRoute.mjs';

import AppShell from "./components/appshell";

import BotonIntruction from "./components/botonintruction";
const MercadoLocal = lazy(() => import("./pages/mercado"));
const TotemPage = lazy(() => import("./pages/totem"));
const TotemPageV2 = lazy(() => import("./pages/Totem.v2"));
const RoomDetailPage = lazy(() => import("./pages/renta"));
const Payment = lazy(() => import("./pages/payment"));
const Contrato = lazy(() => import("./pages/contract"));
const NodePanel = lazy(() => import("./pages/login"));
const PagoExitoso = lazy(() => import("./pages/exito"));
const Exitoso = PagoExitoso;
const FalconShell = lazy(() => import("./components/FalconShell"));
const FalconSkylinesPage = lazy(() => import("./pages/falcon.skylines"));
const FalconCapitalPage = lazy(() => import("./pages/falconCapital"));
const LiveProfilePage = lazy(() => import("./pages/liveprofile"));
const MyContractsPage = lazy(() => import("./pages/mycontracts"));
const PrivateContractPage = lazy(() => import("./pages/privatecontract"));
const SkylinesManagement = lazy(() => import('./pages/SkylinesManagement'));
const SkylinesRentalDetailPage = lazy(() => import("./pages/skylines.rental.detail"));
const LivingPayPage = lazy(() => import("./pages/livingpay"));
const ConversationView = lazy(() => import("./pages/ConversationView"));
const IdentitySessionSigner = lazy(() => import("./pages/IdentitySessionSigner"));
const BusinessWorkspace = lazy(() => import("./pages/BusinessWorkspace"));
const NodeTrialPage = import.meta.env.DEV ? lazy(() => import("./pages/NodeTrialPage")) : null;
const LuaPage = lazy(() => import("./pages/LuaPage"));
const BassiPage = lazy(() => import("./pages/BassiPage"));
const AcceptNodeInvitation = lazy(() => import("./pages/AcceptNodeInvitation"));
const BookingPreviewPage = lazy(() => import("./pages/BookingPreviewPage"));

function RouteFallback() {
  return <LoadingState full/>;
}

function FrequencyReferenceRoute() {
  const { frequencyId = "" } = useParams();
  return <Navigate to={`/market?frequencyId=${encodeURIComponent(frequencyId)}`} replace />;
}

function MarketAlias() {
  const location = useLocation();
  return <Navigate to={`/market${location.search}${location.hash}`} state={location.state} replace />;
}

function ManagementAlias() {
  const location = useLocation();
  return <Navigate to={(legacyNodePanelPath(location.pathname)||'/mi-espacio') + location.search + location.hash} state={location.state} replace />;
}

function LegacyFalconRedirect(){const location=useLocation();const rest=location.pathname.slice('/falcon'.length);const destination=rest.startsWith('/skylines')?rest:rest.startsWith('/propiedad/')?'/skylines'+rest:rest==='/capital'?'/skylines/capital':rest===''||rest==='/'?'/skylines':'/market';return <Navigate replace to={destination+location.search+location.hash} state={location.state}/>;}
export default function App() {
  const launchNavigate=useNavigate();
  useEffect(()=>{let active=true;if(location.pathname==='/market'&&(matchMedia('(display-mode: standalone)').matches||navigator.standalone))void preferredNodeHome().then(path=>{if(active&&path!=='/market')launchNavigate(path,{replace:true});}).catch(()=>{});return()=>{active=false;};},[]);
  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    let lastCheck = 0;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      void navigator.serviceWorker.getRegistration().then(registration => registration?.update()).catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  const legalRoute=/^\/(privacidad|terminos|eliminar-datos)\/?$/i.test(useLocation().pathname);
  const previewRoute=legalRoute||/^\/prueba\/?$/i.test(useLocation().pathname);
  useEffect(() => {
    if(previewRoute)return;
    let active = true;
    void Promise.all([
      import("./utopy/boot"),
      import("./liquidity/liq.ai.runtime"),
    ]).then(([seedRuntime, liquidityRuntime]) => {
      if (!active) return;
      void seedRuntime.bootUtopyWithWs().catch(console.error);
      liquidityRuntime.bootLiqAiRuntime();
    });
    return () => { active = false; };
  }, [previewRoute]);

  return (
    <>
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        {['privacidad','terminos','eliminar-datos'].map(path=><Route key={path} path={'/'+path} element={<Legal page={path}/>}/>)}
        <Route element={<AppShell />}>
          {/* MARKET */}
          <Route path="/" element={<PreferredAppHome />} />
          <Route path="/mt" element={<MarketAlias />} />
          <Route path="/market" element={<MercadoLocal />} />
          {NodeTrialPage && <Route path="/prueba-gestion" element={<NodeTrialPage />} />}
          <Route path="/lua" element={<LuaPage />} />
          <Route path="/lua/gestionar" element={<ManagementAlias />} />
          <Route path="/lua/panel" element={<ManagementAlias />} />
          <Route path="/bassi" element={<BassiPage />} />
          <Route path="/bassi/gestionar" element={<ManagementAlias />} />
          <Route path="/bassi/panel" element={<ManagementAlias />} />
          <Route path="/prueba" element={<BookingPreviewPage />} />
          <Route path="/invitacion" element={<AcceptNodeInvitation />} />
          <Route path="/mi-espacio" element={<BusinessWorkspace />} />
          <Route path="/mi-espacio/n/:slug" element={<BusinessWorkspace manage />} />
          <Route path="/n/:slug" element={<BusinessWorkspace />} />
          <Route path="/n/:slug/gestionar" element={<ManagementAlias />} />
          <Route path="/n/:slug/panel" element={<ManagementAlias />} />
          <Route path="/market/mapa" element={<MercadoLocal />} />
          <Route path="/identity/session" element={<IdentitySessionSigner />} />
          <Route path="/conversacion/:threadId" element={<ConversationView />} />
         <Route path="/market/totem" element={<TotemPageV2/>} />
<Route path="/market/totem-v2" element={<TotemPage />} />
<Route path="/totem" element={<TotemPageV2 />} />
<Route path="/totem-v2" element={<TotemPage/>} />
          {/* MARKET DEEP LINKS / LINKS COMPARTIBLES */}
          <Route path="/market/producto/:productId" element={<MercadoLocal />} />
          <Route path="/market/oferta/:offerId" element={<MercadoLocal />} />
          <Route path="/market/pedido/:threadId" element={<MercadoLocal />} />

          {/* ALIAS CORTOS PARA COMPARTIR */}
          <Route path="/producto/:productId" element={<MercadoLocal />} />
          <Route path="/oferta/:offerId" element={<MercadoLocal />} />
          <Route path="/pedido/:threadId" element={<MercadoLocal />} />
          <Route path="/r/:frequencyId" element={<FrequencyReferenceRoute />} />

          <Route path="/skylines" element={<FalconShell />}>
            <Route index element={<FalconSkylinesPage />} />
            <Route path="capital" element={<FalconCapitalPage />} />
            <Route path="administrar" element={<SkylinesManagement />} />
            <Route path="propiedad/:propertyId/pieza/:roomNumber" element={<RoomDetailPage />} />
            <Route path="propiedad/:propertyId" element={<SkylinesRentalDetailPage />} />
          </Route>
          <Route path="/falcon/*" element={<LegacyFalconRedirect />} />

          {/* LEGACY */}
          <Route
            path="/propiedad/:propertyId/pieza/:roomNumber"
            element={<RoomDetailPage />}
          />
          <Route path="/login" element={<NodePanel />} />
          <Route path="/payment" element={<Payment />} />
          <Route path="/contrato" element={<Contrato />} />
          <Route path="/mis-contratos" element={<MyContractsPage />} />
          <Route path="/pagar/:paymentRequestId" element={<LivingPayPage />} />
          <Route path="/contratos/:contractId" element={<PrivateContractPage />} />
          <Route path="/contratos/acceso/:token" element={<PrivateContractPage capability />} />
          <Route path="/renta/:propertyId" element={<RoomDetailPage />} />
          <Route path="/renta" element={<RoomDetailPage />} />
          <Route path="/pago-exitoso/:hash" element={<PagoExitoso />} />
          <Route path="/exitoso" element={<Exitoso />} />
          <Route path="/exitoso/:hash" element={<Exitoso />} />
          <Route path="/:handle" element={<LiveProfilePage />} />
        </Route>

        {/* ALIAS CÓMODOS FALCON */}
        <Route path="/store" element={<Navigate to="/market" replace />} />
        <Route path="/daily" element={<Navigate to="/market" replace />} />
        <Route path="/capital" element={<Navigate to="/skylines/capital" replace />} />

        {/* FALLBACK */}
        <Route path="*" element={<Navigate to="/market" replace />} />
      </Routes>
      </Suspense>

      {!legalRoute&&<BotonIntruction/>}
    </>
  );
}
