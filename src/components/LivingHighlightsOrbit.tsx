import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { OrbitHighlight } from "../social/livingHighlightsOrbit";
import "./livingHighlightsOrbit.css";

/** Only the nearby items mount; pointer frames update transforms, never React state. */
export default function LivingHighlightsOrbit({ items, selectedRef, onSelect, onOpen }: {
  items: OrbitHighlight[]; selectedRef: string; onSelect: (ref: string) => void; onOpen: (item: OrbitHighlight) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; horizontal: boolean } | null>(null);
  const suppressed = useRef(false);
  const frame = useRef(0);
  const width = useRef(360);
  const [localRef, setLocalRef] = useState("");
  const externalIndex = items.findIndex(item => item.selectionRef === selectedRef);
  const localIndex = items.findIndex(item => item.selectionRef === localRef);
  const index = externalIndex >= 0 ? externalIndex : localIndex >= 0 ? localIndex : Math.min(2, Math.floor(items.length / 2));
  const current = items[index];
  const step = () => Math.min(230, width.current * (width.current < 640 ? .52 : .215));
  const paint = (offset = 0) => {
    const el = root.current; if (!el) return;
    const spacing = step();
    el.querySelectorAll<HTMLElement>(".lh-orbit-item").forEach(card => {
      const distance = Number(card.dataset.index) - index + offset;
      const depth = Math.min(Math.abs(distance), 3);
      card.style.transform = `translate3d(calc(-50% + ${distance * spacing}px), ${depth * 24}px, ${-depth * 65}px) scale(${1 - depth * .16})`;
      card.style.opacity = Math.abs(distance) > 2.6 ? "0" : String(1 - depth * .19);
      card.style.zIndex = String(10 - Math.round(depth * 2));
      card.style.pointerEvents = Math.abs(distance) > 2.6 ? "none" : "auto";
    });
  };
  const select = (position: number) => {
    const item = items[Math.max(0, Math.min(items.length - 1, position))];
    if (item) { if (item === current) paint(); setLocalRef(item.selectionRef); onSelect(item.selectionRef); }
  };
  useLayoutEffect(() => { width.current = root.current?.clientWidth || 360; paint(); }, [index, items]);
  useEffect(() => {
    const observer = new ResizeObserver(entries => { width.current = entries[0].contentRect.width; paint(); });
    if (root.current) observer.observe(root.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame.current); };
  }, [index, items]);
  const finish = (cancelled: boolean) => {
    const gesture = drag.current; if (!gesture) return;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    root.current?.removeAttribute("data-dragging");
    suppressed.current = gesture.horizontal;
    if (!cancelled && gesture.horizontal && Math.abs(gesture.dx) > step() * .2) select(index + (gesture.dx < 0 ? 1 : -1));
    else paint();
  };
  if (!current) return null;
  return <div className="lh-orbit-shell">
    <div ref={root} className="lh-orbit" role="region" aria-roledescription="carrusel" aria-label="Explorar novedades" tabIndex={0}
      onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        select(event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : index + (event.key === "ArrowRight" ? 1 : -1));
      }}
      onClickCapture={event => { if (suppressed.current) { event.preventDefault(); event.stopPropagation(); suppressed.current = false; } }}
      onPointerDown={event => { if (!event.isPrimary || event.button !== 0) return; suppressed.current = false; drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, horizontal: false }; }}
      onPointerMove={event => {
        const gesture = drag.current; if (!gesture || gesture.id !== event.pointerId) return;
        gesture.dx = event.clientX - gesture.x;
        if (!gesture.horizontal) {
          if (Math.abs(event.clientY - gesture.y) > Math.max(8, Math.abs(gesture.dx))) { drag.current = null; return; }
          if (Math.abs(gesture.dx) < 8) return;
          gesture.horizontal = true; root.current?.setPointerCapture(event.pointerId); root.current?.setAttribute("data-dragging", "true");
        }
        cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(() => paint(Math.max(-1, Math.min(1, gesture.dx / step()))));
      }}
      onPointerUp={() => finish(false)} onPointerCancel={() => finish(true)} onLostPointerCapture={event => { if (event.target === event.currentTarget) finish(true); }}>
      {items.slice(Math.max(0, index - 3), index + 4).map(item => {
        const position = items.indexOf(item); const central = position === index;
        return <button key={item.highlightId} type="button" className="lh-orbit-item" data-index={position} data-central={central}
          tabIndex={Math.abs(position - index) <= 2 ? 0 : -1} aria-hidden={Math.abs(position - index) > 2 || undefined}
          aria-label={`${item.title}${item.price ? `, ${item.price}` : ""}. ${central ? "Abrir detalle" : "Centrar"}`} aria-current={central ? "true" : undefined}
          onDragStart={event => event.preventDefault()} onClick={() => central ? onOpen(item) : select(position)}>
          <span className="lh-orbit-image">{item.thumbnail ? <img src={item.thumbnail} alt="" draggable={false} loading={Math.abs(position - index) <= 1 ? "eager" : "lazy"} decoding="async" width="360" height="300" onError={event => { event.currentTarget.style.visibility = "hidden"; }}/> : <span aria-hidden="true">{item.title.slice(0, 1)}</span>}</span>
          <span className="lh-orbit-copy">{item.nodeName?.trim().toLowerCase()!==item.title.trim().toLowerCase()&&item.nodeName?<small>{item.nodeName}</small>:null}<b>{item.title}</b>{item.price ? <strong>{item.price}</strong> : null}</span>
        </button>;
      })}
    </div>
    <div className="lh-orbit-navigation"><button type="button" aria-label="Producto anterior" disabled={index === 0} onClick={() => select(index - 1)}>‹</button><span role="status" aria-live="polite">{index + 1} / {items.length}</span><button type="button" aria-label="Producto siguiente" disabled={index === items.length - 1} onClick={() => select(index + 1)}>›</button></div>
  </div>;
}
