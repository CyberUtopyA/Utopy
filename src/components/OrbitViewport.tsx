import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';

export default function OrbitViewport({ children, interactive = false }: { children: ReactNode; interactive?: boolean }) {
  const viewport = useRef<HTMLDivElement>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  function zoom(factor: number, x?: number, y?: number, nextX = x, nextY = y) {
    const rect = viewport.current?.getBoundingClientRect();
    if (!rect) return;
    setView(previous => {
      const scale = Math.max(0.75, Math.min(4, previous.scale * factor));
      const ratio = scale / previous.scale;
      const anchorX = (x ?? rect.left + rect.width / 2) - rect.left;
      const anchorY = (y ?? rect.top + rect.height / 2) - rect.top;
      return { scale, x: anchorX - (anchorX - previous.x) * ratio + ((nextX ?? x ?? 0) - (x ?? 0)), y: anchorY - (anchorY - previous.y) * ratio + ((nextY ?? y ?? 0) - (y ?? 0)) };
    });
  }
  useEffect(() => {
    const element = viewport.current!;
    function wheel(event: WheelEvent) {
      if (!interactive && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      zoom(Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.003), event.clientX, event.clientY);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [interactive]);
  return <div className="ue-orbit-viewport" ref={viewport}
    onPointerDown={event => { if (event.pointerType === 'touch') touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); }}
    onPointerMove={event => {
      const old = touches.current.get(event.pointerId);
      if (!old) return;
      const next = { x: event.clientX, y: event.clientY };
      touches.current.set(event.pointerId, next);
      const other = [...touches.current].find(([id]) => id !== event.pointerId)?.[1];
      if (!other) return;
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      if (before > 0) zoom(Math.hypot(next.x - other.x, next.y - other.y) / before, (old.x + other.x) / 2, (old.y + other.y) / 2, (next.x + other.x) / 2, (next.y + other.y) / 2);
    }}
    onPointerUp={event => touches.current.delete(event.pointerId)}
    onPointerCancel={event => touches.current.delete(event.pointerId)}>
    <div className="ue-orbit-transform" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>{children}</div>
    <div className="ue-orbit-zoom" role="group" aria-label="Zoom de la órbita">
      <button type="button" aria-label="Acercar órbita" onClick={() => zoom(1.25)}><Plus size={18}/></button>
      <button type="button" aria-label="Alejar órbita" onClick={() => zoom(0.8)}><Minus size={18}/></button>
      <button type="button" aria-label="Centrar mapa" title="Centrar mapa" onClick={() => setView({ scale: 1, x: 0, y: 0 })}><LocateFixed size={19} aria-hidden="true"/></button>
    </div>
  </div>;
}
