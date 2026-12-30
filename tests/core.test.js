import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDataset,connectSource,generateMission,complication,nearestPoint,classify,TEMPLATES,STARTER,CAPABILITIES} from '../src/core.js';

test('Open Map style record import preserves real coordinates, categories, provenance',()=>{
  const d=normalizeDataset([{id:'a',name:'Test stop',kind:'bus_stop',x:10,y:20,district:'Vice City'},{id:'b',name:'Test stop 2',kind:'bus_stop',x:11,y:21},{id:'a',name:'Duplicate',x:10,y:20}],{source:'open',categories:{bus_stop:{name:'Bus Stop'}}});
  assert.equal(d.points.length,2);assert.equal(d.points[0].type,'transit');assert.equal(d.points[0].x,10);assert.equal(d.points[0].source,'open');assert.equal(d.points[0].region,'Vice City');
});
test('GeoJSON format and nearest compatible coordinate',()=>{
  const {points}=normalizeDataset({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Point',coordinates:[4,3]},properties:{id:'a',name:'Test marina',kind:'marina'}},{type:'Feature',geometry:{type:'Point',coordinates:[4.01,3]},properties:{id:'b',name:'Bus stop',kind:'bus_stop'}}]},{source:'file'});
  assert.equal(points.length,2);assert.equal(points[0].coordinateSpace,'pair');assert.equal(nearestPoint(points[0],points,'transit').id,points[1].id);
});
test('live connector uses public data files and reports provenance, tested with mock fetch',async()=>{
  const fetcher=async url=>({ok:true,json:async()=>url.endsWith('locations.json')?[{id:'1',name:'Stop',kind:'bus_stop',x:1,y:2}]:url.endsWith('places.json')?[{id:'2',name:'Park',kind:'landmark',x:3,y:4}]:{bus_stop:{name:'Bus stop'}}});
  const d=await connectSource('open',fetcher);assert.equal(d.source,'open');assert.equal(d.points.length,2);
  const g=await connectSource('gg',async()=>({ok:true,json:async()=>({markers:[{key:'1',name:'Race',category:'race',x:4,y:5}]})}));assert.equal(g.points.length,1);assert.equal(g.points[0].type,'race');
});
test('all mission generations respect chapter restrictions and distinct locations',()=>{
  for(let i=0;i<300;i++){
    const chapter=1+i%5;const m=generateMission(STARTER,{chapter,duration:45,character:'Lucia'});assert.ok(!m.error);assert.equal(new Set(m.locations.map(p=>p.id)).size,m.locations.length);assert.ok(m.requirements.every(id=>CAPABILITIES.find(c=>c.id===id).minChapter<=chapter));assert.notEqual(m.templateId,'hunting');
  }
});
test('region, session duration and mode filters',()=>{
  for(let i=0;i<25;i++){const m=generateMission(STARTER,{region:'Vice City',mode:'everyday',duration:15});assert.ok(!m.error);assert.equal(m.mode,'everyday');assert.ok(m.locations.every(p=>p.region==='Vice City'));assert.ok(m.duration<=15);}
  assert.ok(generateMission(STARTER,{region:'Grassrivers',mode:'action',chapter:1,duration:10}).error);
});
test('complications respect active status, trigger requirements, cap, and cooldown',()=>{
  const m={status:'planned',requirements:['transit','drive'],settings:{excitement:20},complications:[]};assert.equal(complication(m,'transit'),null);m.status='active';const e=complication(m,'transit',()=>0,1000);assert.equal(e.id,'missed');m.complications.push(e);assert.equal(complication(m,'vehicle'),null);
  m.settings.excitement=100;m.complications=[];const first=complication(m,'checkpoint',()=>0,1000);assert.ok(first);m.complications.push(first);assert.equal(complication(m,'checkpoint',()=>0,1001),null);assert.equal(complication({...m,requirements:[]},'vehicle'),null);
});
test('starter location names deliberately have no invented coordinates',()=>{assert.ok(STARTER.every(p=>p.x===null&&p.y===null));assert.ok(TEMPLATES.length>=15);});
test('map category classification keeps safehouses and barbers separate from robberies and bars',()=>{assert.equal(classify('safehouses'),'safehouse');assert.equal(classify('barber shops'),'shopping');assert.equal(classify('banks'),'robbery');});
