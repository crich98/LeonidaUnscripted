import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {generateMission,DEFAULT_SETTINGS,CAPABILITIES} from '../src/core.js';
import {ACTIVITIES,replaceStage,offerDetour,decideDetour,eligiblePhysicalEvents,offerGameplayComplication,isEventBlocking,canResolveEvent,waterCorridorFits,validateCompatibility} from '../src/director-engine.js';
import {buildRoadGraph,createRoutePlan,projectPoint} from '../src/map-engine.js';
const d=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8'));
const graph=buildRoadGraph(d.geometry.roads),ctx={graph,geometry:d.geometry};
const rand=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const opts={...DEFAULT_SETTINGS,scenario:'compose',chapter:5,duration:45,stageCount:4,routePolicy:'strict',mode:'mixed'};
const byId=new Map(d.points.map(p=>[p.id,p]));
function verify(m){
  assert.ok(!m.error,m.error);assert.equal(m.engine,'composition-v1');assert.equal(m.locations.length,m.stages.length);
  assert.equal(m.stages.length,new Set(m.locations.map(p=>p.id)).size);assert.ok(m.feasibility.estimateMinutes<=m.duration);
  assert.ok(m.requirements.every(k=>CAPABILITIES.some(c=>c.id===k&&c.minChapter<=m.settings.chapter)));
  let t='walk';for(const stage of m.stages){assert.equal(stage.input,t);const a=ACTIVITIES[stage.activityId];assert.ok(a.allowed.includes(t));assert.ok(a.match(byId.get(stage.point.id),m.settings));assert.equal(stage.output,a.output||t);t=stage.output;}
  const p=createRoutePlan(m.locations,d.geometry,{graph});assert.ok(p.legs.every(l=>['routed','air','water'].includes(l.status)),JSON.stringify(p.legs.map(l=>l.status)));assert.equal(m.feasibility.unroutedLegs,0);return p;
}
test('all seven activity families and requested transport generate valid 4-stage chains',()=>{
  for(const [profile,transport] of [['routine','walk'],['routine','bike'],['routine','transit'],['delivery','drive'],['explore','drive'],['road','drive'],['flight','air'],['water','water'],['pressure','drive'],['pressure','air']]){
    for(let seed=1;seed<=5;seed++){const m=generateMission(d.points,{...opts,composition:profile,transport},rand(seed*817),ctx);const plan=verify(m);assert.equal(m.profile,profile);assert.equal(m.stages.length,4);if(transport==='air'){assert.ok(m.stages.some(st=>st.activityId==='plane'));assert.equal(plan.legs.at(-1).status,'air');}if(transport==='water'){assert.equal(m.stages[0].activityId,'boat');assert.equal(plan.legs.at(-1).status,'water');}}
  }
});
test('six-stage pressure-air grammar yields car, three distinct stores, aircraft, knife flight',()=>{
  const m=generateMission(d.points,{...opts,composition:'pressure',transport:'air',stageCount:6,duration:60,flightStunt:'knife',crew:'solo'},rand(441),ctx);verify(m);assert.deepEqual(m.stages.map(x=>x.activityId),['car','store','store','store','plane','knife']);assert.equal(m.crew,'Solo');assert.equal(m.steps.at(-1).id,'debrief');
});
test('composition respects found exclusions, region, chapter, conflict and strict routing',()=>{
  const m=generateMission(d.points,{...opts,composition:'routine',transport:'walk',region:'Vice City'},rand(13),ctx);verify(m);const next=generateMission(d.points,{...opts,composition:'routine',transport:'walk',region:'Vice City',foundIds:m.locations.map(p=>p.id)},rand(13),ctx);verify(next);assert.ok(next.locations.every(p=>p.region==='Vice City'&&!m.locations.some(q=>q.id===p.id)));
  assert.ok(generateMission(d.points,{...opts,composition:'pressure',chapter:1},rand(3),ctx).error);assert.ok(generateMission(d.points,{...opts,composition:'flight',transport:'walk'},rand(4),ctx).error);assert.ok(generateMission(d.points,{...opts,crew:'partner',chapter:1},rand(2),ctx).error);assert.ok(generateMission(d.points,{...opts,composition:'routine'},rand(2),{}).error);
});
test('unavailable stage is replaced without changing previous or following objectives',()=>{
  const m=generateMission(d.points,{...opts,composition:'delivery',transport:'drive',duration:60},rand(124),ctx);verify(m);m.status='active';m.steps[0].done=true;const old=m.locations.map(p=>p.id),activity=m.stages[1].activityId;
  const result=replaceStage(m,d.points,{...ctx,foundIds:[old[1]]},rand(79));assert.ok(!result.error,result.error);assert.equal(m.stages[1].activityId,activity);assert.equal(m.locations[0].id,old[0]);assert.equal(m.locations[2].id,old[2]);assert.notEqual(m.locations[1].id,old[1]);assert.equal(m.steps[1].pointId,m.locations[1].id);assert.equal(m.replaced.length,1);verify(m);
});
test('optional detours budget and map-check both legs before acceptance, skip leaves itinerary unchanged',()=>{
  let m,e;for(let seed=1;seed<=25&&!e;seed++){m=generateMission(d.points,{...opts,composition:'delivery',transport:'drive',duration:60,difficulty:'extreme'},rand(seed*287),ctx);if(m.error)continue;m.status='active';m.steps[0].done=true;e=offerDetour(m,d.points,'vehicle',ctx,rand(712),1000);if(e){const t=structuredClone(m);t.complications.push({...e,status:'declined',done:true});if(!offerDetour(t,d.points,'vehicle',ctx,rand(812),3000))e=null;}}assert.ok(e,'expected a feasible map service detour');verify(m);const old=m.feasibility.estimateMinutes;assert.equal(e.status,'offered');assert.equal(e.insertBefore,1);assert.ok(e.addedMinutes>0);assert.ok(!m.locations.some(p=>p.id===e.waypoint.id));m.complications.push(e);assert.equal(m.feasibility.estimateMinutes,old);assert.equal(offerDetour(m,d.points,'vehicle',ctx,rand(1),2000),null);assert.ok(decideDetour(m,e.id,false));assert.equal(m.feasibility.estimateMinutes,old);assert.ok(e.done);const e2=offerDetour(m,d.points,'vehicle',ctx,rand(812),3000);assert.ok(e2);m.complications.push(e2);assert.ok(decideDetour(m,e2.id,true));assert.equal(e2.status,'accepted');assert.ok(m.feasibility.estimateMinutes>old&&m.feasibility.estimateMinutes<=m.duration);assert.ok(replaceStage(m,d.points,ctx,rand(3)).error);const w=[m.locations[0],e2.waypoint,...m.locations.slice(1)];assert.ok(createRoutePlan(w,d.geometry,{graph}).legs.every(l=>l.status==='routed'));
});
test('no road service detour is offered during a flight segment',()=>{
  const m=generateMission(d.points,{...opts,composition:'flight',transport:'air'},rand(101),ctx);verify(m);m.status='active';m.steps[0].done=true;assert.equal(offerDetour(m,d.points,'vehicle',ctx,rand(3)),null);
});

