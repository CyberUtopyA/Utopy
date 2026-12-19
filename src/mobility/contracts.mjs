export const MOBILITY_SCHEMA='utopy.mobility/1';
export const MOBILITY_ACTIVE=['held','assigned','in_progress','cancel_requested'];
export function mobilityPoint(value){
 if(!value||typeof value.label!=='string'||!value.label.trim()||value.label.length>240||typeof value.lat!=='number'||typeof value.lng!=='number'||!Number.isFinite(value.lat)||!Number.isFinite(value.lng)||Math.abs(value.lat)>90||Math.abs(value.lng)>180)throw Error('INVALID_LOCATION');
 return {label:value.label.trim(),lat:value.lat,lng:value.lng};
}
export function mobilityPrice(value){
 if(!value||!Number.isSafeInteger(value.amount)||value.amount<0||!['PYG','BRL','USD'].includes(value.currency)||typeof value.conditions!=='string'||value.conditions.length>1000)throw Error('INVALID_PRICE');
 return {amount:value.amount,currency:value.currency,conditions:value.conditions.trim(),paymentMode:'direct',paymentStatus:'unconfirmed'};
}
export function publicMobilityTrip(trip,actorId,driver=false){
 const precise=trip.passengerActorId===actorId||trip.driverActorId===actorId&&['assigned','in_progress','cancel_requested','completed'].includes(trip.status);
 const point=value=>precise?value:{label:'Zona aproximada',lat:Math.round(value.lat*100)/100,lng:Math.round(value.lng*100)/100,precision:'approximate'};
 const {incidents,sharedWith,...safe}=trip;
 return {...safe,...(trip.passengerActorId===actorId?{incidents,sharedWith}:{}),origin:point(trip.origin),destination:point(trip.destination),proposals:trip.proposals.filter(proposal=>!driver||proposal.driverActorId===actorId)};
}
