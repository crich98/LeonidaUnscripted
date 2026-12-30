import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {generateMission,DEFAULT_SETTINGS} from '../src/core.js';import {buildRoadGraph,createRoutePlan} from '../src/map-engine.js';
import {offerBranch,offerRecovery,chooseBranch,recordPartial,recoverComplication,activeBranch} from '../src/adaptive-director.js';import {eligiblePhysicalEvents,offerGameplayComplication,decideDetour} from '../src/director-engine.js';import {difficultyFor,rateMission} from '../src/difficulty.js';
const d=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8')),ctx={graph:buildRoadGraph(d.geometry.roads),geometry:d.geometry};
const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const settings={...DEFAULT_SETTINGS,scenario:'compose',composition:'routine',transport:'drive',stageCount:4,duration:60,difficulty:'hard'};
function generate(extra={},seed=377){const m=generateMission(d.points,{...settings,...extra},rng(seed),ctx);assert.ok(!m.error,m.error);return m;}
function active(extra={},seed=377){const m=generate(extra,seed);m.status='active';m.steps[0].done=true;return m;}
function branchFixture(want){for(let seed=1;seed<20;seed++){const m=active({},seed*377);let n=0;const r=()=>n++===0?0:n===2?(want==='surprise'?.95:0):.2;const branch=offerBranch(m,d.points,ctx,r,1000);if(branch?.kind===want)return {m,branch};}assert.fail('Expected feasible '+want+' branch');}
test('surprise objective is revealed at a checkpoint and inserted transactionally without rewriting completed stages',()=>{
 const {m,branch}=branchFixture('surprise');const old=m.stages.map(s=>s.point.id);const step=structuredClone(m.steps[0]);const option=branch.options[0];m.branches.push(branch);assert.ok(activeBranch(m));const result=chooseBranch(m,d.points,branch.id,option.id,ctx);assert.ok(result.ok,result.error);assert.equal(m.stages.length,old.length+1);assert.deepEqual(m.steps[0],step);assert.equal(m.stages[0].point.id,old[0]);assert.equal(m.stages[1].point.id,option.pointId);assert.equal(m.stages[2].point.id,old[1]);assert.equal(activeBranch(m),null);assert.ok(m.compatibility.passed);assert.ok(m.feasibility.estimateMinutes<=m.duration);assert.ok(createRoutePlan(m.locations,d.geometry,{graph:ctx.graph}).legs.every(l=>l.status==='routed'));
});
test('alternative branch can be accepted or declined, and a newly found target invalidates the alternative without mutating routes',()=>{
 const {m,branch}=branchFixture('choice');m.branches.push(branch);const old=m.locations.map(p=>p.id),option=branch.options[0];const failed=chooseBranch(m,d.points,branch.id,option.id,{...ctx,foundIds:[option.pointId]});assert.ok(failed.error);assert.deepEqual(m.locations.map(p=>p.id),old);assert.ok(activeBranch(m));assert.ok(chooseBranch(m,d.points,branch.id,'original',ctx).ok);assert.deepEqual(m.locations.map(p=>p.id),old);assert.equal(m.branches[0].status,'declined');
});
test('failure recovery offers compatible options for a delivery and preserves the vehicle and the return stop',()=>{
 const m=active({composition:'delivery'},456),old=m.locations.map(p=>p.id);const b=offerRecovery(m,d.points,ctx,rng(334),1000);assert.ok(!b.error&&b.options.length);assert.ok(b.options.every(o=>o.activityId==='delivery'));m.branches.push(b);assert.ok(chooseBranch(m,d.points,b.id,b.options[0].id,ctx).ok);assert.equal(m.locations[0].id,old[0]);assert.equal(m.locations.at(-1).id,old.at(-1));assert.notEqual(m.locations[1].id,old[1]);assert.ok(m.steps[0].done);assert.ok(m.compatibility.passed);
 const info=recordPartial(m);assert.equal(info.completed,1);assert.equal(info.total,m.steps.length);assert.ok(info.remainingStageIds.length>0);
});
test('difficulty presets scale physical event eligibility and report planned intensity',()=>{
 const m=active({composition:'delivery',difficulty:'relaxed'},53);assert.equal(difficultyFor(m.settings).key,'relaxed');assert.ok(!eligiblePhysicalEvents(m).some(e=>e.id==='double-blowout'));m.settings.difficulty='extreme';assert.ok(eligiblePhysicalEvents(m).some(e=>e.id==='double-blowout'));const rating=rateMission(m);assert.equal(rating.preset,'Extreme');assert.ok(rating.score>=0&&rating.score<=100);assert.ok(rating.factors.length>=3);
});
test('recent activity signatures cause a fresh composition, not a blanket prohibition on locations',()=>{
 const m=generate({},1144);const signature=m.stages.map(s=>s.activityId).join('|');const n=generateMission(d.points,{...settings,avoidRecent:true},rng(1144),{...ctx,recentMissions:[m],recentIds:m.locations.map(p=>p.id)});assert.ok(!n.error,n.error);assert.notEqual(n.stages.map(s=>s.activityId).join('|'),signature);assert.equal(n.profile,m.profile);
});
test('failed physical challenge can be recovered honestly without completing the next stage',()=>{
 const m=active({composition:'delivery',difficulty:'extreme'},53);const e=offerGameplayComplication(m,d.points,'checkpoint',ctx,()=>0,1000);assert.ok(e?.physical);m.complications.push(e);decideDetour(m,e.id,true);const result=recoverComplication(m,e.id);assert.ok(result.ok,result.error);assert.equal(e.status,'failed');assert.ok(e.done);assert.equal(m.recoveredFailures.length,1);assert.equal(m.steps[1].done,false);
});
test('fixed three-store scenario still uses the six-stage player-requested chain and briefing',()=>{
 const m=generateMission(d.points,{...DEFAULT_SETTINGS,scenario:'stores-flight',chapter:5,duration:60,flightStunt:'knife',timeWindow:'night'},rng(441),ctx);assert.ok(!m.error,m.error);assert.equal(m.title,'Three Stops, One Takeoff');assert.deepEqual(m.stages.map(s=>s.activityId),['car','store','store','store','plane','knife']);assert.equal(m.timeRequirement,'night');assert.ok(m.compatibility.passed);
});

