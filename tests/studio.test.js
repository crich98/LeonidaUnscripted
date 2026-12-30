import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {emptyStudio,prepareStudioEdits,applyStudioRoad,nearestStudioRoads,validateRing} from '../src/studio-edits.js';
import {mapIndex,studioRoadCatalog} from '../src/map-view.js';
import {geometryFingerprint} from '../src/map-quality.js';
const road={kind:'street',coords:[[10,10],[11,10],[12,10],[13,10]],studioId:'source:0'};
const g={source:'open',roads:[road],land:[{rings:[[[0,0],[20,0],[20,20],[0,20],[0,0]]]}],surface:[]};
const catalog=new Map([[road.studioId,road]]);
const draft=edits=>prepareStudioEdits(g,{...emptyStudio(g),edits},catalog);
test('map editor: reclassify and remove exact road edges without changing source',()=>{
 const a={type:'road',id:'r1',road:road.studioId,fingerprint:geometryFingerprint(road.coords),start:0,end:2,kind:'highway'};
 const b={...a,id:'r2',start:1,end:2,kind:'remove'};
 const parts=applyStudioRoad(road,draft([a,b]));
 assert.deepEqual(parts.map(p=>[p.kind,p.coords]),[['highway',[[10,10],[11,10]]],['street',[[12,10],[13,10]]]]);
 assert.equal(road.kind,'street');assert.equal(road.coords.length,4);
 assert.throws(()=>draft([{...a,fingerprint:'wrong'}]));
});
test('map editor: polygon fills, existing vertices, and connections export without mutation',()=>{
 const ring=[[0,0],[20,0],[20,18],[0,20]];
 const d=draft([{id:'a',type:'terrain',fill:'water',ring},{id:'b',type:'ring',layer:'land',polygon:0,ringIndex:0,fingerprint:geometryFingerprint(g.land[0].rings[0]),ring},{id:'c',type:'link',kind:'main',coords:[[10,10],[12,12],[13,10]]}]);
 assert.equal(d.rings.size,1);assert.equal(d.terrain.length,1);assert.equal(d.links.length,1);
 assert.equal(g.land[0].rings[0][2][1],20);
 assert.deepEqual(draft(JSON.parse(JSON.stringify(d.raw)).edits).raw,d.raw);
 assert.throws(()=>prepareStudioEdits(g,{...d.raw,snapshot:'old'},catalog));
 assert.throws(()=>validateRing([[0,0],[2,2],[0,2],[2,0]]));
 assert.throws(()=>draft([{id:'bad',type:'terrain',fill:'water',ring:[[0,0],[1,1]]}]));
});
test('map editor: hit test identifies closest original edge',()=>{
 assert.equal(nearestStudioRoads([road],[11.5,10.1],.2)[0].edge,1);
 assert.equal(nearestStudioRoads([road],[1,1],.2).length,0);
});
test('map editor: real dataset catalog includes inferred connectors and all original source lines',async()=>{
 const {geometry}=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url)));
 const c=studioRoadCatalog(mapIndex(geometry));
 assert.equal([...c.keys()].filter(k=>k.startsWith('source:')).length,geometry.roads.length);
 assert.ok([...c.keys()].filter(k=>k.startsWith('draft:')).length>=52);
 assert.equal(prepareStudioEdits(geometry,emptyStudio(geometry),c).raw.edits.length,0);
});

