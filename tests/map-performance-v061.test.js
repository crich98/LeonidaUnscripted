import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spatialIndex,simplifyDisplayLine,displayLine,cachedBasemap} from '../src/map-performance.js';
import {reviewedRoadFragment,geometryFingerprint,compactRoadWidth} from '../src/map-quality.js';
import {buildRoadGraph} from '../src/map-engine.js';
import {createAtlasFilter,atlasCategoryKey,sortAtlasPoints} from '../src/atlas-filters.js';
import {makeView} from '../src/map-view.js';
const box=(minX,minY,maxX=minX,maxY=minY)=>({minX,minY,maxX,maxY});
test('spatial index matches direct intersection in source order without duplicates',()=>{
 const items=[{id:'wide',b:box(-500,-500,500,500)},{id:'outside',b:box(60,60)},{id:'crosses',b:box(-5,-5,40,40)},{id:'inside',b:box(4,4)}];
 const idx=spatialIndex(items);
 assert.deepEqual(idx.query(box(0,0,36,36)).map(x=>x.id),['wide','crosses','inside']);
 assert.deepEqual(idx.query(box(-10000,-10000,10000,10000)),items);
 assert.deepEqual(idx.query(box(900,900)),[]);
});
test('display simplification preserves endpoints, bends and original coordinates',()=>{
 const coords=[[0,0],[1,0],[2,0],[3,2],[4,0],[5,0]],before=JSON.stringify(coords);
 assert.deepEqual(simplifyDisplayLine(coords,.5),[[0,0],[2,0],[3,2],[4,0],[5,0]]);
 const line={coords};assert.equal(displayLine(line,1),displayLine(line,1));
 assert.ok(displayLine(line,8).length>=displayLine(line,1).length);
 assert.equal(JSON.stringify(coords),before);
 assert.ok(compactRoadWidth('highway',1,1,5)<5);assert.equal(compactRoadWidth('highway',100,1,5),5);
});
test('exact reviewed disconnected lines are excluded from graph without modifying source geometry',()=>{
 const roads=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url),'utf8')).geometry.roads;
 const fragments=roads.filter(reviewedRoadFragment);
 assert.equal(fragments.length,17);assert.equal(fragments.filter(r=>reviewedRoadFragment(r).startsWith('Airport')).length,13);
 assert.equal(fragments.filter(r=>reviewedRoadFragment(r).startsWith('Gloriana')).length,4);
 assert.equal(makeView().layers.isolatedRoads,false);
 const coords=fragments[0].coords,original=geometryFingerprint(coords);
 const changed={...fragments[0],coords:[...coords.slice(0,-1),[coords.at(-1)[0]+.001,coords.at(-1)[1]]]};
 assert.equal(reviewedRoadFragment(changed),null);
 const graph=buildRoadGraph(fragments);
 assert.equal(graph.nodes.length,0);assert.equal(geometryFingerprint(coords),original);
});
test('filter results are reused and invalidated on exact category and progress changes',()=>{
 const points=[{id:'a',name:'Blue Cafe',type:'food',rawCategory:'cafe',region:'Vice City'},{id:'b',name:'Park',type:'nature',rawCategory:'park',region:'Vice City'}];
 const filter=createAtlasFilter(),hidden=new Set(),found=new Set(),f={region:'All Leonida',hideFound:true};
 assert.equal(filter(points,f,hidden,found),points);
 found.add('a');const first=filter(points,f,hidden,found);assert.deepEqual(first,[points[1]]);assert.equal(filter(points,f,hidden,found),first);
 found.delete('a');found.add('b');assert.deepEqual(filter(points,f,hidden,found),[points[0]]);
 found.clear();hidden.add(atlasCategoryKey(points[0]));assert.deepEqual(filter(points,f,hidden,found),[points[1]]);
 hidden.clear();hidden.add(atlasCategoryKey(points[1]));assert.deepEqual(filter(points,f,hidden,found),[points[0]]);
 hidden.clear();assert.deepEqual(filter(points,{...f,query:'blue'},hidden,found),[points[0]]);
 assert.equal(sortAtlasPoints(points,'category'),sortAtlasPoints(points,'category'));
});
test('basemap cache blits during panning, rebuilds for settled zoom and invalidates style',()=>{
 const old=globalThis.OffscreenCanvas;const canvases=[];let paints=0,blits=0;
 globalThis.OffscreenCanvas=class{constructor(w,h){this.width=w;this.height=h;canvases.push(this);}getContext(){return {setTransform(){}};}};
 try{
  const canvas={},ctx={drawImage(){blits++;}},geometry={};const draw=(x,scale,style='normal',interacting=false)=>cachedBasemap(canvas,ctx,{geometry,w:900,h:650,dpr:2,scale,style,interacting,invert:(px,py)=>[x+px/scale,py/scale]},()=>paints++);
  assert.equal(draw(0,1),true);draw(30,1);assert.equal(paints,1);
  draw(30,1.1,'normal',true);assert.equal(paints,1);
  draw(30,1.1);assert.equal(paints,2);draw(2000,1.1);assert.equal(paints,3);draw(2000,1.1,'navigation');assert.equal(paints,4);
  assert.equal(blits,6);assert.ok(canvases.every(c=>c.width*c.height<4100000));
 }finally{if(old===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=old;}
});

import {roadDisplayParts} from '../src/map-performance.js';
import {mapIndex,drawMapScene,ROAD_STYLES} from '../src/map-view.js';
test('shared T junction survives overview simplification and nearby crossing stays detached',()=>{
 const roads=[{kind:'main',coords:[[0,0],[5,.01],[10,0]]},{kind:'street',coords:[[5,.01],[5,5]]},{kind:'street',coords:[[6,-1],[6,1]]}];
 const parts=roadDisplayParts(roads);
 assert.equal(parts[0].length,2);assert.deepEqual(displayLine(parts[0][0],.4).at(-1),[5,.01]);
 assert.equal(parts[2].length,1);
});
test('wide zoom keeps exact major-road links and paints all highway edges before fills',()=>{
 const roads=[{kind:'highway',coords:[[0,0],[1,0]]},{kind:'highway',coords:[[1,0],[101,0]]},{kind:'main',coords:[[0,40],[101,40]]},{kind:'street',coords:[[0,0],[0,40]]},{kind:'minor',coords:[[1,0],[1,39.99]]}];
 const geometry={roads},ix=mapIndex(geometry);assert.equal(ix.roads[3].link,true);assert.equal(ix.roads[4].link,false);
 const paints=[],ctx=new Proxy({stroke(){paints.push(this.strokeStyle)}},{get:(o,k)=>k in o?o[k]:()=>{}});
 const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:300,height:220})};
 const v=makeView();v.zoom=.2;v.layers.points=false;v.layers.labels=false;
 drawMapScene(canvas,{geometry,points:[{source:'open',x:0,y:0,id:'p'}]},v);
 const h=ROAD_STYLES.highway;
 assert.deepEqual(paints.filter(c=>c===h.edge||c===h.fill),[h.edge,h.edge,h.fill,h.fill]);
 assert.ok(paints.includes(ROAD_STYLES.street.fill));assert.ok(!paints.includes(ROAD_STYLES.minor.fill));
});