test('restaurant and clothing hits are optional crime side branches; an unavailable accepted hit can be skipped',()=>{
 let fixture;
 for(let seed=1;seed<=30&&!fixture;seed++){
   const m=generateMission(d.points,{...settings,composition:'pressure',transport:'drive',crimeTarget:'store',stageCount:3,sideBusinessHits:true},rng(seed*77),ctx);if(m.error)continue;m.status='active';m.steps[0].done=true;
   const branch=offerBranch(m,d.points,{...ctx,manual:true},rng(seed),900+seed);
   const option=branch?.options.find(o=>['restaurant-hit','clothing-hit'].includes(o.activityId));if(option)fixture={m,branch,option};
 }
 assert.ok(fixture,'expected a feasible optional storefront hit');const {m,branch,option}=fixture;const original=m.locations.map(p=>p.id);
 m.branches.push(branch);assert.ok(chooseBranch(m,d.points,branch.id,option.id,ctx).ok);assert.ok(m.stages[1].optionalSide);assert.equal(m.stages[2].activityId,'store');
 const recover=offerRecovery(m,d.points,ctx,rng(552),2000);assert.ok(recover.canSkipSide);m.branches.push(recover);const skip=chooseBranch(m,d.points,recover.id,'skip-side',ctx);assert.ok(skip.ok,skip.error);assert.deepEqual(m.locations.map(p=>p.id),original);assert.equal(m.steps[0].done,true);assert.equal(m.skippedSideStops.length,1);assert.ok(m.compatibility.passed);
});