test('delivery requires vehicle acquisition, parking/exiting each stop and returning the vehicle',()=>{
 const m=generateMission(d.points,{...opts,composition:'delivery',transport:'drive',stageCount:5,duration:60},rand(700),ctx);verify(m);assert.equal(m.stages[0].activityId,'van');assert.ok(m.stages.slice(1,-1).every(x=>x.activityId==='delivery'));assert.equal(m.stages.at(-1).activityId,'return-vehicle');assert.ok(m.steps.slice(1,-1).every(x=>/Park.*exit/i.test(x.label)));assert.match(m.steps.at(-1).label,/Park.*exit/i);assert.ok(m.equipment.includes(m.locations[0].name));assert.ok(m.compatibility.passed);
});
test('night blackout is briefed and only eligible at night; physical conditions respect equipment, cheats and rules',()=>{
 const m=generateMission(d.points,{...opts,composition:'delivery',transport:'drive',duration:60,difficulty:'extreme',timeWindow:'night',cheatDrunk:false,cheatWeather:false},rand(53),ctx);verify(m);m.status='active';m.steps[0].done=true;assert.equal(m.timeRequirement,'night');assert.ok(m.variables.some(([k,v])=>k==='Time of day'&&v==='Night only'));
 const ids=()=>eligiblePhysicalEvents(m).map(x=>x.id);assert.ok(ids().includes('blackout'));assert.ok(ids().includes('flat-tire'));assert.ok(!ids().includes('intoxication')&&!ids().includes('storm'));m.conditionIds=['careful'];assert.ok(!ids().some(id=>['flat-tire','double-blowout','engine-damage','blackout'].includes(id)));m.conditionIds=['lawful'];assert.ok(!ids().some(id=>['reverse-only','brake-failure','stuck-accelerator'].includes(id)));m.conditionIds=[];m.timeRequirement='day';assert.ok(!ids().includes('blackout'));m.settings.gearFirearm='missing';assert.ok(!ids().includes('flat-tire'));m.settings.cheatDrunk=true;m.settings.cheatWeather=true;assert.ok(ids().includes('intoxication')&&ids().includes('storm'));
});
test('physical complication applies through next leg, then blocks further progress until resolved',()=>{
 const m=generateMission(d.points,{...opts,composition:'delivery',transport:'drive',duration:60,difficulty:'extreme',strictVehicle:true},rand(53),ctx);m.status='active';m.steps[0].done=true;const e=offerGameplayComplication(m,d.points,'checkpoint',ctx,()=>0,1000);assert.ok(e?.physical);assert.equal(e.status,'offered');m.complications.push(e);assert.ok(isEventBlocking(m,e));assert.ok(decideDetour(m,e.id,true));assert.equal(isEventBlocking(m,e),false);assert.equal(canResolveEvent(m,e),false);m.steps[1].done=true;assert.equal(canResolveEvent(m,e),true);assert.ok(isEventBlocking(m,e));e.done=true;assert.equal(isEventBlocking(m,e),false);
});
test('water escape rejects a route crossing land and missing coastline data',()=>{
 const p=(x,y)=>({source:'open',x,y,coordinateSpace:'native'});const geom={land:[{rings:[[[3,-3],[7,-3],[7,3],[3,3],[3,-3]]]}]};assert.ok(!waterCorridorFits(p(0,0),p(10,0),geom));assert.ok(waterCorridorFits(p(0,5),p(10,5),geom));assert.ok(!waterCorridorFits(p(0,0),p(10,0),{}));
});
test('declared missing equipment and previous objectives are independently checked',()=>{
 assert.ok(generateMission(d.points,{...opts,composition:'water',transport:'water',gearFishing:'missing'},rand(33),ctx).error);
 assert.ok(generateMission(d.points,{...opts,composition:'pressure',transport:'drive',gearFirearm:'missing'},rand(11),ctx).error);
 const m=generateMission(d.points,{...opts,composition:'road',transport:'drive'},rand(13),ctx);assert.ok(m.compatibility.passed);m.stages[1].input='air';const audit=validateCompatibility(m,d.points,ctx);assert.ok(!audit.passed);assert.ok(audit.errors.some(e=>e.includes('transport state')));
});

