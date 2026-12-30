// Display-only corrections to the CC BY 4.0 Open GTA 6 Map snapshot.
// The official map was used to check broad geography, not digitized or
// embedded. Source polygons and the routing graph remain untouched.
// Fingerprints prevent applying these corrections to unrelated geometry.
import {boundsOf} from './map-engine.js';

import {geometryFingerprint} from './map-quality.js';
export {geometryFingerprint};
const reviewedHoles=new Map([
  ['2bd758d1','Waning Sands: urban land gap with 20 mapped roads and ground POIs'],
  ['a4ba7fe5','Catalan Island: missing developed area with streets and ground POIs'],
  ['25e1e3af','Vespucci Island: missing developed area with street and vehicle spawns'],
  ['60e5c595','Vespucci Island: missing street-side tip']
]);
// Local street clusters in the two damaged bay neighborhoods. The nearby
// ground-level car spawns and buildings corroborate land. The hull is only
// an approximate developed-area envelope, not a surveyed shoreline.
const reviewedBlocks=[
  {name:'Bay islands: western street block',roads:['c56695f4','24736cf8','e0b78b01','41cad95a','29046c33','fd1ce7ca','7a1ae96d'],clip:[516.4,472.5,523.4,476.7],padding:.48},
  {name:'Bay islands: eastern street block',roads:['1a989ae6','ffa37cad','ce57129e'],clip:[538.5,467.5,542.5,472.05],padding:.48}
];
// Two additional independently reviewed developed blocks. The reference
// confirmed land at the named landmarks, not their exact shorelines. These
// clipped envelopes use only existing community street geometry.
const urbanCoverageBlocks=[
  {name:'Rockridge: developed street block near Bump & Grind Coffee',guard:'b6b6a81a',roads:['8ba30012','1b632346','76e30a33','8ee4e26d','28e0b3b5','e5fc6633','7f56a989'],clip:[465.7,484.7,475.96,488.4],padding:.42},
  {name:'Washington Beach: developed block near Pay n Spray',guard:'329ca11c',roads:['f1c9a78b','38108cb6','66ff477c','a7e39123'],clip:[557.1,442.8,559.94,446.4],padding:.4}
];
const crossingRoads=new Set(['59e715fc','a91a813e','6ed8ebd','3c2416f8','4335a974']);
const within=([x,y],[x0,y0,x1,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
function hull(points){
  const a=[...new Map(points.map(p=>[p.join(','),p])).values()].sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
  if(a.length<3)return [];
  const cross=(o,p,q)=>(p[0]-o[0])*(q[1]-o[1])-(p[1]-o[1])*(q[0]-o[0]);
  const half=list=>{const h=[];for(const p of list){while(h.length>1&&cross(h.at(-2),h.at(-1),p)<=0)h.pop();h.push(p);}return h.slice(0,-1);};
  return [...half(a),...half([...a].reverse())];
}
function localEnvelope(points,padding){
  // Buffer the observed street extent, not any bridge or water route.
  return hull(points.flatMap(([x,y])=>Array.from({length:8},(_,i)=>[x+Math.cos(i*Math.PI/4)*padding,y+Math.sin(i*Math.PI/4)*padding])));
}
function makePatch(ring,name,estimated=false){return {name,estimated,rings:[ring],b:boundsOf(ring),layer:'urban'};}
export function reviewedMapRepairs(geometry){
  const patches=[],crossings=[];
  if(geometry?.source!=='open')return {patches,crossings};
  const seen=new Set();
  for(const poly of [...(geometry.land||[]),...(geometry.surface||[]).filter(p=>p.layer==='shallow')]){
    // Inner rings only. Never treat an actual island or complete lake as a gap.
    for(const ring of poly.rings.slice(1)){
      const key=geometryFingerprint(ring),name=reviewedHoles.get(key);
      if(name&&!seen.has(key)){seen.add(key);patches.push(makePatch(ring,name));}
    }
  }
  // Only apply the independently reviewed local blocks while their original
  // land mask AND all source roads still match the audited snapshot.
  const guards=new Set(urbanCoverageBlocks.map(b=>b.guard)),present=new Set();
  for(const poly of geometry.land||[])for(const ring of poly.rings){
    const b=boundsOf(ring);if(b.minX>561||b.maxX<465||b.minY>489||b.maxY<442)continue;
    const key=geometryFingerprint(ring);if(guards.has(key))present.add(key);
  }
  for(const block of urbanCoverageBlocks){
    if(!present.has(block.guard))continue;
    const matches=new Map(),needs=new Set(block.roads);
    for(const r of geometry.roads||[]){
      if(!['street','minor'].includes(r.kind)||!r.coords.some(p=>within(p,block.clip)))continue;
      const key=geometryFingerprint(r.coords);if(needs.has(key))matches.set(key,r.coords);
    }
    if(!block.roads.every(key=>matches.has(key)))continue;
    const ring=localEnvelope(block.roads.flatMap(key=>matches.get(key).filter(p=>within(p,block.clip))),block.padding);
    if(ring.length>=3)patches.push(makePatch(ring,block.name,true));
  }
  // If the exact reviewed bay mask has changed, let the new source stand on
  // its own instead of layering old inferred blocks over updated coastlines.
  if(!['a4ba7fe5','25e1e3af','60e5c595'].every(key=>seen.has(key)))return {patches,crossings};
  const needs=new Set([...reviewedBlocks.flatMap(b=>b.roads),...crossingRoads]),roads=new Map();
  for(const r of geometry.roads||[]){
    const b=boundsOf(r.coords);
    if(b.minX>556||b.maxX<500||b.minY>480||b.maxY<465)continue;
    const key=geometryFingerprint(r.coords);
    if(needs.has(key))roads.set(key,r.coords);
  }
  for(const block of reviewedBlocks){
    if(!block.roads.every(key=>roads.has(key)))continue;
    const points=block.roads.flatMap(key=>roads.get(key).filter(p=>within(p,block.clip)));
    const ring=localEnvelope(points,block.padding);
    if(ring.length>=3)patches.push(makePatch(ring,block.name,true));
  }
  // Highlight only the existing mapped causeway segments through the bay.
  for(const key of crossingRoads){
    let line=[];
    const flush=()=>{if(line.length>1)crossings.push({coords:line,b:boundsOf(line)});line=[];};
    for(const p of roads.get(key)||[]){if(within(p,[502,463,556,480]))line.push(p);else flush();}
    flush();
  }
  return {patches,crossings};
}
