// Location observations are separate from collection progress. The source
// reports positions, not whether a vehicle can actually be entered in-game.
export const REPORTED_AIRCRAFT_AREA=Object.freeze({
 'gg:native_vehicle_5b14b79c401f0b07':'West of Tequesta: player reported aircraft access problems.',
 'gg:native_vehicle_517f0b12046a2160':'West of Tequesta: player reported aircraft access problems.',
 'gg:native_vehicle_6854a0566c2119ca':'West of Tequesta: player reported aircraft access problems.',
 'gg:native_vehicle_0351759059acc503':'Near the reported west-of-Tequesta aircraft cluster; access unconfirmed.',
 'gg:native_vehicle_7a49988b4f595544':'Near the reported west-of-Tequesta aircraft cluster; access unconfirmed.'
});
export const PICKUP_ACTIVITIES=new Set(['car','van','bike','plane','boat']);
export const isAircraft=p=>/native_vehicle_planes/.test(p?.metadata?.group||p?.rawCategory||'');
export const isVehicleSpawn=p=>/^native_vehicle_model_/.test(p?.metadata?.category||p?.rawCategory||'');
export function normalizeSpawnAccess(value){
 const result=Object.create(null);
 if(value&&typeof value==='object'&&!Array.isArray(value))for(const [id,state] of Object.entries(value).slice(0,25000)){
  if(id&&id.length<220&&['verified','unavailable','untested'].includes(state))result[id]=state;
 }
 return result;
}
export function spawnAccess(p,records={}){
 if(!isVehicleSpawn(p))return {state:'not-applicable',reason:''};
 const personal=Object.hasOwn(records,p.id)?records[p.id]:null;
 if(personal==='verified')return {state:'verified',reason:'You confirmed access in-game. Spawns and unlocks may vary.'};
 if(personal==='unavailable')return {state:'unavailable',reason:'You reported this spawn unavailable. Excluded from future missions until retested.'};
 if(personal!=='untested'&&Object.hasOwn(REPORTED_AIRCRAFT_AREA,p.id))return {state:'reported',reason:REPORTED_AIRCRAFT_AREA[p.id]+' Excluded from missions unless you confirm access.'};
 return {state:'untested',reason:'Mapped position only; actual vehicle access is unconfirmed.'};
}
export function accessAllows(p,s={},context={}){
 const access=spawnAccess(p,context.spawnAccess);
 return !['unavailable','reported'].includes(access.state)&&(!isAircraft(p)||s.aircraftAccess!=='verified'||access.state==='verified');
}
export function nearbyAircraft(p,points,radius=100){
 if(!isAircraft(p)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return [];
 return points.filter(q=>isAircraft(q)&&q.source===p.source&&q.coordinateSpace===p.coordinateSpace&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&Math.hypot(q.x-p.x,q.y-p.y)<=radius);
}
export function accessLabel(p,records){
 return ({verified:'Access confirmed',unavailable:'Unavailable',reported:'Access concern',untested:'Access untested'})[spawnAccess(p,records).state]||'';
}
