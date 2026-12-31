import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconstructRoads} from '../src/road-continuity.js';
import {roadContinuityLayer} from '../src/road-continuity-layer.js';
import {mapIndex,makeView,studioRoadCatalog} from '../src/map-view.js';
import {roadKey} from '../src/studio-edits.js';
const r=(kind,coords)=>({kind,coords});
test('corridor reconstruction promotes multi-fragment through routes, not side streets',()=>{
 const roads=[r('highway',[[0,0],[3,0]]),r('street',[[3,0],[4,0]]),r('main',[[4,0],[5,0]]),r('highway',[[5,0],[8,0]]),r('street',[[4,0],[4,2]])];
 const before=JSON.stringify(roads),result=reconstructRoads(roads);
 assert.equal(result.classes.get(roads[1]),'highway');assert.equal(result.classes.get(roads[2]),'highway');assert.ok(!result.classes.has(roads[4]));
 assert.equal(JSON.stringify(roads),before);
});
test('short facing gaps and true T junctions receive display extensions; parallel lines and crossings do not',()=>{
 const roads=[r('main',[[0,0],[2,0]]),r('main',[[3,0],[5,0]]),r('street',[[0,4],[2,4]]),r('street',[[2.5,3],[2.5,5]]),r('street',[[0,8],[2,8]]),r('street',[[0,8.3],[2,8.3]]),r('street',[[0,12],[4,12]]),r('street',[[2,11],[2,13]])];
 const out=reconstructRoads(roads);
 assert.ok(out.patches.some(p=>p.reason==='Facing road endpoints'&&p.coords[0][1]===0));
 assert.ok(out.patches.some(p=>p.reason==='Mapped junction extension'&&p.coords[1][0]===2.5));
 assert.ok(!out.patches.some(p=>p.coords[0][1]>=8));
});
test('snapshot-bound generated repairs are indexed and editable but not part of source navigation',()=>{
 const g=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url))).geometry;
 const before=JSON.stringify(g.roads),ix=mapIndex(g),layer=roadContinuityLayer(ix.roads);
 assert.equal(layer.valid,true);assert.deepEqual(layer.stats,{corridorGaps:54,junctionGaps:1387,promotions:37,excludedWater:3,excludedBuildings:0});
 assert.equal(layer.patches.length,1441);assert.ok(layer.patches.every(p=>p.draft&&p.length<=2.4));
 const catalog=studioRoadCatalog(ix);assert.ok(layer.patches.every(p=>catalog.has(roadKey(p))));
 assert.equal(JSON.stringify(g.roads),before);assert.equal(g.roads.length,6337);
 const modified=ix.roads.map((r,i)=>i? r:{...r,kind:r.kind==='street'?'main':'street'});
 assert.equal(roadContinuityLayer(modified).valid,false);assert.equal(roadContinuityLayer(modified).patches.length,0);
 assert.equal(makeView().layers.reconstructedRoads,true);assert.equal(makeView().layers.originalRoads,false);
});
