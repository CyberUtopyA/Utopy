import {bookingRequest} from '../booking/client';
import type {BusinessEntry} from '../utopy/businessWorkspace';
export const mobilityRequest=(entry:BusinessEntry,op:string,input:any={})=>bookingRequest('/api/mobility/v1',entry.nodeId,`mobility.${op}`,input,true);
export const hasMobility=(entry:BusinessEntry)=>entry.manifest.attrs?.capabilities?.some((cap:any)=>(typeof cap==='string'?cap:cap.id)==='utopy.mobility/1')===true;
