import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { normalizeSemantic, nodeNameOf, readCapabilityContracts, readPurpose } from '../mt/utopy.symbiosis';
import { verifyAuthorizedDV } from '../utopy/authorizedPublish';
import { humanCapability, humanCapabilityRecord, readableCapabilityText } from '../utopy/livingNodeUX';
import { requestLivingNeed } from '../utopy/needJourney';
import { buildLiveSignalDV } from '../social/liveNetwork.builders';
import { publishLiveNetworkDV } from '../social/liveNetwork.publish';
import { mtLiveSnapshot } from '../mt/mt.liveStore';
import LivingNeedJourney from './LivingNeedJourney';

type Entry = { id: string; title: string; category: string; search: string; authority: string; verified: boolean; origin: string };
const categories = [
  ['Personas', /person|resume|profile|habilidad/],
  ['Producción', /produc|fabric|maquin|manufact/],
  ['Herramientas', /herramient|equip|tool/],
  ['Recursos', /recurso|proveedor|material|excedent|supply|stock/],
  ['Autoconsumo', /autoconsumo|intercambio|reutiliz|huerta/],
  ['Proyectos', /project|proyecto|colabor|conjunt|demand|need/],
] as const;
const allowed = /node[.:]manifest|profile|resume|product|producto|booking[.:]catalog|service|servicio|material|resource|equipment|capability|offer|supply|demand|resonance[.:]intent|live[.:]signal|project/i;
const tokens = (value: string) => normalizeSemantic(value).split(/\s+/).filter(word => word.length >= 2);

