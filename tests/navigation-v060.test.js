import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROAD_STYLES,ROAD_LEGEND,NAVIGATION_PALETTE,TERRAIN_PALETTE,roadStyle,markerLayout,makeView,drawMapScene,roadLabelCandidates} from '../src/map-view.js';
import {buildRoadGraph,routeBetween,normalizeGeometry} from '../src/map-engine.js';
import {accessAllows,normalizeSpawnAccess,spawnAccess,REPORTED_AIRCRAFT_AREA} from '../src/spawn-access.js';

test('road hierarchy remains ordered by width, minor roads appear later, navigation increases contrast',()=>{
 const widths=['minor','street','main','highway'].map(k=>roadStyle(k,4).width);
 assert.deepEqual(widths,[...widths].sort((a,b)=>a-b));assert.equal(roadStyle('minor',.5),null);assert.equal(roadStyle('street',.5),null);
 assert.ok(roadStyle('highway',.5));assert.ok(roadStyle('minor',3));assert.ok(roadStyle('main',2,true).width>roadStyle('main',2,false).width);
 assert.equal(new Set(ROAD_LEGEND.map(([k])=>ROAD_STYLES[k].fill)).size,4);assert.notEqual(NAVIGATION_PALETTE.land,TERRAIN_PALETTE.land);
});
test('navigation retains source marker IDs with a lower screen density and does not change layer choices',()=>{
 const canvasContext=new Proxy({measureText:s=>({width:String(s).length*6}),canvas:{width:375}}, {get:(o,k)=>k in o?o[k]:(()=>{})});
 const canvas={width:0,height:0,getBoundingClientRect:()=>({width:375,height:570}),getContext:()=>canvasContext};
 const points=Array.from({length:300},(_,i)=>({id:String(i),name:'POI '+i,type:'shopping',source:'open',x:5+i%20,y:5+Math.floor(i/20)}));
 const data={points},view=makeView();const before={...view.layers};drawMapScene(canvas,data,view);const normal=view.drawn.length;
 view.navigation=true;drawMapScene(canvas,data,view);const ids=new Set(view.drawn.flatMap(m=>m.ids||[m.id]));assert.equal(ids.size,points.length);assert.ok(view.drawn.length<=normal);assert.deepEqual(view.layers,before);
 assert.ok(markerLayout(1.1,1500,375,570,'navigation').cellSize>markerLayout(1.1,1500,375,570,'clean').cellSize);
});
test('source road names are preserved but unnamed streets never produce labels',()=>{
 const raw={type:'FeatureCollection',features:[{type:'Feature',properties:{kind:'main',name:'Example source road'},geometry:{type:'LineString',coordinates:[[20,50],[220,50]]}},{type:'Feature',properties:{kind:'street'},geometry:{type:'LineString',coordinates:[[20,85],[220,85]]}}]};
 const g=normalizeGeometry({roads:raw});assert.equal(g.roads[0].name,'Example source road');assert.equal(g.roads[1].name,undefined);
 const labels=roadLabelCandidates(g.roads,p=>p,3,320,200,s=>s.length*6);assert.equal(labels.length,1);assert.equal(labels[0].name,'Example source road');assert.equal(roadLabelCandidates(g.roads,p=>p,.5,320,200,s=>s.length*6).length,0);
});
test('nearby source junctions render an explicit unverified gap, not a fabricated solid road',()=>{
 const roads=[{kind:'street',coords:[[0,0],[5,0]]},{kind:'street',coords:[[5.15,0],[10,0]]}];
 const route=routeBetween(buildRoadGraph(roads),[0,0],[10,0],{maxSnap:.1});assert.equal(route.status,'routed');
 assert.deepEqual(route.roadPaths,roads.map(r=>r.coords));assert.deepEqual(route.junctionGaps,[[[5,0],[5.15,0]]]);
 const separated=buildRoadGraph([{kind:'main',coords:[[0,0],[10,0]]},{kind:'main',coords:[[5,-5],[5,5]]}]);assert.equal(routeBetween(separated,[0,0],[5,5],{maxSnap:.1}).status,'unrouted','crossing lines without shared vertices are not connected');
});
test('reported aircraft do not enter missions unless access is confirmed by the player',()=>{
 const points=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url),'utf8')).points;
 for(const id of Object.keys(REPORTED_AIRCRAFT_AREA)){const p=points.find(p=>p.id===id);assert.ok(p);assert.equal(accessAllows(p),false);const spawnAccessRecords=normalizeSpawnAccess({[id]:'verified'});assert.equal(spawnAccess(p,spawnAccessRecords).state,'verified');assert.equal(accessAllows(p,{aircraftAccess:'verified'},{spawnAccess:spawnAccessRecords}),true);}
});
