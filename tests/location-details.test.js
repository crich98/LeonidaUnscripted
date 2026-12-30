import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateMission,DEFAULT_SETTINGS} from '../src/core.js';
import {buildRoadGraph} from '../src/map-engine.js';
import {STUNT_GUIDE,locationDetails,canPlanSecondary,personalDetails,modelMatches} from '../src/location-details.js';
const d=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url),'utf8'));
const ctx={graph:buildRoadGraph(d.geometry.roads),geometry:d.geometry};
const rand=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
test('all five supported secondary requirements bind actual compatible vehicle, crew, wanted level and route',()=>{
 for(const [id,g] of Object.entries(STUNT_GUIDE).filter(([_,v])=>v.plan)){
  const m=generateMission(d.points,{...DEFAULT_SETTINGS,scenario:'compose',chapter:5,duration:60,stageCount:3,routePolicy:'strict',mode:'mixed',composition:g.wanted?'pressure':'road',transport:'drive',stuntSecondary:'required',crew:g.partner?'partner':'solo',vehicleClass:'any',drivingRule:'none',region:'All Leonida',foundIds:Object.keys(STUNT_GUIDE).filter(x=>x!==id)},rand(817),ctx);
  assert.ok(!m.error,m.error);assert.equal(m.stages.at(-1).point.id,id);assert.equal(m.stages.at(-1).requireSecondary,true);assert.ok(m.compatibility.passed);
  const step=m.steps.find(s=>s.id===m.stages.at(-1).id);assert.ok(step.requireSecondary);assert.ok(step.preparation.length);assert.ok(step.label.includes(g.label));
  if(g.vehicleModel)assert.ok(modelMatches(m.stages[0].point.name,g.vehicleModel));
  if(g.partner)assert.equal(m.crew,'With partner');
  if(g.wanted)assert.equal(m.settings.requiredStuntWanted,g.wanted);
 }
});
test('guide hints are exact-marker specific, personal notes remain advisory and unknown requirements are not invented',()=>{
 const p={id:'gg:card_panic_santiago_lopez_standard',metadata:{personalDetails:{hint:'Check shelf'}}};assert.match(locationDetails(p).hints[0].text,/trailer/);assert.equal(locationDetails(p).hints.at(-1).source,'personal');
 assert.equal(locationDetails({id:p.id+'-other'}).hints.length,0);assert.equal(personalDetails(null).hint,'');
 for(const [id,g] of Object.entries(STUNT_GUIDE).filter(([_,v])=>!v.plan))assert.equal(canPlanSecondary({id},{...DEFAULT_SETTINGS,chapter:5},'road'),false);
});