test('stunt finale selects dedicated preparatory chain and checks are player-verifiable',()=>{
 for(const [profile,transport,flightStunt,act] of [['road','drive','any','jump'],['flight','air','bridge','bridge'],['flight','air','knife','knife']]){
  const m=generateMission(d.points,{...opts,composition:profile,transport,flightStunt,stageCount:3,duration:60,difficulty:'extreme'},rand(782),ctx);
  verify(m);const final=m.stages.at(-1),step=m.steps.find(x=>x.id===final.id);assert.equal(final.activityId,act);assert.ok(m.description.includes(final.point.name));assert.ok(step.preparation.length>=2);assert.ok(step.preparation.every(x=>!x.done&&x.label.length>10));assert.ok(step.preparation[0].label.includes(m.stages[0].point.name));assert.ok(m.stages.slice(1).every(st=>st.activityId===act));m.status='active';m.steps[0].done=true;assert.ok(!eligiblePhysicalEvents(m).some(e=>e.damage||e.lawConflict||e.cheat));assert.equal(offerDetour(m,d.points,'checkpoint',ctx,()=>0),null);
 }
});

test('Pay ’n’ Spray is never a normal service or return target; wanted detour is conditional',()=>{
 const sprays=d.points.filter(p=>p.metadata?.category==='native_pay_n_spray');assert.ok(sprays.length>0);
 for(const p of sprays){assert.ok(!ACTIVITIES.service.match(p,opts));assert.ok(!ACTIVITIES['return-vehicle'].match(p,opts));assert.ok(ACTIVITIES['wanted-service'].match(p,opts));}
 let found=null;
 for(let i=1;i<=45&&!found;i++){
   const m=generateMission(d.points,{...opts,composition:'pressure',transport:'drive',duration:60,stageCount:3,region:'Vice City',difficulty:'extreme'},rand(181*i),ctx);if(m.error)continue;
   m.status='active';m.steps[0].done=true;
   for(const k of ['checkpoint','vehicle']){const e=offerDetour(m,d.points,k,ctx,()=>0,i*1000);assert.ok(!e||e.waypoint.activity!=='wanted-service');}
   for(let n=1;n<=m.stages.length;n++){for(let j=0;j<n;j++)m.steps[j].done=true;const e=offerDetour(m,d.points,'wanted',ctx,rand(377),i*1000);if(e){found={m,e};break;}}
 }
 assert.ok(found,'a real spray location should be reachable in at least one wanted route');assert.equal(found.e.waypoint.activity,'wanted-service');assert.match(found.e.text,/wanted level/);found.m.conditionIds=['low-profile'];assert.equal(offerDetour(found.m,d.points,'wanted',ctx,()=>0),null);
});

