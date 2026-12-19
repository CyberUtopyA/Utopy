import {useEffect,useState} from 'react';
import {Navigate} from 'react-router-dom';
import {preferredNodeHome} from '../utopy/preferredNode';
export default function PreferredAppHome(){
 const [target,setTarget]=useState('');
 useEffect(()=>{let active=true;void preferredNodeHome().then(path=>{if(active)setTarget(path);}).catch(()=>{if(active)setTarget('/market');});return()=>{active=false;};},[]);
 return target?<Navigate to={target} replace/>:<p role="status">Abriendo tu espacio…</p>;
}
