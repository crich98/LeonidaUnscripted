import test from 'node:test';
import assert from 'node:assert/strict';
import {clusterPoints,zoomAt,makeView,routeBounds,drawMapScene,CATEGORY_MARKS} from '../src/map-view.js';
test('markers cluster without losing IDs and map layer defaults differ by page',()=>{
 const a=clusterPoints([{p:{id:'one'},sx:10,sy:10},{p:{id:'two'},sx:20,sy:20},{p:{id:'three'},sx:50,sy:50}]);
 assert.equal(a.length,2);assert.deepEqual(a[0].items.map(x=>x.p.id),['one','two']);assert.equal(a[0].sx,15);
 assert.equal(makeView('director').layers.points,false);assert.equal(makeView('atlas').layers.points,true);assert.ok(CATEGORY_MARKS.stunt);
});
test('pointer-centered zoom preserves the selected map coordinate and routes are fitted tightly',()=>{
 const view=makeView();zoomAt(view,2,300,200,400,400);assert.equal(view.zoom,2);assert.equal(view.dx,-100);assert.equal(view.dy,0);
 const b=routeBounds({waypoints:[{projected:[0,0]},{projected:[10,3]}]});assert.equal(b.maxX-b.minX,18);assert.equal(b.maxY-b.minY,18);
});
test('canvas atlas renders large selectable markers and honors point layer toggle',()=>{
 const ctx=new Proxy({measureText:s=>({width:String(s).length*6}),canvas:{width:500}},{get:(o,k)=>k in o?o[k]:(()=>{})});
 const canvas={width:0,height:0,getBoundingClientRect:()=>({width:500,height:400}),getContext:()=>ctx};
 const p={id:'p',name:'Stunt',type:'stunt',x:12,y:18,source:'open',coordinateSpace:'native'};
 const data={points:[p]},view=makeView('atlas');
 drawMapScene(canvas,data,view);assert.equal(view.drawn.length,1);assert.ok(view.drawn[0].r>=14);
 view.layers.points=false;drawMapScene(canvas,data,view);assert.equal(view.drawn.length,0);
});

test('whole map framing keeps north, south and offshore islands visible on desktop and phone',async()=>{
 const {readFile}=await import('node:fs/promises'),{mapIndex,mapTransform}=await import('../src/map-view.js');
 const d=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8')),idx=mapIndex(d.geometry);
 assert.equal(idx.land.length,762);assert.equal(idx.land.reduce((n,p)=>n+p.rings.length,0),2116);
 for(const [w,h] of [[880,780],[375,520],[770,1150]]){
  const {xy}=mapTransform(idx.bounds,w,h,makeView('director'));
  for(const polygon of idx.land)for(const [x,y] of polygon.rings[0].map(xy))assert.ok(x>=0&&x<=w&&y>=0&&y<=h,'a coastline point was cropped');
 }
});
test('a partial Open Map refresh cannot erase a complete bundled coastline',async()=>{
 const {completeGeometryLayers}=await import('../src/map-engine.js');const fallback={source:'open',land:[{rings:[[[0,0],[1,0],[0,1]]]}],surface:[{layer:'park'}],roads:[{kind:'street'}]};
 const partial={source:'open',roads:[{kind:'highway'}],land:[],surface:[]};const result=completeGeometryLayers(partial,fallback);
 assert.equal(result.land,fallback.land);assert.equal(result.surface,fallback.surface);assert.equal(result.roads,partial.roads);assert.equal(completeGeometryLayers(null,fallback),fallback);
 const unknown={source:'other',roads:[]};assert.equal(completeGeometryLayers(unknown,fallback),unknown);
});