test('terrain editing road visibility hides all road strokes, railway, and custom links without hiding land',async()=>{
 const {drawMapScene,makeView,ROAD_STYLES,TERRAIN_PALETTE}=await import('../src/map-view.js');
 const geometry={roads:[{kind:'highway',name:'Test Highway',coords:[[1,4],[19,4]]}],land:[{rings:[[[0,0],[20,0],[20,20],[0,20]]]}],rails:[{coords:[[2,8],[18,8]]}]};
 const point={id:'p',source:'open',x:10,y:10};
 const paints=[],fills=[],labels=[];
 const ctx=new Proxy({measureText:s=>({width:String(s).length*6}),canvas:{width:500},stroke(){paints.push(this.strokeStyle);},fill(rule){if(rule==='evenodd')fills.push(this.fillStyle);},fillText(t){labels.push(t);},fillRect(){}},{get:(o,k)=>k in o?o[k]:()=>{}});
 const canvas={width:0,height:0,getBoundingClientRect:()=>({width:500,height:400}),getContext:()=>ctx};
 const v=makeView();v.zoom=1;v.layers.points=false;
 v.studioEdits={roads:new Map(),rings:new Map(),terrain:[],links:[{kind:'main',coords:[[2,5],[18,5]],b:{minX:2,minY:5,maxX:18,maxY:5},length:16,continuous:true,parts:[{coords:[[2,5],[18,5]]}]}]};
 assert.equal(v.layers.roads,true);
 drawMapScene(canvas,{geometry,points:[point]},v,{showPins:false});
 assert.ok(paints.includes(ROAD_STYLES.highway.fill));assert.ok(paints.includes(ROAD_STYLES.main.fill));assert.ok(paints.includes('#536d65'));
 paints.length=0;fills.length=0;labels.length=0;v.layers.roads=false;
 drawMapScene(canvas,{geometry,points:[point]},v,{showPins:false});
 assert.ok(fills.includes(TERRAIN_PALETTE.land));
 assert.ok(!paints.includes(ROAD_STYLES.highway.fill));assert.ok(!paints.includes(ROAD_STYLES.main.fill));assert.ok(!paints.includes('#536d65'));assert.ok(!labels.includes('Test Highway'));
});

test('shape join creates a valid overlapping connector, preserving source and draft format',async()=>{
 const {terrainJoinRing}=await import('../src/studio-edits.js');
 const a=[2,3],b=[8,3],ring=terrainJoinRing(a,b,2);
 assert.deepEqual(ring,[[1,4],[9,4],[9,2],[1,2]]);
 const d=draft([{id:'join',type:'terrain',fill:'land',ring}]);
 assert.deepEqual(d.terrain[0].rings,[ring]);
 assert.equal(draft(JSON.parse(JSON.stringify(d.raw)).edits).key,d.key);
 assert.deepEqual(a,[2,3]);assert.deepEqual(b,[8,3]);
 assert.throws(()=>terrainJoinRing(a,a,2));assert.throws(()=>terrainJoinRing(a,b,0));
});

test('locked canvas drags vertices without pan, ignores empty drags, supports taps and unlocks normally',async()=>{
 const {bindMapCanvas,makeView}=await import('../src/map-view.js');
 const handlers={},view=makeView();view.drawn=[];view.panLocked=true;
 const canvas={addEventListener:(name,fn)=>handlers[name]=fn,getBoundingClientRect:()=>({left:0,top:0,width:400,height:400}),setPointerCapture(){}};
 let taps=0,drags=[],ends=[];
 const orig=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=fn=>fn();
 try{
  bindMapCanvas(canvas,view,()=>{},null,null,()=>taps++,{start:p=>p.x===10?0:null,move:(d,p)=>drags.push([d,p]),end:(...args)=>ends.push(args)});
  const event=(x,y,id=1)=>({clientX:x,clientY:y,pointerId:id,pointerType:'mouse',button:0,preventDefault(){}});
  const drag=(x,y,X,Y)=>{handlers.pointerdown(event(x,y));handlers.pointermove(event(X,Y));handlers.pointerup(event(X,Y));};
  drag(10,10,30,40);
  assert.deepEqual(drags,[[0,{x:30,y:40}]]);assert.deepEqual(ends,[[0,false,true]]);
  assert.equal(view.dx,0);assert.equal(view.dy,0);assert.equal(taps,0);
  drag(50,50,80,80);assert.equal(taps,0);assert.equal(view.dx,0);
  handlers.pointerdown(event(50,50));handlers.pointerup(event(50,50));assert.equal(taps,1);
  handlers.wheel({...event(50,50),deltaY:-100});assert.equal(view.zoom,1);
  handlers.pointerdown(event(10,10));handlers.pointermove(event(30,40));handlers.pointercancel(event(30,40));assert.deepEqual(ends.at(-1),[0,true,true]);
  view.panLocked=false;drag(50,50,80,90);assert.equal(view.dx,30);assert.equal(view.dy,40);
 }finally{globalThis.requestAnimationFrame=orig;}
});
