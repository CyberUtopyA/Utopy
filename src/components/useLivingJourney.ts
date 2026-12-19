import {useEffect, type RefObject} from 'react';

/** Native scroll; cached geometry, at most one paint per frame, no React updates per frame. */
export function useLivingJourney(root: RefObject<HTMLDivElement | null>, remember: (top: number) => void) {
 useEffect(()=>{
  const element=root.current;if(!element)return;
  const sections=Array.from(element.querySelectorAll<HTMLElement>('[data-journey-section]'));
  const links=Array.from(element.querySelectorAll<HTMLButtonElement>('[data-journey-target]'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const device=navigator as Navigator & {deviceMemory?:number;connection?:{saveData?:boolean}};
  let frame=0,timer=0,dirty=true,active=-1,tops:number[]=[],heights:number[]=[],viewport=window.innerHeight;
  const paint=()=>{
   frame=0;
   if(dirty){
    const offset=window.scrollY;
    const bounds=sections.map(section=>section.getBoundingClientRect());
    tops=bounds.map(bound=>bound.top+offset);heights=bounds.map(bound=>bound.height);
    viewport=window.innerHeight;dirty=false;
   }
   const quiet=reduced.matches||device.connection?.saveData===true||(device.deviceMemory!==undefined&&device.deviceMemory<=4)||(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4);
   element.dataset.journeyMotion=quiet?'quiet':'full';
   element.style.setProperty("--journey-map-top",`${(tops[2]||0)-window.scrollY}px`);
   const focus=window.scrollY+viewport*.4;
   const visualOrder=tops.map((top,index)=>({top,index})).sort((a,b)=>a.top-b.top);
   const next=visualOrder.filter(section=>section.top<=focus).at(-1)?.index??visualOrder[0]?.index??0;
   if(next!==active){active=next;links.forEach((link,index)=>{if(index===next)link.setAttribute('aria-current','step');else link.removeAttribute('aria-current');});}
   // Animate only the small orbit surface. Never promote the entire catalog/map to a GPU layer.
   const progress=Math.max(0,Math.min(1,(window.scrollY-tops[0]+80)/Math.max(heights[0],1)));
   element.style.setProperty('--journey-lift',quiet?'0px':`${-24*progress}px`);
   element.style.setProperty('--journey-scale',quiet?'1':String(1-.045*progress));
   element.style.setProperty('--journey-opacity',quiet?'1':String(1-.28*progress));
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  const measure=()=>{dirty=true;schedule();};
  const save=()=>{clearTimeout(timer);timer=window.setTimeout(()=>remember(window.scrollY),220);};
  const scroll=()=>{schedule();save();};
  const observer=new ResizeObserver(measure);observer.observe(element);sections.forEach(section=>observer.observe(section));
  window.addEventListener('scroll',scroll,{passive:true});window.addEventListener('resize',measure,{passive:true});reduced.addEventListener('change',schedule);schedule();
  return()=>{observer.disconnect();cancelAnimationFrame(frame);clearTimeout(timer);window.removeEventListener('scroll',scroll);window.removeEventListener('resize',measure);reduced.removeEventListener('change',schedule);};
 },[root,remember]);
}