test('terrain palette is keyed to actual source land-cover classes and can be turned off',async()=>{
 const {TERRAIN_PALETTE,TERRAIN_LEGEND,SURFACE_ORDER}=await import('../src/map-view.js');
 const paint=[],ctx=new Proxy({measureText:s=>({width:String(s).length*6}),canvas:{width:500},fill(rule){if(rule==='evenodd')paint.push(this.fillStyle);},fillRect(){paint.push(this.fillStyle);}},{get:(o,k)=>k in o?o[k]:(()=>{})});
 const canvas={width:0,height:0,getBoundingClientRect:()=>({width:500,height:400}),getContext:()=>ctx};
 const rings=[[[0,0],[10,0],[10,10],[0,10]]],data={points:[{id:'p',name:'P',source:'open',x:5,y:5}],geometry:{land:[{rings}],surface:['park','paved','shallow','sand','urban'].map(layer=>({layer,rings})),labels:[],roads:[]}};
 const v=makeView();drawMapScene(canvas,data,v,{showPins:false});
 assert.deepEqual(paint.slice(0,7),[TERRAIN_PALETTE.water,TERRAIN_PALETTE.shallow,TERRAIN_PALETTE.land,...SURFACE_ORDER.map(x=>TERRAIN_PALETTE[x])]);
 assert.equal(new Set(TERRAIN_LEGEND.map(([key])=>TERRAIN_PALETTE[key])).size,9);
 paint.length=0;v.layers.terrain=false;drawMapScene(canvas,data,v,{showPins:false});
 assert.deepEqual(paint,[TERRAIN_PALETTE.water,TERRAIN_PALETTE.neutral]);
});

test('reviewed terrain corrections preserve source polygons, fill only known holes, and use mapped bay streets',async()=>{
 const {readFile}=await import('node:fs/promises'),{reviewedMapRepairs,geometryFingerprint}=await import('../src/map-repairs.js');
 const d=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8')),g=d.geometry;
 const originals=g.land.reduce((n,p)=>n+p.rings.length,0);
 const repairs=reviewedMapRepairs(g);
 assert.equal(repairs.patches.length,8);
 assert.equal(repairs.patches.filter(p=>p.estimated).length,4);
 assert.deepEqual(new Set(repairs.patches.filter(p=>!p.estimated).map(p=>geometryFingerprint(p.rings[0]))),new Set(['2bd758d1','a4ba7fe5','25e1e3af','60e5c595']));
 assert.ok(repairs.crossings.length>=3);
 assert.ok(repairs.patches.some(p=>p.name.startsWith('Rockridge')&&p.estimated&&p.b.minX>465&&p.b.maxX<477));
 assert.ok(repairs.patches.some(p=>p.name.startsWith('Washington Beach')&&p.estimated&&p.b.minX>556&&p.b.maxX<561));
 assert.equal(reviewedMapRepairs({...g,roads:[]}).patches.filter(p=>p.name.startsWith('Rockridge')||p.name.startsWith('Washington Beach')).length,0);
 assert.equal(g.land.reduce((n,p)=>n+p.rings.length,0),originals);
 assert.deepEqual(reviewedMapRepairs({...g,source:'other'}),{patches:[],crossings:[]});
 const changed={...g,land:[],surface:[],roads:g.roads};
 assert.deepEqual(reviewedMapRepairs(changed),{patches:[],crossings:[]});
});

test('map pictograms distinguish individual native mechanics and reuse the same icons in the atlas',async()=>{
 const {iconKey,glyphSVG}=await import('../src/map-icons.js');
 const kinds={native_region_banks:'bank',native_region_payday_loans:'cash',native_region_pawn_shops:'pawn',native_high_end_jewelry_stores:'jewel',native_region_convenience_stores:'store',native_region_fast_food:'restaurant',native_classified_casual_street:'clothing',native_stunt_jumps:'jump',native_under_bridges:'bridge',native_knife_flights:'knife',native_base_jumps:'parachute',native_world_bus_stops:'bus',native_pay_n_spray:'spray'};
 for(const [category,key] of Object.entries(kinds)){assert.equal(iconKey({metadata:{category}}),key);assert.match(glyphSVG(key),/<svg.*viewBox="0 0 24 24"/);}
 assert.equal(iconKey({type:'vehicle',metadata:{category:'native_vehicle_model_mallard',group:'native_vehicle_planes'}}),'plane');
 assert.equal(iconKey({type:'vehicle',metadata:{category:'native_vehicle_model_xyz',group:'native_vehicle_bicycles'}}),'bike');
 assert.notEqual(glyphSVG('bank'),glyphSVG('jewel'));
});