import {candidateRoadGaps,continuousMajorRoads} from '../src/map-quality.js';
import {roadStyle} from '../src/map-view.js';
test('overview connectors and optional all road classes use actual zoom widths',()=>{
 assert.equal(roadStyle('minor',.4),null);
 assert.equal(roadStyle('street',.4),null);
 assert.ok(roadStyle('minor',.4,false,true).width<roadStyle('street',.4,false,true).width);
 assert.ok(roadStyle('street',.4,false,true).width<roadStyle('main',.4).width);
 assert.equal(roadStyle('minor',3,false,true).width,roadStyle('minor',3).width);
 assert.equal(makeView().layers.allRoads,false);
 assert.equal(makeView().layers.roadGaps,false);
});
test('exact straight shared major-road sections keep their full class width',()=>{
 const roads=[{kind:'highway',coords:[[-3,0],[0,0]]},{kind:'highway',coords:[[0,0],[1,0]]},{kind:'highway',coords:[[1,0],[4,0]]},{kind:'highway',coords:[[0,0],[0,1]]},{kind:'main',coords:[[0,1],[0,2]]}];
 assert.deepEqual([...continuousMajorRoads(roads)],[1]);
 assert.equal(mapIndex({roads}).roads[1].continuous,true);
 assert.equal(mapIndex({roads}).roads[3].continuous,false);
});
test('gap candidates are conservative, do not create routes or mutate data',()=>{
 const road=(coords,kind='street')=>({kind,coords});
 const roads=[road([[0,0],[1,0]]),road([[1.5,0],[2.5,0]]),road([[0,2],[1,2]]),road([[1.1,2],[2,2]]),road([[0,4],[1,4]]),road([[1.5,4],[1.5,5]]),road([[0,6],[1,6]]),road([[1.5,6],[2.5,6]],'main'),road([[0,8],[1,8]]),road([[1,8],[1,9]]),road([[1.5,8],[2.5,8]])];
 const before=JSON.stringify(roads),graph=JSON.stringify(buildRoadGraph(roads));
 const gaps=candidateRoadGaps(roads);
 assert.deepEqual(gaps.map(g=>g.ends),[[[1,0],[1.5,0]]]);
 assert.equal(JSON.stringify(roads),before);assert.equal(JSON.stringify(buildRoadGraph(roads)),graph);
});
test('all mapped roads override zoom cuts without changing normal rendering',()=>{
 const geometry={roads:[{kind:'minor',coords:[[0,0],[1,1]]},{kind:'main',coords:[[0,4],[100,4]]}]};
 const paints=[],ctx=new Proxy({stroke(){paints.push(this.strokeStyle)}},{get:(o,k)=>k in o?o[k]:()=>{}});
 const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:300,height:220})};
 const v=makeView();v.zoom=.2;v.layers.points=false;v.layers.labels=false;
 const data={geometry,points:[{source:'open',x:0,y:0,id:'p'}]};
 drawMapScene(canvas,data,v);assert.ok(!paints.includes(ROAD_STYLES.minor.fill));
 v.layers.allRoads=true;drawMapScene(canvas,data,v);assert.ok(paints.includes(ROAD_STYLES.minor.fill));
});
