import './loadingState.css';

/** Shared, quiet loading surface. It never replaces verification or error states. */
export default function LoadingState({label='Preparando tu espacio',full=false,compact=false}:{label?:string;full?:boolean;compact?:boolean}){
 return <div className={`utopy-loading${full?' utopy-loading-full':''}${compact?' utopy-loading-compact':''}`} role="status" aria-live="polite" aria-busy="true"><span className="utopy-loading-mark" aria-hidden="true"><i/><i/><i/></span><div className="utopy-loading-copy"><span>{label.replace(/[.…]+$/,'')}</span><div className="utopy-loading-lines" aria-hidden="true"><i/><i/></div></div></div>;
}