test('regional, district, local and landmark labels appear progressively without fabricated outlines',async()=>{
 const {readFile}=await import('node:fs/promises'),{placeLabels,labelLevel}=await import('../src/map-view.js');
 const data=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8')),labels=placeLabels(data);
 assert.equal(labelLevel(.8),'region');assert.equal(labelLevel(1.3),'district');assert.equal(labelLevel(2.5),'local');assert.equal(labelLevel(4),'landmark');
 assert.ok(labels.regions.some(l=>l.name==='Grassrivers'));assert.equal(labels.districts.length,data.geometry.labels.length);
 assert.ok(labels.local.some(l=>l.name==='Downtown'&&l.approx&&l.support>=2));assert.ok(labels.local.some(l=>l.name==='Ocean Beach'));
 assert.ok(labels.local.every(l=>l.approx&&l.support>=2));assert.ok(labels.landmarks.some(l=>l.name==='Sahara Arena'));
 const tiny={points:[{id:'a',source:'open',x:5,y:5,name:'Shop - Unverified',type:'shopping',region:'R'},{id:'b',source:'open',x:6,y:6,name:'Shop - Unverified',type:'shopping',region:'R'}]};
 assert.equal(placeLabels(tiny).local.length,0,'repeated records from a single business may not invent a place');
});

test('decluttered clusters retain every source ID and separate neighboring grid cells',async()=>{
 const {markerClusters,markerLayout,clusterComposition,clusterDisplayCount}=await import('../src/map-view.js');
 const items=[
  {sx:63,sy:30,p:{id:'a',type:'shopping'}},{sx:65,sy:30,p:{id:'b',type:'food'}},
  {sx:140,sy:30,p:{id:'c',type:'shopping'}},{sx:143,sy:31,p:{id:'d',type:'vehicle'}},
  {sx:225,sy:60,p:{id:'e',type:'shopping'}}
 ];
 const clusters=markerClusters(items,64,35);
 assert.equal(clusters.length,3);
 assert.deepEqual(clusters.flatMap(c=>c.items.map(x=>x.p.id)).sort(),items.map(x=>x.p.id).sort());
 for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++)assert.ok(Math.hypot(clusters[i].sx-clusters[j].sx,clusters[i].sy-clusters[j].sy)>=35);
 const focused=markerClusters(items,64,35,'shopping');assert.deepEqual(focused.flatMap(c=>c.items.map(x=>x.p.id)).sort(),items.map(x=>x.p.id).sort());
 const focusCluster=focused.find(c=>c.items.some(x=>x.p.id==='a'));assert.equal(focusCluster.sx,63,'background points must not shift a focused location');
 const detail=clusterComposition(focusCluster.items,'shopping');assert.equal(detail.total,2);assert.equal(detail.foreground,1);assert.equal(detail.segments[0].id,'shopping');
 assert.equal(detail.groups.reduce((n,g)=>n+g.count,0),2);assert.equal(clusterDisplayCount(detail,"shopping"),1);assert.equal(clusterDisplayCount(detail,"all"),2);
 assert.ok(markerLayout(.8,19000,800,720,'clean').cellSize>markerLayout(.8,19000,800,720,'detail').cellSize);
});

test('focus emphasis dims background points without removing their hit targets',async()=>{
 const {drawMapScene}=await import('../src/map-view.js');
 const calls=[],ctx=new Proxy({measureText:s=>({width:String(s).length*6}),canvas:{width:500},fill(){calls.push(this.globalAlpha);}}, {get:(o,k)=>k in o?o[k]:(()=>{})});
 const canvas={width:0,height:0,getBoundingClientRect:()=>({width:500,height:400}),getContext:()=>ctx};
 const data={points:[{id:'one',name:'Shop',type:'shopping',source:'open',x:5,y:5},{id:'two',name:'Food',type:'food',source:'open',x:25,y:25}]};
 const v=makeView('atlas');v.emphasis='shopping';v.backgroundOpacity=.3;drawMapScene(canvas,data,v);
 assert.deepEqual(v.drawn.map(x=>x.id).sort(),['one','two']);assert.ok(calls.includes(.3));
});