export default function LivingCollaboration({ allLive, actorId, mode = 'collaborate', catalogStatus }: { allLive: any[]; actorId: string; mode?: 'collaborate' | 'find' | 'supply'; catalogStatus?: string }) {
  const [index, setIndex] = useState<{ entries: Entry[]; status: 'loading' | 'ready' | 'error' }>({ entries: [], status: 'loading' });
  const [text, setText] = useState(''), [query, setQuery] = useState(''), [category, setCategory] = useState('');
  const [selected, setSelected] = useState<string[]>([]), [consent, setConsent] = useState(false);
  const [reviewDemand, setReviewDemand] = useState(false), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let active = true;
    setIndex(prior => ({ ...prior, status: 'loading' }));
    const candidates = allLive.filter(dv => {
      const a = dv?.attrs || {}, scopes = dv?.meta?.scopes;
      if (!allowed.test(dv?.kind) || !Array.isArray(scopes) || !scopes.length || !scopes.every(scope => scope === 'public')) return false;
      if (dv.meta.policy?.restrictions?.noShare || a.setupOnly || a.simulation || a.active === false || /withdrawn|revoked|inactive|disabled|deleted|paused|archived|closed/.test(a.status || '')) return false;
      return dv.kind !== 'living.resume' || a.publicConsent === true && a.resume?.public === true;
    });
    void (async () => {
      const entries = new Map<string, Entry>();
      for (let start = 0; active && start < candidates.length; start += 32) {
        await Promise.all(candidates.slice(start, start + 32).map(async dv => {
          const attrs = dv.attrs || {};
          const title = humanCapabilityRecord(dv) || readableCapabilityText(attrs.displayName) || readableCapabilityText(nodeNameOf(dv));
          if (!title) return;
          const proof = await verifyAuthorizedDV(dv, allLive);
          const verified = proof.accepted && proof.proof === 'verified';
          if (!proof.accepted) return;
          const contracts = readCapabilityContracts(dv);
          const purpose = readPurpose(dv);
          const search = normalizeSemantic([title, dv.kind, attrs.category, attrs.activity, attrs.description,
            ...(purpose?.domains || []), ...(purpose?.resources || []), ...(purpose?.verbs || []),
            ...contracts.flatMap(cap => [humanCapability(cap), ...(cap.resources || []), ...(cap.verbs || [])])].join(' '));
          const group = categories.find(([, pattern]) => pattern.test(search))?.[0] || 'Ofertas y capacidades';
          entries.set(dv.id, { id: dv.id, title, search, category: group, verified, authority: verified ? dv.meta.authority || '' : '', origin: attrs.external === true ? 'Externo' : attrs.selfManaged === true ? 'Autogestionado' : 'Declarado' });
        }));
      }
      if (active) setIndex({ entries: [...entries.values()], status: 'ready' });
    })().catch(() => { if (active) setIndex(prior => ({ ...prior, status: 'error' })); });
    return () => { active = false; };
  }, [allLive]);

  const available = useMemo(() => mode === 'supply'
    ? index.entries.filter(entry => /recurso|proveedor|material|excedent|supply|stock|herramient|maquin|distribu|compras colectivas|demanda/.test(entry.search))
    : index.entries, [index.entries, mode]);
  const groups = useMemo(() => [...new Set(available.map(entry => entry.category))], [available]);
  const remotePending = catalogStatus === 'syncing' && !available.length;
  const partial = catalogStatus === 'offline' || catalogStatus === 'partial';
  const pending = remotePending || text.trim() !== query || index.status === 'loading';
  const matches = useMemo(() => {
    const terms = tokens(query);
    return available.filter(entry => !category || category === entry.category)
      .map(entry => ({ entry, score: terms.reduce((sum, term) => sum + Number(entry.search.includes(term)), 0) }))
      .filter(result => !terms.length || result.score > 0)
      .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, 'es'))
      .slice(0, 12).map(result => result.entry);
  }, [query, available, category]);

  async function submit() {
    if (!actorId || !consent || lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try {
      if (reviewDemand) {
        const dv = buildLiveSignalDV({ actorId, actorName: '', text: text.trim(), mode: 'need', scopes: ['public'] });
        await publishLiveNetworkDV(dv, { allLive: mtLiveSnapshot(), activeActor: { actorId } });
        setNotice('Demanda Viva publicada.');
      } else {
        const participants = [...new Set(matches.filter(entry => selected.includes(entry.id) && entry.authority && entry.authority !== actorId).map(entry => entry.authority))];
        if (!participants.length) throw Error('Elegí un destinatario disponible.');
        await requestLivingNeed({ text, participants, type: 'general', originRef: '', destinationRef: '' });
        setNotice('Solicitud enviada a los participantes elegidos.');
      }
      setSelected([]); setConsent(false); setReviewDemand(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo completar la solicitud.');
    } finally { lock.current = false; setBusy(false); }
  }

  function edit(value: string) {
    setText(value); setConsent(false); setSelected([]); setReviewDemand(false); setNotice('');
  }

  return <section className="utopy-intent utopy-collaboration">
    <h2>{mode === 'supply' ? 'Abastecerme' : mode === 'find' ? 'Encontrar' : 'Colaborar'}</h2>
    <label className="utopy-intent-entry"><Search size={18} aria-hidden="true"/>
      <input type="search" aria-label="¿Qué necesitás?" placeholder="¿Qué necesitás?" maxLength={500} value={text} disabled={busy} onChange={event => edit(event.target.value)} list="utopy-capacity-suggestions"/>
      <datalist id="utopy-capacity-suggestions">{text.trim().length >= 2 && matches.map(entry => <option key={entry.id} value={entry.title}/>)}</datalist>
    </label>
    {groups.length > 0 && <div className="utopy-capacity-groups" role="group" aria-label="Categorías disponibles">
      {groups.map(group => <button key={group} type="button" aria-pressed={category === group} onClick={() => { setCategory(prior => prior === group ? '' : group); setSelected([]); setConsent(false); setReviewDemand(false); }}>{group}</button>)}
    </div>}
    {partial && <p role="status">Sin conexión completa. Se muestran las publicaciones disponibles en este dispositivo.</p>}
    {pending ? <p role="status">Consultando publicaciones…</p>
      : index.status === 'error' ? <p role="alert">No pudimos verificar todas las publicaciones.</p>
      : text.trim().length === 1 ? <p>Escribí al menos dos caracteres.</p>
      : !matches.length ? <p>No hay coincidencias en las publicaciones disponibles. Probá otra palabra o quitá el filtro.</p> : null}
    {!pending && text.trim().length !== 1 && <div className="utopy-capacity-results">{matches.map(entry => <label key={entry.id}>
      {entry.authority && entry.authority !== actorId && <input type="checkbox" checked={selected.includes(entry.id)} onChange={event => {
        setConsent(false); setReviewDemand(false);
        setSelected(prior => event.target.checked ? [...prior, entry.id] : prior.filter(id => id !== entry.id));
      }}/>}
      <span><strong>{entry.title}</strong><small>{entry.category} · {entry.origin}{entry.verified ? ' · Firma verificada' : ''}</small></span>
    </label>)}</div>}
    {!pending && index.status === 'ready' && query.length >= 2 && !matches.length && !reviewDemand && <button type="button" onClick={() => { setConsent(false); setReviewDemand(true); }}>Preparar Demanda Viva</button>}
    {(reviewDemand || selected.length > 0) && <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      {reviewDemand && <p>Demanda pública: «{text}»</p>}
      {!actorId ? <p>Activá tu identidad para publicar o contactar; no necesitás un negocio.</p> : <>
        <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> {reviewDemand ? 'Confirmo que quiero publicar esta necesidad.' : 'Revisé la solicitud y sus destinatarios.'}</label>
        <button disabled={!consent || busy || pending || text.trim().length < 2}>{busy ? 'Enviando…' : reviewDemand ? 'Publicar Demanda Viva' : 'Confirmar solicitud'}</button>
      </>}
    </form>}
    {notice && <p role="status">{notice}</p>}
    <LivingNeedJourney allLive={allLive} actorId={actorId}/>
  </section>;
}
