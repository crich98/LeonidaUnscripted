// Composable, map-grounded second-screen challenge director. Activities declare
// an input transport state, a marker predicate, a capability gate and an output
// transport state. The planner binds a fresh set of map records and validates
// each road leg before accepting a chain. No in-game telemetry or spawn control.
import {projectPoint,isAligned,routeBetween,boundsOf} from './map-engine.js';
import {CAPABILITIES} from './data.js';
import {locationDetails,hasLocationDetails,canPlanSecondary,secondaryFitsBound,modelMatches} from './location-details.js';
import {accessAllows,spawnAccess,isAircraft} from './spawn-access.js';
import {difficultyFor,rateMission} from './difficulty.js';
const cat=p=>p.metadata?.category||p.rawCategory||'';
const group=p=>p.metadata?.group||'';
const has=(p,re)=>re.test(cat(p));
const exact=(...categories)=>p=>categories.includes(cat(p));
const model=(p,re)=>has(p,/^native_vehicle_model_/)&&re.test(group(p));
const isCar=(p,s)=>s.requiredStuntModel?model(p,/native_vehicle_(cars_|vans|motorcycles)/)&&modelMatches(p.name,s.requiredStuntModel):model(p,/native_vehicle_cars_/)&&(!s.vehicleClass||s.vehicleClass==='any'||(s.vehicleClass==='performance'?/sport|super|hyper|muscle/:s.vehicleClass==='utility'?/suv|pickup|off_road/:/sedan|coupe|compact|classic|luxury/).test(group(p)));
const publicPlace=p=>has(p,/^native_waink_landmarks$|^native_region_cafes_takeout$|^native_region_food_kiosks$|^native_classified_(casual_street|footwear)$|^native_region_street_food$|^native_region_electronics$/);
const collectible=p=>has(p,/^native_(cards_|1010_murals|ahol_street_art|meteorites$|waink_peewees_billboards$|waink_sculptures$|reading_collectibles$|unique_playlists$)/);
const ground=['walk','bike','drive','transit'];
const A=(id,label,match,minutes,requirements,allowed,output,describe,conditional=false)=>({id,label,match,minutes,requirements,allowed,output,describe,conditional});
export const CRIME_TARGETS=Object.freeze({random:'Mixed business targets',bank:'Banks',store:'Convenience stores',payday:'Payday lenders',jewelry:'Jewelry stores',pawn:'Pawn shops',liquor:'Liquor stores'});
export const SIDE_HITS=new Set(['restaurant-hit','clothing-hit']);
export const ROBBERY_ACTIVITIES=new Set([...Object.keys(CRIME_TARGETS).filter(k=>k!=='random'),...SIDE_HITS]);
const hit=(id,label,categories,minutes,side=false)=>A(id,label,exact(...categories),minutes,['robbery','wanted'],['drive','walk'],null,p=>`In GTA VI, visit ${p.name}. ${side?'Optional side hit: proceed only if the venue offers an actual native robbery interaction and you are not under active pursuit.':'Verify this business has an unlocked native robbery interaction.'} Complete that in-game robbery and check it succeeds before marking complete. ${side?'If unavailable, report this side stop unavailable to skip it.':'If unavailable, request a compatible replacement.'}`,true);
export const ACTIVITIES={
  'bike':A('bike','Bicycle pickup',p=>model(p,/native_vehicle_bicycles/),2,['walk'],ground,'bike',p=>`Locate the mapped ${p.name}. Use it if available, or report the pickup unavailable.`,true),
  'car':A('car','Vehicle pickup',isCar,3,['drive'],ground,'drive',(p,s)=>`Acquire and enter the ${p.name} at its mapped spawn. ${s.strictVehicle?'Use this exact model':'Use this model or a compatible road car'} if available; report the pickup unavailable if it cannot be acquired.${s.requiredStuntModel?' This exact model is needed for the final stunt challenge.':''}${s.requiredStuntStolen?' For the final challenge, use a vehicle acquired through the native in-game theft mechanic, not a registered personal vehicle.':''}`,true),
  'van':A('van','Work vehicle pickup',p=>model(p,/native_vehicle_vans|native_vehicle_trucks/),3,['drive'],ground,'drive',(p,s)=>`Locate the ${p.name} at its mapped spawn. Enter it and use it as the work vehicle for this route.`,true),
  'plane':A('plane','Aircraft pickup',p=>model(p,/native_vehicle_planes/)&&/Duster|Mallard|Mammatus|Dodo/i.test(p.name),4,['drive','fly'],ground,'air',(p,s)=>`Locate and board the mapped ${p.name}. The planner limits flying stunts to candidate light aircraft models, not a guarantee of stunt compatibility. A map marker does not guarantee a playable aircraft; verify you can enter and take off before committing to flight. Report an unavailable pickup instead of marking it complete.`,true),
  'boat':A('boat','Boat pickup',p=>model(p,/native_vehicle_boats/)&&!/Inflatable|Kayak|Seashark|Dingus/i.test(p.name),3,['boat'],ground,'water',p=>`Locate and board the mapped ${p.name} if it is accessible and appropriate for the water activity.`,true),
  'bus':A('bus','Transit stop',exact('native_world_bus_stops','train_stations','ferry_terminals'),3,['transit'],ground,'transit',p=>`Start at ${p.name}. Check actual in-game service; ride an available service and use walking for transfers.`,true),
  'coffee':A('coffee','Refreshment stop',p=>has(p,/^native_region_(cafes_takeout|food_kiosks|street_food|juice_bars|fast_food)$/),3,['walk'],ground,null,p=>`Visit ${p.name}. Stop for food or a short break if the venue is open.`),
  'shop':A('shop','Shopping errand',p=>has(p,/^native_(classified_(casual_street|footwear|sportswear|souvenir_swimwear)|region_(electronics|thrift|formal)|hair_beauty)$/),4,['walk'],ground,null,p=>`Visit ${p.name}. Browse or purchase an available item, or simply inspect the venue.`),
  'delivery':A('delivery','Delivery stop',publicPlace,3,['drive'],['drive'],null,p=>`Drive the assigned work vehicle to ${p.name}. Park safely at an accessible public frontage, exit the vehicle, and then get back in before continuing.`),
  'photo':A('photo','Landmark observation',p=>has(p,/^native_waink_landmarks$|^native_waink_curiosities$|^native_waink_sculptures$/),3,['photo'],ground,null,p=>`Visit ${p.name} and document one distinctive detail with the in-game camera if available.`),
  'collect':A('collect','Discovery',collectible,4,['walk'],ground,null,p=>`Find ${p.name} at its mapped coordinates. Collect or inspect the actual item if it is present and accessible.`,true),
  'leisure':A('leisure','Leisure activity',p=>has(p,/^native_(minigolf_venues|golf_courses|world_arcade_machines|world_basketball_hoops|world_pool_tables|meditations)$/),6,['leisure'],ground,null,p=>`Visit ${p.name}. Attempt one available leisure activity or report that the venue is unavailable.`,true),
  'service':A('service','Vehicle service',exact('gas_stations','native_region_car_washes','native_region_electric_chargers'),3,['drive'],['drive'],null,p=>`Stop at ${p.name}. Check that this service is appropriate for the current vehicle before using it.`,true),
  'wanted-service':A('wanted-service',"Pay ’n’ Spray",exact('native_pay_n_spray'),3,['drive','wanted'],['drive'],null,p=>`Only while the game HUD shows a wanted level, visit ${p.name} if the game permits access and its service can help. Skip if the wanted level is already gone or access is blocked.`,true),
  'jump':A('jump','Stunt jump',exact('native_stunt_jumps'),5,['stunt','drive'],['drive'],null,p=>`Complete the in-game stunt jump at ${p.name} in the assigned road vehicle. Mark complete only after the game confirms the stunt; if unavailable or incompatible, request a recovery.`,true),
  'bridge':A('bridge','Under-bridge flight stunt',exact('native_under_bridges'),5,['fly','stunt'],['air'],null,p=>`Fly to ${p.name} and complete the native under-the-bridge flight stunt, using an aircraft that meets the game's requirements. Mark complete after the in-game stunt is successful; request recovery if it is unavailable.`,true),
  'knife':A('knife','Knife-flight stunt',exact('native_knife_flights'),5,['fly','stunt'],['air'],null,p=>`Fly to ${p.name} and complete its native knife-flight stunt using an eligible aircraft. Mark complete only after the game confirms the stunt; report an unavailable challenge instead.`,true),
  'basejump':A('basejump','BASE jump stunt',exact('native_base_jumps'),6,['stunt'],ground,null,p=>`Reach the BASE jump stunt at ${p.name} with a suitable in-game parachute. Complete the native BASE jump and mark it only when the game confirms success.`,true),
  'race':A('race','Race venue',p=>has(p,/^native_racing_venue_/),7,['drive','racing'],['drive'],null,p=>`Reach ${p.name} and enter an available event with an eligible vehicle. The race may require a different class than your road car.`,true),
  'fish':A('fish','Fishing spot',exact('native_fishing_hotspots'),6,['fish'],['water'],null,p=>`Visit the mapped fishing spot ${p.name} if accessible by water. Attempt an available catch with the correct in-game gear.`,true),
  'water-view':A('water-view','Water observation',exact('native_fishing_hotspots'),3,['boat','photo'],['water'],null,p=>`Travel toward ${p.name} by boat if the channel is navigable. Observe or photograph the surroundings.`,true),
  'store':A('store','Convenience-store robbery',exact('native_region_convenience_stores'),5,['robbery','wanted'],['drive','walk'],null,p=>`Rob the convenience store at ${p.name} in GTA VI if its native store-robbery activity is unlocked. Mark complete only after the in-game robbery succeeds; if unavailable, request a replacement.`,true),
  'bank':A('bank','Bank robbery',(p,s)=>cat(p)==='native_region_banks'||(s.chapter>=4&&cat(p)==='big_banks'),8,['robbery','wanted'],['drive'],null,p=>`Complete the in-game bank robbery at ${p.name} if that bank's native robbery activity is unlocked. Mark complete after the robbery succeeds; if the bank cannot be robbed in your save, request a replacement.`,true),
  'payday':hit('payday','Payday lender robbery',['native_region_payday_loans'],6),
  'jewelry':hit('jewelry','Jewelry store robbery',['native_low_end_jewelry_stores','native_high_end_jewelry_stores','native_jewelry_stores_unclassified'],7),
  'pawn':hit('pawn','Pawn shop robbery',['native_region_pawn_shops'],6),
  'liquor':hit('liquor','Liquor store robbery',['native_region_liquor_stores'],5),
  'restaurant-hit':hit('restaurant-hit','Optional restaurant robbery',['native_region_fast_food','native_region_cafes_takeout'],4,true),
  'clothing-hit':hit('clothing-hit','Optional clothing store robbery',['native_classified_casual_street','native_classified_sportswear','native_classified_footwear','native_classified_souvenir_swimwear','native_region_souvenir_swimwear','native_region_thrift','native_region_formal'],4,true),
  'return-vehicle':A('return-vehicle','Vehicle return',exact('gas_stations','native_region_car_washes','garages','native_mod_shops'),3,['drive'],['drive'],null,p=>`Return the assigned vehicle to the designated area at ${p.name}. Park in an accessible space, exit the vehicle, and leave it there to complete the run.`,true),
  'finish':A('finish','Public finish',publicPlace,2,['walk'],ground,null,p=>`Finish at the public area near ${p.name}. Record the result and end the assignment.`),
};
export const COMPOSITION_PROFILES={'routine':'Ordinary day','delivery':'Working shift','explore':'Exploration & discoveries','road':'Road stunts','flight':'Aviation challenges','water':'Water expedition','pressure':'High-stakes getaway'};
const profileModes={routine:'everyday',delivery:'everyday',explore:'discovery',road:'action',flight:'action',water:'discovery',pressure:'intense'};
const caps=new Map(CAPABILITIES.map(c=>[c.id,c]));
const pick=(a,r)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
const shuffle=(a,r)=>{const out=[...a];for(let i=out.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
const range=(a,b,r)=>a+Math.floor(r()*(b-a+1));
export function available(p,s,context={}){return accessAllows(p,s,context)&&!!p.name&&!/^this native was added by a community member[.!]?$/i.test(p.name.trim())&&projectPoint(p)&&isAligned(p)&&(!p.metadata?.missable)&&(p.metadata?.minChapter||1)<=s.chapter&&p.metadata?.edition!=='ultimate'&&(s.region==='All Leonida'||p.region===s.region);}
export const STUNT_IDS=new Set(['jump','bridge','knife','basejump']);
export function stuntPreparation(stage,prior=[]){
  const id=stage.activityId,p=stage.point.name,vehicle=prior.filter(st=>['car','van','plane'].includes(st.activityId)).at(-1)?.point.name;
  const checks=id==='jump'?[['vehicle',`Bring the ${vehicle||'assigned road vehicle'} in usable condition; verify the jump accepts it.`],['approach',`Inspect the launch ramp and landing area at ${p}; confirm a usable run-up and the in-game requirement.`]]:id==='bridge'?[['aircraft',`Use the ${vehicle||'assigned aircraft'} if eligible; take off and confirm controllability.`],['approach',`Identify the marked bridge and verify an unobstructed in-game approach and sufficient clearance.`]]:id==='knife'?[['aircraft',`Use the ${vehicle||'assigned aircraft'} if eligible; verify it can perform a controlled knife-edge roll in-game.`],['approach',`Locate the marked flight gap and check the actual in-game stunt conditions and clearance.`]]:id==='basejump'?[['gear','Equip a usable parachute before climbing or accessing the launch point.'],['approach',`Reach the actual launch point at ${p}; verify the required landing area and available BASE jump challenge.`]]:[];
  if(stage.requireSecondary){
    const g=locationDetails(stage.point).stunt;
    if(g?.vehicleModel)checks.push(['required-model',`Verify the acquired vehicle is a ${g.vehicleModel}.`]);
    if(g?.ownership==='stolen')checks.push(['ownership','Confirm this is the stolen vehicle required by the in-game challenge.']);
    if(g?.partner)checks.push(['partner','Verify your partner is riding in the vehicle; use the unlocked in-game partner feature.']);
    if(g?.wanted)checks.push(['wanted',`Verify the in-game HUD shows exactly ${g.wanted} wanted stars before attempting the stunt.`]);
    if(g?.landing)checks.push(['landing',`Identify the required landing target: ${g.landing}.`]);
  }
  return checks.map(([key,label])=>({id:key,label,done:false}));
}
export function stageStep(stage,s,prior=[]){
 const d=locationDetails(stage.point),stunt=STUNT_IDS.has(stage.activityId),secondary=stage.requireSecondary&&d.stunt;
 let label=ACTIVITIES[stage.activityId].describe(stage.point,s);
 if(secondary)label+=` Secondary challenge required: ${secondary.label} Mark complete only when the game confirms that condition too.`;
 if(stage.activityId==='collect'&&d.hints.length)label+=' Search hint: '+d.hints[0].text;
 return {id:stage.id,stageId:stage.id,pointId:stage.point.id,label,done:false,...(stunt?{preparation:stuntPreparation(stage,prior),secondaryDetails:d.secondary,requireSecondary:!!secondary}:{}),...(d.hints.length?{locationHints:d.hints}:{})};
}
const gearFor={basejump:['gearParachute'],fish:['gearFishing'],...Object.fromEntries([...ROBBERY_ACTIVITIES].map(id=>[id,['gearFirearm']]))};
export function permitted(a,s){return (gearFor[a.id]||[]).every(k=>s[k]!=='missing')&&a.requirements.every(id=>caps.has(id)&&caps.get(id).minChapter<=s.chapter);}
const speed={walk:155,bike:370,drive:800,transit:430,air:1550,water:850};
const limit={walk:16,bike:40,drive:110,transit:35,air:180,water:90};
const minDistance={walk:.6,bike:1.3,drive:1.5,transit:1.2,air:4,water:2};
export const distance=(a,b)=>{let u=projectPoint(a),v=projectPoint(b);return u&&v?Math.hypot(u[0]-v[0],u[1]-v[1]):Infinity;};
function allowedTransport(profile,preference,r){const opts={routine:['walk','bike','drive','transit'],delivery:['drive'],explore:['walk','bike','drive','transit'],road:['drive'],flight:['air'],water:['water'],pressure:['drive','air']}[profile];return preference==='any'?pick(opts,r):opts.includes(preference)?preference:null;}
const pickupFor=t=>({walk:null,bike:'bike',drive:'car',transit:'bus',air:'plane',water:'boat'})[t];
function chooseStunt(s,r){return s.flightStunt==='bridge'?'bridge':s.flightStunt==='knife'?'knife':pick(['bridge','knife'],r);}
// Grammar: slots are drawn from compatible activity families, not fixed mission
// text. Count includes pickup(s) and deliberately excludes synthetic steps.
function grammar(profile,t,count,s,r){
  const pickup=pickupFor(t),seq=[];
  if(profile==='pressure'){
    if(s.chapter<3||count<3)return null;
    const selected=Object.hasOwn(CRIME_TARGETS,s.crimeTarget)&&s.crimeTarget!=='random'?s.crimeTarget:null;
    const countHits=count-(t==='air'?3:2);if(countHits<1)return null;
    seq.push('car');for(let i=0;i<countHits;i++){const family=i===0?['bank','store','store','payday','pawn','jewelry','liquor']:['store','store','payday','pawn','jewelry','liquor'];seq.push(selected||(t==='air'?'store':pick(family,r)));}
    if(t==='air')seq.push('plane',chooseStunt(s,r));else seq.push('jump');return seq;
  }
  if(profile==='delivery'){if(count<3)return null;seq.push('van');while(seq.length<count-1)seq.push('delivery');seq.push('return-vehicle');return seq;}
  if(pickup)seq.push(pickup);
  if(profile==='road'){while(seq.length<count)seq.push('jump');return seq;}
  if(profile==='flight'){while(seq.length<count)seq.push(chooseStunt(s,r));return seq;}
  if(profile==='water'){seq.push('fish');while(seq.length<count)seq.push(pick(['fish','water-view'],r));return seq;}
  const family=profile==='routine'?['coffee','shop','leisure','photo']:['photo','collect','collect','basejump','leisure','coffee'];
  if(profile==='explore')seq.push(pick(['collect','photo'],r));
  while(seq.length<count){const last=seq.length===count-1;seq.push(pick(profile==='routine'&&last?[...family,'finish']:family,r));}return seq;
}
export function travelLeg(from,to,mode,graph){
  const d=distance(from,to),directional=mode==='air'||mode==='water';if(!Number.isFinite(d))return null;
  if(d>limit[mode])return null;
  if(directional)return {status:mode,minutes:d*32/speed[mode],lengthGameUnits:Math.round(d*32)};
  const route=routeBetween(graph,projectPoint(from),projectPoint(to),{mode:mode==='walk'||mode==='bike'?'walk':'drive',maxSnap:mode==='walk'?4:7});
  if(route.status!=='routed')return {status:'unrouted',minutes:d*32/speed[mode]*2,lengthGameUnits:Math.round(d*32)};
  const units=route.lengthGameUnits+Math.round((route.snapDistances?.reduce((a,b)=>a+b,0)||0)*32);
  // Reject very circuitous routes rather than mixing geographically close islands.
  if(units>Math.max(d*32*3.2,320))return null;
  return {status:'routed',minutes:units/speed[mode]+(mode==='transit'?1.5:0),lengthGameUnits:units};
}
export const routeOk=(leg,s)=>leg&&(leg.status!=='unrouted'||s.routePolicy==='relaxed');
export const waypoint=(p,i,mode,activity)=>{const details=locationDetails(p);return {id:p.id,name:p.name,region:p.region,type:p.type,order:i+1,x:p.x,y:p.y,source:p.source,coordinateSpace:p.coordinateSpace,rawCategory:p.rawCategory,legMode:mode,activity,...(hasLocationDetails(details)?{locationDetails:details}:{})};};
export const orderByNear=(pool,prev,mode,recent,s,r)=>{
  const list=prev?pool.map(p=>({p,d:distance(p,prev)})).filter(x=>x.d>=minDistance[mode]&&x.d<=limit[mode]).sort((a,b)=>(a.d+(s.avoidRecent&&recent.has(a.p.id)?12:0))-(b.d+(s.avoidRecent&&recent.has(b.p.id)?12:0))).slice(0,36).map(x=>x.p):pool;
  if(!list.length)return [];
  if(!prev){const fresh=s.avoidRecent?list.filter(p=>!recent.has(p.id)):list;const use=fresh.length?fresh:list;return Array.from({length:Math.min(8,use.length)},()=>pick(use,r)).filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i);}
  return shuffle(list.slice(0,12),r).concat(list.slice(12,24));
};
function bindSequence(seq,s,pools,context,r,profile,availablePoints){
  let current='walk',prev=context.origin||null,spent=0;
  const finalPool=STUNT_IDS.has(seq.at(-1))&&['car','plane'].includes(seq[0])?pools.get(seq.at(-1))||[]:[];
  const guideMode=seq.at(-1)==='jump'&&seq[0]==='car'&&['road','pressure'].includes(profile)?(s.stuntSecondary||'prefer'):'off';
  const guided=guideMode==='off'?[]:finalPool.filter(p=>canPlanSecondary(p,s,profile)).filter(p=>{
    const g=locationDetails(p).stunt;
    return !g.vehicleModel||availablePoints.some(v=>isCar(v,{...s,requiredStuntModel:g.vehicleModel})&&distance(v,p)<85);
  });
  // In prefer mode keep variety; in required mode fail honestly if nothing fits.
  if(guideMode==='required'&&!guided.length)return null;
  const useGuide=guided.length&&(guideMode==='required'||r()<.7);
  const finale=finalPool.length?pick(useGuide?guided:finalPool,r):null;
  const guide=useGuide?locationDetails(finale).stunt:null;
  if(guide){
    s={...s,...(guide.vehicleModel?{requiredStuntModel:guide.vehicleModel,strictVehicle:true}:{}),...(guide.ownership==='stolen'?{requiredStuntStolen:true}:{}),...(guide.partner?{crew:'partner'}:{}),...(guide.wanted?{requiredStuntWanted:guide.wanted}:{})};
    // A stolen-vehicle objective cannot also demand never breaking the law.
    if(guide.ownership==='stolen'&&s.drivingRule==='random')s.drivingRule='none';
    if(guide.vehicleModel){pools=new Map(pools);pools.set('car',availablePoints.filter(p=>isCar(p,s)));}
  }
  const used=new Set(prev?[prev.id]:[]),stages=[],recent=new Set(context.recentIds||[]);
  for(let i=0;i<seq.length;i++){
    const a=ACTIVITIES[seq[i]];if(!a||!permitted(a,s)||!a.allowed.includes(current))return null;
    // Approach a vehicle pickup using an available road route if a remote start
    // was selected. Do not imply the vehicle has already been acquired.
    const legMode=i===0&&prev&&['car','van','plane','boat'].includes(a.id)?'drive':current;
    const pool=(finale&&i===seq.length-1?[finale]:(pools.get(a.id)||[])).filter(p=>a.id!=='boat'||(pools.get('fish')||[]).filter(f=>distance(p,f)<55).length>=Math.min(seq.length-1,2)).filter(p=>!used.has(p.id)&&!stages.some(st=>distance(p,st.point)<.55));const scoped=finale&&i<seq.length-1?pool.filter(p=>p.id!==finale.id&&distance(p,finale)<(seq.includes('plane')?160:85)):pool;
    const ranked=finale&&!prev?scoped.slice().sort((a,b)=>distance(a,finale)-distance(b,finale)).slice(0,85):scoped;
    const candidates=orderByNear(ranked,prev,legMode,recent,s,r);if(a.id==='plane'){const verified=ranked.filter(p=>spawnAccess(p,context.spawnAccess).state==='verified');candidates.unshift(...orderByNear(verified,prev,legMode,recent,s,r).filter(p=>!candidates.includes(p)));candidates.sort((a,b)=>Number(spawnAccess(b,context.spawnAccess).state==='verified')-Number(spawnAccess(a,context.spawnAccess).state==='verified'));}let chosen=null;
    for(const p of candidates){const leg=prev?travelLeg(prev,p,legMode,context.graph):null;if(prev&&!routeOk(leg,s))continue;const eta=spent+(leg?.minutes||0)+a.minutes;const reserve=seq.slice(i+1).reduce((n,k)=>n+ACTIVITIES[k].minutes+.5,0);if(eta+reserve>s.duration)continue;chosen={p,leg,eta};break;}
    if(!chosen)return null;
    const {p,leg,eta}=chosen;stages.push({id:`stage-${i+1}`,activityId:a.id,phase:a.label,point:waypoint(p,i,legMode,a.id),input:current,output:a.output||current,leg,minutes:a.minutes,conditional:a.conditional,...(guide&&i===seq.length-1?{requireSecondary:true}:{}),gear:(gearFor[a.id]||[]).map(k=>({id:k,status:s[k]||'unknown'}))});used.add(p.id);current=a.output||current;prev=p;spent=eta;
  }
  return {stages,spent,settings:s};
}
function weightedProfiles(s,r,context={}){const ids=Object.keys(COMPOSITION_PROFILES).filter(k=>(s.composition==='random'||!s.composition||s.composition===k)&&(s.mode==='mixed'||s.mode===profileModes[k])&&(k!=='pressure'||s.chapter>=3));if(!ids.length)return [];
  const history=context.recentMissions||[];const w=k=>s.avoidRecent&&s.composition==='random'?1/(1+history.slice(0,8).filter(m=>m.profile===k).length*.9):1;let n=r()*ids.reduce((v,k)=>v+w(k),0);const first=ids.find(k=>(n-=w(k))<=0)||ids.at(-1);return [first,...shuffle(ids.filter(k=>k!==first),r)];}
function makeMission(s,profile,t,bound,r,context){
  s=bound.settings||s;
  const {stages,spent}=bound,mode=profileModes[profile];const requirements=[...new Set(stages.flatMap(st=>ACTIVITIES[st.activityId].requirements))];let crew=s.crew==='partner'?'With partner':s.crew==='solo'?'Solo':s.chapter>=2&&r()<.4?'With partner':'Solo';if(s.chapter<2)crew='Solo';if(crew==='With partner')requirements.push('duo');
  const routes=stages.map(st=>st.leg).filter(Boolean),conditional=stages.filter(st=>st.conditional).length;
  const titles={routine:['A Day in Leonida','The Little Things','Off the Clock'],delivery:['On the Clock','The Local Round','Clock In, Clock Out'],explore:['Hidden in Plain Sight','Leonida Field Notes','Beyond the Familiar'],road:['Beyond the Pavement','Road to the Limit','The Stunt Circuit'],flight:['The Airborne Circuit','Above Leonida','Wings Over Leonida'],water:['Waterline','Beyond the Shore','The Fishing Circuit'],pressure:['The Last Exit','Risk & Reward','The Long Way Out']};
  const conditionOptions=profile==='pressure'?['none','timed','careful']:t==='air'||t==='water'?['none','timed','careful']:['none','timed','careful','lawful','low-profile'];const rule=s.drivingRule==='random'?pick(conditionOptions,r):s.drivingRule||'none';if(!conditionOptions.includes(rule))return {error:'The selected optional condition conflicts with this mission profile or transport.'};const conditions={none:null,timed:'Finish before the companion timer expires.',careful:'Finish without causing new damage to the assigned vehicle.',lawful:'Obey traffic signals, road rules and use legal parking throughout.', 'low-profile':'Do not acquire a wanted level at any point.'};const conditionIds=rule==='none'?[]:[rule];
  const equipment=[...new Set(stages.map(st=>({car:st.point.name,van:st.point.name,bike:st.point.name,plane:st.point.name,boat:st.point.name,basejump:'In-game parachute (verify access)',fish:'In-game fishing gear (verify access)',bank:'Equipment required by the unlocked bank objective',store:'Equipment required by the unlocked store objective'})[st.activityId]||(ROBBERY_ACTIVITIES.has(st.activityId)?'Equipment required by the native business robbery':null)).filter(Boolean))];
  const timeRule={morning:'Begin between 06:00 and 10:00 in-game.',day:'Begin during daylight hours.',night:'Begin after dark.'}[s.timeWindow];
  const steps=stages.map((st,i)=>stageStep(st,s,stages.slice(0,i)));
  if(stages.at(-1)?.requireSecondary&&s.requiredStuntWanted)for(const st of stages.filter(st=>ROBBERY_ACTIVITIES.has(st.activityId))){const step=steps.find(x=>x.id===st.id);step.label+=` The getaway stunt requires exactly ${s.requiredStuntWanted} wanted stars; verify the HUD before the final stunt.`;}
  if(profile==='pressure')steps.push({id:'debrief',label:'After the native challenge, clear any active in-game wanted status and record the actual result.',done:false});
  return {id:`mission-${Date.now()}-${Math.floor(r()*1e9)}`,templateId:`compose-${profile}`,engine:'composition-v1',profile,mode,title:pick(titles[profile],r),description:STUNT_IDS.has(stages.at(-1).activityId)?`Prepare for the ${stages.at(-1).phase.toLowerCase()} at ${stages.at(-1).point.name}. Acquire the needed transport, verify the requirements, and complete the native stunt.`:`${COMPOSITION_PROFILES[profile]} · ${stages.length} mapped objectives. Follow the route and complete the actual activities.`,createdAt:new Date().toISOString(),duration:s.duration,settings:s,crew,timeRequirement:s.timeWindow||'any',conditionIds,equipment,completionCriteria:['Complete every actual mapped objective in order.','Resolve accepted gameplay complications.',...(profile==='delivery'?['Park and exit at each delivery stop; return and exit the assigned vehicle at the final designated location.']:[]),...(profile==='pressure'?['Clear any active in-game wanted level at the final debrief.']:[]),...(conditions[rule]?[conditions[rule]]:[])],failureCriteria:['End the assignment if a required native activity or vehicle cannot be accessed and no compatible replacement is available.','An accepted condition or complication that is broken must be recorded as failed.',...(rule==='timed'?['The mission fails if the real-time assignment timer reaches zero before completion.']:[])],variables:[['Profile',COMPOSITION_PROFILES[profile]],['Main travel',({walk:'On foot',bike:'Bicycle',drive:'Road vehicle',transit:'Public transport',air:'Fixed-wing aircraft',water:'Boat'})[t]],['Team',crew],['Time of day',({any:'Any time',morning:'Morning (06:00–10:00)',day:'Daylight',night:'Night only'})[s.timeWindow||'any']],['Stops',String(stages.length)]],locations:stages.map(st=>st.point),stages,steps,requirements,originId:context.origin?.id||null,feasibility:{estimateMinutes:Math.ceil(spent),roadLegs:routes.filter(x=>x.status==='routed').length,directionalLegs:routes.filter(x=>x.status==='air'||x.status==='water').length,unroutedLegs:routes.filter(x=>x.status==='unrouted').length,conditionalObjectives:conditional,policy:s.routePolicy},constraints:['Use the actual game and available equipment; no forced spawns or fast travel.',...(profile==='delivery'?['No cargo transfer, imaginary payment, or fictional inventory required. Keep the assigned work vehicle for the whole route.']:[]),...(t==='transit'?['Public transport and walking only; route is a road corridor, not a timetable.']:[]),...(t==='air'||t==='water'?['Air/water legs show direction only, not verified clearance or navigable channels.']:[]),...(crew==='With partner'?['Partner participation is conditional; if the vehicle cannot carry a partner, travel solo.']:[]),...(timeRule?[timeRule]:[]),...(conditions[rule]?[conditions[rule]]:[])],routeHint:'Ground legs are checked against the community road graph. Travel/activity times are planning estimates only; marker availability and native unlocks remain conditional.',complications:[],status:'planned',xp:Math.round(25+stages.length*12+difficultyFor(s).severity*.4),replaced:[]};
}
export function composeMission(points,s,r=Math.random,context={}){
  if(s.routePolicy==='strict'&&!context.graph?.nodes?.length)return {error:'The compositional engine needs the bundled connected road graph. Restore the native map or choose relaxed routing.'};
  if(s.crew==='partner'&&s.chapter<2)return {error:'Partner play requires Chapter 2 or later and its actual in-game unlock.'};
  const availablePoints=points.filter(p=>available(p,s,context));const pools=new Map(Object.values(ACTIVITIES).map(a=>[a.id,availablePoints.filter(p=>a.match(p,s))]));
  if(s.aircraftAccess==='verified'&&(s.composition==='flight'||s.transport==='air'||context.fixedSequence?.includes('plane'))&&!pools.get('plane')?.length)return {error:'No player-verified eligible aircraft in this region. Confirm a usable aircraft spawn in the Atlas, or allow untested aircraft in Mission settings.'};
  const profiles=weightedProfiles(s,r,context);if(!profiles.length)return {error:'The selected composition style conflicts with the experience or story chapter.'};
  const requested=Number(s.stageCount)||0;const difficulty=difficultyFor(s);const max=Math.min(requested?6:difficulty.maxStops,Math.max(2,Math.floor(s.duration/6)));
  if(requested>max+1)return {error:'The requested number of stops does not fit this session budget. Choose fewer stops or a longer session.'};
  for(const profile of profiles){
    for(let attempt=0;attempt<20;attempt++){
      const t=allowedTransport(profile,s.transport||'any',r);if(!t)break;
      const minimum=profile==='pressure'?(t==='air'?4:3):['delivery','flight','water','road'].includes(profile)?3:2;
      const count=requested||range(Math.min(Math.max(minimum,difficulty.minStops),Math.max(minimum,max)),Math.max(minimum,max),r);if(count<minimum||count>6)continue;
      const seq=context.fixedSequence||grammar(profile,t,count,s,r);if(!seq||seq.some(id=>!pools.get(id)?.length||!permitted(ACTIVITIES[id],s)))continue;
      if(!context.fixedSequence&&s.avoidRecent&&attempt<9&&(context.recentMissions||[]).slice(0,5).some(m=>m.stages?.map(st=>st.activityId).join('|')===seq.join('|')))continue;
      const bound=bindSequence(seq,s,pools,context,r,profile,availablePoints);if(bound){const mission=makeMission(s,profile,t,bound,r,context);if(mission.error)return mission;const audit=validateCompatibility(mission,points,context);if(audit.passed){mission.compatibility=audit;mission.difficultyRating=rateMission(mission);mission.branches=[];return mission;}}
    }
  }
  return {error:'No compatible, budgeted route could be assembled. Try more time, fewer stops, another travel mode, a broader region, or relaxed routing. Found-location exclusions were honored.'};
}
// A replacement is deliberately the same activity, preserving its transport
// transition and all completed work. Validate both adjacent legs and the budget.
export function replaceStage(mission,points,context={},r=Math.random){
  if(mission.engine!=='composition-v1'||mission.status!=='active')return {error:'Only active composed stages can be replaced.'};
  const s=mission.settings,idx=mission.stages.findIndex(st=>!mission.steps.find(step=>step.id===st.id)?.done);if(idx<0)return {error:'No pending mapped stage remains.'};
  const st=mission.stages[idx],a=ACTIVITIES[st.activityId],prev=idx?mission.stages[idx-1].point:context.origin||null,next=mission.stages[idx+1];const excluded=new Set([...mission.locations.map(p=>p.id),...(mission.replaced||[]).map(x=>x.oldId),...(s.excludeFound?context.foundIds||[]:[])]);
  if(mission.complications.some(e=>['accepted','offered'].includes(e.status)&&(e.insertBefore===idx||e.targetStageId===st.id)))return {error:'A detour was accepted for this stage. Finish it and the target, or end the assignment; changing this destination would invalidate that detour.'};
  const pool=points.filter(p=>available(p,s,context)&&a.match(p,s)&&!excluded.has(p.id)&&(!st.requireSecondary||secondaryFitsBound(locationDetails(p).stunt,mission,mission.stages.slice(0,idx))));
  for(const p of orderByNear(pool,prev||st.point,st.point.legMode,new Set(),s,r)){
    const inLeg=prev?travelLeg(prev,p,st.point.legMode,context.graph):null,outLeg=next?travelLeg(p,next.point,next.point.legMode,context.graph):null;
    if(prev&&!routeOk(inLeg,s)||next&&!routeOk(outLeg,s))continue;
    const mins=mission.stages.reduce((n,x,i)=>n+x.minutes+(i===idx?(inLeg?.minutes||0):i===idx+1?(outLeg?.minutes||0):(x.leg?.minutes||0)),0)+mission.complications.filter(e=>e.status==='accepted').reduce((n,e)=>n+(e.addedMinutes||0),0);
    if(mins>s.duration)continue;
    const old=st.point;st.point=waypoint(p,idx,old.legMode,a.id);st.leg=inLeg;if(next)next.leg=outLeg;mission.locations[idx]=st.point;const step=mission.steps.find(x=>x.id===st.id);Object.assign(step,stageStep(st,s,mission.stages.slice(0,idx)));mission.replaced??=[];mission.replaced.push({oldId:old.id,oldName:old.name,newId:p.id,newName:p.name,stageId:st.id,at:Date.now()});refreshFeasibility(mission);return {oldName:old.name,newName:p.name};
  }
  return {error:'No compatible replacement fits the same activity, road connections and time budget. Keep the original, or end the assignment as unavailable.'};
}
export function refreshFeasibility(m){if(!m.stages)return;const finale=m.stages.at(-1);if(STUNT_IDS.has(finale.activityId))m.description=`Prepare for the ${finale.phase.toLowerCase()} at ${finale.point.name}. Acquire the needed transport, verify the requirements, and complete the native stunt.`;const legs=m.stages.map(x=>x.leg).filter(Boolean);const detours=m.complications.filter(e=>e.status==='accepted');m.feasibility={...m.feasibility,estimateMinutes:Math.ceil(m.stages.reduce((n,x)=>n+x.minutes+(x.leg?.minutes||0),0)+detours.reduce((n,x)=>n+(x.addedMinutes||0),0)),roadLegs:legs.filter(x=>x.status==='routed').length+detours.reduce((n,x)=>n+(x.roadLegDelta||0),0),directionalLegs:legs.filter(x=>['air','water'].includes(x.status)).length+detours.reduce((n,x)=>n+(x.directionalLegDelta||0),0),unroutedLegs:legs.filter(x=>x.status==='unrouted').length+detours.reduce((n,x)=>n+(x.unroutedLegDelta||0),0)};}
const DETOURS={wanted:{label:'Pay ’n’ Spray opportunity',activity:'wanted-service',text:'You reported a current wanted level. Consider this only if the pursuit is still active and the in-game service is available; skip if already clear. The app cannot verify whether it removes wanted status.'},coffee:{label:'Take a break',activity:'coffee',text:'A short rest stop is available nearby. Take it if you want a quieter side objective.'},photo:{label:'Unexpected discovery',activity:'photo',text:'A nearby landmark offers an optional photo stop.'},service:{label:'Vehicle service opportunity',activity:'service',text:'A mapped service stop could help with the vehicle issue. Confirm the correct service in-game.'}};
export function offerDetour(mission,points,trigger,context={},r=Math.random,now=Date.now()){
  if(mission.engine!=='composition-v1'||mission.status!=='active'||mission.settings.useComplications===false||mission.complications.some(e=>!e.done))return null;
  const s=mission.settings,cap=difficultyFor(s).maxEvents;if(mission.complications.length>=cap)return null;
  const last=mission.complications.at(-1);if(trigger==='checkpoint'&&(last&&now-last.at<90000||r()>difficultyFor(s).complicationChance))return null;
  let idx=mission.stages.findIndex(st=>!mission.steps.find(x=>x.id===st.id)?.done);if(idx===-1&&trigger==='wanted'&&mission.steps.some(x=>x.id==='debrief'&&!x.done))idx=mission.stages.length;
  if(idx<=0||mission.complications.some(e=>e.status==='accepted'&&e.insertBefore===idx))return null;
  const prev=mission.stages[idx-1],next=mission.stages[idx],mode=next?.point.legMode||prev.output;if(!ground.includes(mode))return null;
  const stuntAhead=mission.stages.slice(idx).some(st=>STUNT_IDS.has(st.activityId));
  const keys=trigger==='wanted'&&mode==='drive'&&prev.output==='drive'&&!mission.conditionIds?.some(c=>['low-profile','lawful'].includes(c))?['wanted']:trigger==='vehicle'&&mode==='drive'?['service']:trigger==='checkpoint'&&!stuntAhead?shuffle(['photo','coffee',...(mode==='drive'?['service']:[])],r):[];
  const excluded=new Set([...mission.locations.map(p=>p.id),...mission.complications.map(e=>e.waypoint?.id),...(s.excludeFound?context.foundIds||[]:[])]);
  for(const key of keys){const d=DETOURS[key],a=ACTIVITIES[d.activity];if(!a.allowed.includes(mode)||!permitted(a,s))continue;
    const pool=points.filter(p=>available(p,s,context)&&a.match(p,s)&&!excluded.has(p.id)&&distance(p,prev.point)<12&&(!next||distance(p,next.point)<limit[mode]));
    for(const p of orderByNear(pool,prev.point,mode,new Set(),s,r).slice(0,10)){
      const l1=travelLeg(prev.point,p,mode,context.graph),l2=next?travelLeg(p,next.point,mode,context.graph):null;if(!routeOk(l1,s)||next&&!routeOk(l2,s))continue;
      const added=Math.max(1,a.minutes+l1.minutes+(l2?.minutes||0)-(next?.leg?.minutes||0));if((mission.feasibility?.estimateMinutes||0)+added>s.duration)continue;
      return {id:`detour-${key}-${now}`,title:d.label,text:`${a.describe(p,s)} ${d.text} Adds approximately ${Math.ceil(added)} planning minutes.`,at:now,done:false,optional:true,status:'offered',waypoint:waypoint(p,idx,mode,a.id),insertBefore:idx,addedMinutes:added,roadLegDelta:Number(l1.status==='routed')+Number(l2?.status==='routed')-Number(next?.leg?.status==='routed'),unroutedLegDelta:Number(l1.status==='unrouted')+Number(l2?.status==='unrouted')-Number(next?.leg?.status==='unrouted'),simulated:true};
    }
  }
  return null;
}
export function decideDetour(mission,id,accept){const e=mission?.complications.find(x=>x.id===id&&x.status==='offered');if(!e)return false;e.status=accept?'accepted':'declined';e.done=!accept;if(accept&&e.transportPatches){for(const patch of e.transportPatches){const st=mission.stages[patch.index];st.point.legMode=patch.mode;st.input=patch.input;st.output=patch.output;st.leg=patch.leg;mission.locations[patch.index]=st.point;}}refreshFeasibility(mission);return true;}

// Physical challenge catalog: the actual action or player-enforced control
// restriction is stated explicitly. Cheat effects are opt-in, never presumed.
export const PHYSICAL_EVENTS=[
  {id:'flat-tire',title:'Flat tire',min:20,road:true,damage:true,text:'If you have a usable in-game firearm, shoot out one tire on the current road vehicle. Reach the next waypoint without repairing or replacing that vehicle.'},
  {id:'double-blowout',title:'Double blowout',min:70,road:true,damage:true,text:'If you have a usable in-game firearm, shoot out two tires on the current road vehicle. Reach the next waypoint without repairing or replacing it.'},
  {id:'brake-failure',title:'Brake failure',min:45,road:true,lawConflict:true,text:'For the next driving leg, do not use the in-game brake or handbrake controls. End the restriction at the named waypoint.'},
  {id:'stuck-accelerator',title:'Stuck accelerator',min:55,road:true,lawConflict:true,text:'Keep the accelerator pressed whenever the game permits during the designated leg. Release it to stop the challenge or when required by a game interaction.'},
  {id:'reverse-only',title:'Transmission failure',min:65,road:true,lawConflict:true,short:true,text:'Drive the assigned vehicle exclusively in reverse for the next short mapped road leg. Normal driving resumes when you reach its waypoint.'},
  {id:'engine-damage',title:'Engine damage',min:60,road:true,damage:true,text:'Damage the current vehicle in GTA VI until the engine visibly smokes, if the model supports that state. Reach the next waypoint without repairing or replacing it.'},
  {id:'blackout',title:'Blackout',min:50,road:true,damage:true,night:true,text:'During this pre-briefed night mission, destroy the current vehicle headlights in-game. Complete the next leg without repairing or replacing the vehicle.'},
  {id:'intoxication',title:'Intoxication',min:55,road:true,lawConflict:true,cheat:'cheatDrunk',text:'If the Get Drunk cheat is unlocked and verified in your own GTA VI save, activate it (reported D-pad sequence: ↑ ← → ↑ ↑ ← → ↑ ← →). Complete the next leg while the game effect is active. If unsupported, decline the challenge.'},
  {id:'storm',title:'Unexpected storm',min:35,road:true,cheat:'cheatWeather',text:'If Cycle Weather is unlocked and supported in your GTA VI save, use it (reported D-pad sequence: ↓ → ↑ ↓ → ↑ →) until stormy weather appears. Complete the next leg in that weather. Decline if the weather state cannot be obtained.'},
  {id:'police-attention',title:'Police attention',min:65,heat:true,text:'Acquire at least a two-star in-game wanted level, or maintain it if already at that level, then complete the designated travel leg. Use the game HUD to verify it. Clear the wanted state before entering an objective that requires no active pursuit.'},
  {id:'police-escalation',title:'Police escalation',min:75,heat:true,reportedWanted:true,text:'Increase the existing in-game wanted level by one star, if the HUD permits it. Complete the designated leg with the escalated level, then clear it before an objective that requires no wanted level.'},
  {id:'equipment-loss',title:'Equipment loss',min:45,armed:true,text:'Equip an available melee weapon instead of your firearm for this segment. If the next native objective requires a different tool, end this restriction on arrival and use the actual required equipment.'},
];
function eventPending(m){const idx=m.stages.findIndex(st=>!m.steps.find(x=>x.id===st.id)?.done);return {idx,prev:idx>0?m.stages[idx-1]:idx<0?m.stages.at(-1):null,next:idx>=0?m.stages[idx]:null};}
function currentGroundVehicle(m,idx){const history=m.stages.slice(0,idx).filter(st=>['car','van'].includes(st.activityId));return history.at(-1)?.point||null;}
export function eligiblePhysicalEvents(m,trigger='checkpoint'){
  if(!m?.stages||m.status!=='active')return [];const {idx,prev,next}=eventPending(m);if(!prev||!next||idx<=0)return [];
  const s=m.settings,road=prev.output==='drive'&&next.point.legMode==='drive',c=new Set(m.conditionIds||[]),dist=next.leg?.lengthGameUnits||Infinity;
  return PHYSICAL_EVENTS.filter(e=>{
    if(m.complications.some(old=>old.kind===e.id))return false;
    if(trigger==='wanted'&&!e.reportedWanted)return false;if(trigger!=='wanted'&&e.reportedWanted)return false;
    if(trigger==='vehicle'&&!e.road)return false;
    if(trigger!=='wanted'&&difficultyFor(s).severity<e.min)return false;
    if(e.road&&!road||e.night&&m.timeRequirement!=='night'||e.damage&&c.has('careful')||e.lawConflict&&c.has('lawful')||e.heat&&(m.mode!=='intense'||c.has('low-profile')||c.has('lawful'))||e.short&&dist>500||e.cheat&&!s[e.cheat])return false;
    if(e.cheat==='cheatWeather'&&s.chapter<5)return false;
    if(e.id==='equipment-loss'&&s.gearMelee==='missing')return false;
    if(['flat-tire','double-blowout','blackout'].includes(e.id)&&s.gearFirearm==='missing')return false;
    if(e.armed&&!m.requirements.includes('robbery')&&!m.requirements.includes('gang'))return false;
    if(e.armed&&prev.output==='air')return false;
    if(STUNT_IDS.has(next.activityId)&&(e.damage||e.lawConflict||e.cheat))return false;
    if(e.damage&&m.stages.slice(idx).some(st=>st.activityId==='jump'))return false;
    // A pursuit challenge must not require a simultaneous native store/bank job.
    if(m.stages.slice(idx).some(st=>st.requireSecondary)&&(e.heat||e.lawConflict||e.damage||e.cheat))return false;
    if(e.heat&&(ROBBERY_ACTIVITIES.has(next.activityId)||['plane','boat'].includes(next.activityId)))return false;
    return true;
  });
}
function physicalOffer(m,e,next,now,extra={}){return {id:`physical-${e.id}-${now}`,kind:e.id,title:e.title,text:`${e.text}${next?` Destination: ${next.point.name}.`:''}`,at:now,done:false,optional:true,status:'offered',physical:true,targetStageId:next?.id||null,completion:'Perform the stated in-game action and satisfy the restriction through the designated leg.',failure:'If the restriction is broken or the effect is unavailable after acceptance, report the complication failed.',...extra};}
function mappedSwitch(m,points,context,r,now){
  const {idx,prev,next}=eventPending(m);if(m.stages.slice(Math.max(0,idx)).some(st=>STUNT_IDS.has(st.activityId)))return null;if(idx<=0||!prev||!next||prev.output!=='drive'||next.point.legMode!=='drive'||m.settings.strictVehicle||m.profile==='delivery'||m.conditionIds?.includes('careful'))return null;
  const s=m.settings,used=new Set([...m.locations.map(p=>p.id),...m.complications.map(e=>e.waypoint?.id),...(s.excludeFound?context.foundIds||[]:[])]),oldCar=currentGroundVehicle(m,idx);if(!oldCar)return null;
  const canBike=m.stages.slice(idx).every(st=>!ACTIVITIES[st.activityId].output&&ACTIVITIES[st.activityId].allowed.includes('bike'));
  const mayDowngrade=!m.complications.some(e=>e.kind==='vehicle-downgrade');const mayBike=canBike&&!m.complications.some(e=>e.kind==='transport-shortage');
  const candidates=shuffle([...(mayBike?['bike']:[]),...(mayDowngrade?['compact']:[])],r);
  for(const kind of candidates){const bike=kind==='bike';const pool=points.filter(p=>available(p,s,context)&&!used.has(p.id)&&distance(p,prev.point)<18&&(bike?ACTIVITIES.bike.match(p,s):model(p,/native_vehicle_cars_compact/)&&p.name!==oldCar.name));
    for(const p of orderByNear(pool,prev.point,'drive',new Set(),s,r).slice(0,10)){
      const pickupLeg=travelLeg(prev.point,p,'drive',context.graph);if(!routeOk(pickupLeg,s))continue;
      const mode=bike?'bike':'drive';let from=p,patches=[],ok=true,total=pickupLeg.minutes+2,original=0;
      for(let j=idx;j<(bike?m.stages.length:idx+1);j++){const st=m.stages[j],leg=travelLeg(from,st.point,mode,context.graph);if(!routeOk(leg,s)){ok=false;break;}patches.push({index:j,mode,leg,input:mode,output:ACTIVITIES[st.activityId].output||mode});total+=leg.minutes;original+=st.leg?.minutes||0;from=st.point;}
      if(!ok||m.feasibility.estimateMinutes+Math.max(0,total-original)>s.duration)continue;
      const id=bike?'transport-shortage':'vehicle-downgrade';const title=bike?'Transportation shortage':'Vehicle downgrade';const text=bike?`Reach the mapped ${p.name}, leave the current car, get on the bicycle and use it for the remaining compatible stops.`:`Reach the mapped ${p.name}, then switch to this compact car only if it is actually an inferior vehicle to your current model. Use it for the next leg; decline if the replacement is unavailable.`;
      return physicalOffer(m,{id,title,text},next,now,{waypoint:waypoint(p,idx,'drive',bike?'bike':'car'),insertBefore:idx,transportPatches:patches,addedMinutes:pickupLeg.minutes+2,roadLegDelta:Number(pickupLeg.status==='routed'),unroutedLegDelta:Number(pickupLeg.status==='unrouted'),completion:`Actually change to ${p.name} and reach ${next.point.name} with the new transportation.`});
    }
  }return null;
}
// Conservative coastline screening for optional boat escapes. A straight
// sampled corridor must remain almost entirely water; it is still not a
// navigable-channel or underwater-obstacle verification.
const landIndex=new WeakMap();
function ringContains(q,ring){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>q[1])!==(b[1]>q[1])&&q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
function onLand(q,geometry){let polygons=landIndex.get(geometry);if(!polygons){polygons=geometry.land.map(poly=>poly.rings.map(r=>({r,b:boundsOf(r)})));landIndex.set(geometry,polygons);}for(const rings of polygons){let inside=false;for(const {r,b} of rings){if(q[0]>=b.minX&&q[0]<=b.maxX&&q[1]>=b.minY&&q[1]<=b.maxY&&ringContains(q,r))inside=!inside;}if(inside)return true;}return false;}
export function waterCorridorFits(a,b,geometry){if(!geometry?.land?.length)return false;const p=projectPoint(a),q=projectPoint(b);if(!p||!q||distance(a,b)>65)return false;let dry=0;const samples=16;for(let i=1;i<samples;i++){const t=i/samples;if(onLand([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],geometry))dry++;}return dry<=1;}
function waterEscape(m,points,context,r,now){
  const {idx,prev,next}=eventPending(m);if(idx!==-1||next||prev?.output!=='drive'||m.profile!=='pressure'||m.steps.every(x=>x.done)||m.conditionIds?.includes('low-profile')||m.complications.some(e=>e.kind==='water-escape'))return null;
  const s=m.settings,excluded=new Set([...m.locations.map(p=>p.id),...(s.excludeFound?context.foundIds||[]:[])]),boats=points.filter(p=>available(p,s,context)&&ACTIVITIES.boat.match(p,s)&&!excluded.has(p.id)&&distance(p,prev.point)<18),fish=points.filter(p=>available(p,s,context)&&ACTIVITIES.fish.match(p,s)&&!excluded.has(p.id));
  for(const b of orderByNear(boats,prev.point,'drive',new Set(),s,r).slice(0,12)){
    const l=travelLeg(prev.point,b,'drive',context.graph);if(!routeOk(l,s)||l.status!=='routed'||l.lengthGameUnits>750)continue;
    for(const target of orderByNear(fish,b,'water',new Set(),s,r).slice(0,6)){const w=travelLeg(b,target,'water',context.graph),extra=l.minutes+(w?.minutes||0)+4;if(!w||!waterCorridorFits(b,target,context.geometry)||m.feasibility.estimateMinutes+extra>s.duration)continue;
      return physicalOffer(m,{id:'water-escape',title:'Water escape',text:`Reach the mapped ${b.name}, abandon the land vehicle and board the boat if available. Travel toward the ${target.name} water marker only through accessible in-game channels, then clear any wanted state. The water leg is directional, not a verified route.`},null,now,{waypoint:waypoint(b,m.locations.length,'drive','boat'),extraWaypoints:[waypoint(target,m.locations.length+1,'water','water-view')],insertBefore:m.locations.length,addedMinutes:extra,roadLegDelta:Number(l.status==='routed'),directionalLegDelta:1,unroutedLegDelta:Number(l.status==='unrouted'),completion:'Board the mapped boat and arrive at the water waypoint; verify the result in the game HUD.'});
    }
  }return null;
}
export function offerGameplayComplication(m,points,trigger='checkpoint',context={},r=Math.random,now=Date.now()){
  if(!m?.stages||m.status!=='active'||m.settings.useComplications===false||m.complications.some(e=>!e.done))return null;
  const s=m.settings,config=difficultyFor(s),cap=config.maxEvents;if(m.complications.length>=cap)return null;
  const last=m.complications.at(-1);if(trigger==='checkpoint'&&(last&&now-last.at<90000||r()>config.complicationChance))return null;
  if(!['checkpoint','wanted','vehicle'].includes(trigger))return null;
  if(config.severity>=65&&trigger==='checkpoint'){const water=waterEscape(m,points,context,r,now);if(water)return water;}
  if(config.severity>=55&&trigger!=='wanted'&&r()<.35){const mapped=mappedSwitch(m,points,context,r,now);if(mapped)return mapped;}
  const list=eligiblePhysicalEvents(m,trigger);if(!list.length)return null;const e=pick(list,r);return physicalOffer(m,e,eventPending(m).next,now);
}
export function canResolveEvent(m,e){return !e.physical||!e.targetStageId||!!m.steps.find(s=>s.id===e.targetStageId)?.done;}
export function isEventBlocking(m,e){return e.status==='offered'||!e.done&&(!e.physical||!e.targetStageId||canResolveEvent(m,e));}

/** Independent audit of the bound plan. A conditional unlock is not verified
 * just because its marker exists; no direct game instrumentation is available. */
export function validateCompatibility(mission,points,context={}){
  if(!mission?.stages)return {passed:false,errors:['No compositional stages.'],checks:[]};
  const s=mission.settings,availableById=new Map(points.map(p=>[p.id,p])),errors=[],conditional=[];let transport='walk';const visited=new Set();
  for(const [i,st] of mission.stages.entries()){for(const event of mission.complications||[]){if(event.status==='accepted'&&event.insertBefore===i&&event.kind==='transport-shortage')transport='bike';}const a=ACTIVITIES[st.activityId],p=availableById.get(st.point.id);if(!a||!p){errors.push(`${st.phase}: missing activity or marker`);continue;}
    if(!available(p,s,mission.steps?.some(step=>step.id===st.id&&step.done)?{spawnAccess:{[p.id]:'verified'}}:context)||!a.match(p,s))errors.push(`${st.phase}: marker, region or chapter mismatch`);
    if(!permitted(a,s))errors.push(`${st.phase}: capability or declared equipment unavailable`);
    if(!a.allowed.includes(transport)||st.input!==transport||st.output!==(a.output||transport))errors.push(`${st.phase}: inconsistent prior transport state`);
    transport=st.output;if(visited.has(p.id))errors.push(`${st.phase}: repeated waypoint`);visited.add(p.id);
    if(s.excludeFound&&context.foundIds?.includes(p.id))errors.push(`${st.phase}: excluded found location`);
    if(a.conditional)conditional.push(`${st.phase}: verify actual spawn, access or native unlock`);
    for(const key of gearFor[a.id]||[])if(s[key]!=='available')conditional.push(`${st.phase}: verify required equipment (${key.replace('gear','').toLowerCase()})`);
    if(st.requireSecondary&&!secondaryFitsBound(locationDetails(p).stunt,mission,mission.stages.slice(0,i)))errors.push(st.phase+': secondary challenge is incompatible with the acquired vehicle, crew or rules');
    if(st.leg&&s.routePolicy==='strict'&&!['routed','air','water'].includes(st.leg.status))errors.push(`${st.phase}: unverified ground approach`);
  }
  if(mission.feasibility.estimateMinutes>mission.duration)errors.push('Planning estimate exceeds session budget');
  const checks=[{name:'Native mechanic and chapter',status:errors.some(x=>/capability|marker/.test(x))?'fail':conditional.length?'conditional':'pass'},{name:'Equipment and previous objectives',status:errors.some(x=>/equipment|transport|repeated/.test(x))?'fail':conditional.length?'conditional':'pass'},{name:'Geographic and time feasibility',status:errors.some(x=>/approach|budget/.test(x))?'fail':mission.feasibility.directionalLegs||mission.feasibility.unroutedLegs?'conditional':'pass'},{name:'Discovery and mission filters',status:errors.some(x=>/excluded|region/.test(x))?'fail':'pass'}];
  return {passed:!errors.length,errors,conditional:[...new Set(conditional)],checks};
}