test('new crime target families use exact mapped storefront categories, gear gates and native-only instructions',()=>{
 const families={payday:'native_region_payday_loans',jewelry:'native_low_end_jewelry_stores',pawn:'native_region_pawn_shops',liquor:'native_region_liquor_stores'};
 for(const [id,category] of Object.entries(families)){
   const p=d.points.find(p=>p.metadata.category===category);assert.ok(p&&ACTIVITIES[id].match(p,opts));assert.ok(ACTIVITIES[id].conditional);assert.match(ACTIVITIES[id].describe(p,opts),/native robbery interaction/);
   const m=generateMission(d.points,{...opts,composition:'pressure',transport:'drive',crimeTarget:id,stageCount:3,duration:60},rand(812),ctx);verify(m);assert.deepEqual(m.stages.map(st=>st.activityId),['car',id,'jump']);assert.ok(m.compatibility.passed);
   assert.ok(generateMission(d.points,{...opts,composition:'pressure',transport:'drive',crimeTarget:id,gearFirearm:'missing',stageCount:3,duration:60},rand(812),ctx).error);
 }
 const cafe=d.points.find(p=>p.metadata.category==='native_region_fast_food'),shirt=d.points.find(p=>p.metadata.category==='native_classified_casual_street');assert.ok(ACTIVITIES['restaurant-hit'].match(cafe));assert.ok(ACTIVITIES['clothing-hit'].match(shirt));assert.ok(!ACTIVITIES.store.match(cafe));
});
