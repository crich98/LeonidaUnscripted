import {difficultyFor} from './difficulty.js';
import {accessAllows,spawnAccess} from './spawn-access.js';
import {projectPoint} from './map-engine.js';
const rngPick=(a,r)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
const category=p=>p.metadata?.category||p.rawCategory||'';
const group=p=>p.metadata?.group||p.rawCategory||'';
const dist=(a,b)=>{const p=projectPoint(a),q=projectPoint(b);return p&&q?Math.hypot(p[0]-q[0],p[1]-q[1]):Infinity;};
const within=(a,pool,min,max)=>pool.filter(p=>p.id!==a.id&&dist(a,p)>=min&&dist(a,p)<=max).sort((p,q)=>dist(a,p)-dist(a,q));
const pickNear=(anchor,pool,min,max,rng,limit=30)=>{const candidates=within(anchor,pool,min,max).slice(0,limit);return candidates.length?rngPick(candidates,rng):null;};
const asWaypoint=(p,order,legMode)=>({id:p.id,name:p.name,region:p.region,type:p.type,order,x:p.x,y:p.y,source:p.source,coordinateSpace:p.coordinateSpace,rawCategory:p.rawCategory,legMode});
const crewChoice=(settings,rng)=>settings.crew==='partner'?'With partner':settings.crew==='solo'?'Solo':rng()<.5?'Solo':'With partner';
const available=(p,s)=>(p.metadata?.minChapter||1)<=s.chapter&&!p.metadata?.missable&&p.metadata?.edition!=='ultimate'&&(s.region==='All Leonida'||p.region===s.region);
const roadCar=p=>/native_vehicle_cars_/.test(group(p))&&/native_vehicle_model_/.test(category(p));
const plane=p=>/native_vehicle_planes/.test(group(p))&&/native_vehicle_model_/.test(category(p));
const vehicleMatches=(p,s)=>!s.vehicleClass||s.vehicleClass==='any'||(s.vehicleClass==='performance'?/sport|super|hyper|muscle/.test(group(p)):s.vehicleClass==='utility'?/suv|pickup|off_road/.test(group(p)):s.vehicleClass==='street'?/sedan|coupe|compact|classic|luxury/.test(group(p)):true);
const timeRule=s=>({morning:'Begin between 06:00 and 10:00 in-game.',day:'Begin during daylight hours.',night:'Begin after dark.',any:null})[s.timeWindow||'any'];
function assemble(settings,rng,{id,title,description,points,steps,constraints,requirements,crew,variables,mode='intense'}){
  return {id:`mission-${Date.now()}-${Math.floor(rng()*1e6)}`,templateId:id,title,description,mode,createdAt:new Date().toISOString(),duration:settings.duration,settings,locations:points.map((p,i)=>asWaypoint(p,i+1,p.legMode||'drive')),crew,variables,steps:steps.map((label,i)=>({id:`s${i}`,label,done:false})),constraints:[...constraints,...(timeRule(settings)?[timeRule(settings)]:[])],requirements,routeHint:'Check the in-game availability of each target. Colored ground paths follow the community road network; dashed flight legs indicate destination direction only.',complications:[],status:'planned',xp:Math.round(70+difficultyFor(settings).severity*.6)};
}
export function generateScenario(id,all,settings,rng=Math.random,context={}){
  if(settings.chapter<3)return {error:'This scenario requires at least Chapter 3 and its relevant in-game unlocks.'};
  if(settings.duration<30)return {error:'Choose a session budget of at least 30 minutes for this multi-stage scenario.'};
  const points=all.filter(p=>available(p,settings)&&accessAllows(p,settings,context)&&projectPoint(p));
  if(id==='bank-getaway'){
    const banks=points.filter(p=>category(p)==='native_region_banks'||(settings.chapter>=4&&category(p)==='big_banks'));
    const cars=points.filter(p=>roadCar(p)&&vehicleMatches(p,settings));const jumps=points.filter(p=>category(p)==='native_stunt_jumps');
    for(let attempt=0;attempt<Math.min(35,banks.length*3);attempt++){
      const bank=rngPick(banks,rng);if(!bank)break;
      const car=pickNear(bank,cars,2,40,rng,70),jump=pickNear(bank,jumps,3,40,rng,25);if(!car||!jump)continue;
      const crew=crewChoice(settings,rng);const requirements=['drive','robbery','wanted','stunt',...(crew==='With partner'?['duo']:[])];
      return assemble(settings,rng,{id,title:'The Long Jump',description:`A named getaway car, one in-game bank target, and an airborne finish on four wheels. ${crew==='Solo'?'Work alone.':'Bring the other protagonist if the save allows it.'}`,points:[car,bank,jump],crew,requirements,variables:[['Vehicle',car.name],['Team',crew],['Bank',bank.name],['Escape',jump.name],['Time',settings.timeWindow||'Any']],steps:[`Locate ${car.name} at the mapped vehicle spawn. Acquire it in-game only if it is present and roadworthy.`,`Travel to ${bank.name} ${crew==='Solo'?'without your partner':'with your partner, if the story and bank target permit it'}. Verify that this is an unlocked, available bank job.`,`Complete the bank's actual in-game robbery objective. Use only actions and equipment already supported in your save.`,`Drive the selected car to the marked ${jump.name} stunt jump. Attempt the in-game jump only if compatible with the vehicle.`,`After the stunt attempt, clear any active in-game wanted status and report whether the stunt and getaway succeeded.`],constraints:[settings.strictVehicle?'Exact vehicle model required; unavailable spawn = reroll':'Same road-car class may substitute if the spawn is unavailable','No forced in-game spawning or altered targets','Verify bank and stunt availability; partner requirements are conditional','No fast travel during the contract']});
    }
    return {error:'No compatible bank, road-car spawn and stunt-jump cluster was found. Broaden the region or vehicle class, enable completed locations, or advance the story.'};
  }
  if(id==='stores-flight'){
    const stores=points.filter(p=>/convenience_store/.test(category(p))&&!/random_encounter/.test(category(p)));const planes=points.filter(plane);const stunts=points.filter(p=>settings.flightStunt==='bridge'?category(p)==='native_under_bridges':settings.flightStunt==='knife'?/knife_flight/.test(category(p)):/native_under_bridges|knife_flight/.test(category(p)));
    for(let attempt=0;attempt<Math.min(65,stores.length*2);attempt++){
      const first=rngPick(stores,rng);if(!first)break;const second=pickNear(first,stores,1.5,40,rng,16);if(!second)continue;const third=pickNear(second,stores.filter(p=>p.id!==first.id),1.5,40,rng,16);if(!third)continue;
      const aircraft=pickNear(third,planes.filter(p=>spawnAccess(p,context.spawnAccess).state==='verified'),1.5,80,rng,22)||pickNear(third,planes,1.5,80,rng,22);if(!aircraft)continue;const stunt=pickNear(aircraft,stunts,5,160,rng,32);if(!stunt)continue;const crew=crewChoice(settings,rng);const style=/knife_flight/.test(category(stunt))?'Knife flight':'Under the bridge';
      return assemble(settings,rng,{id,title:'Three Stops, One Takeoff',description:'Three mapped convenience-store targets, a specific fixed-wing aircraft pickup and an aviation stunt finish.',points:[first,second,third,aircraft,{...stunt,legMode:'air'}],crew,requirements:['robbery','drive','stunt','wanted',...(crew==='With partner'?['duo']:[])],variables:[['Team',crew],['Targets','3 convenience stores'],['Aircraft',aircraft.name],['Aviation challenge',style],['Time',settings.timeWindow||'Any']],steps:[`Complete the first in-game store-robbery objective at ${first.name}, if available in your save.`,`Visit ${second.name} and complete its native store-robbery objective if available.`,`Complete the third in-game convenience-store robbery at ${third.name}; report it unavailable if the native robbery cannot be completed.`,`Reach the mapped aircraft spawn and locate the ${aircraft.name}. Board it in-game if it is present and suitable for the next stunt.`,`Fly to the mapped ${stunt.name} ${style.toLowerCase()} challenge and attempt its actual in-game requirement.`,`Clear any remaining wanted state before finishing, and record which targets and stunt were completed.`],constraints:['Three distinct mapped store targets','Do not use fast travel or a spawned aircraft',...(crew==='With partner'?['If the selected aircraft cannot carry a partner, complete the flight segment solo; do not assume partner boarding is supported.']:[]),settings.strictVehicle?'Use the specified aircraft model if present; reroll if unavailable':'An available compatible fixed-wing aircraft may substitute','Flight leg is a directional waypoint, not an altitude or obstacle-clearance route','If a stunt is incompatible, report it unavailable rather than forcing an impossible action']});
    }
    return {error:'No compatible convenience-store, fixed-wing aircraft and aviation stunt cluster was found. Try All Leonida, a different flight stunt type, or allow found locations.'};
  }
  return {error:'Unknown scenario.'};
}
