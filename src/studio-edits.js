import {geometryFingerprint,roadLength} from './map-quality.js';
import {boundsOf} from './map-engine.js';
import {openRing,pointInPolygon,unionTerrainPolygons} from './studio-topology.js?v=0.6.11';
import buildingData from './building-footprints.js';
export const buildingFootprints=g=>g?.source==='open'&&g?.surface?.length?buildingData.footprints:[];
export const STUDIO_KEY='lu:map-studio-v1';
export const ROAD_TYPES=['highway','main','street','minor'];
export const TERRAIN_TYPES=['land','water','park','urban','sand','paved','inland','shallow','building'];
const snapshotCache=new WeakMap();
export function studioSnapshot(g){
  if(!snapshotCache.has(g)){
    const raw=JSON.stringify([g.source,g.roads,g.land,g.surface]);
    snapshotCache.set(g,raw.length+':'+geometryFingerprint(raw));
  }
  return snapshotCache.get(g);
}
export const emptyStudio=g=>({schema:'leonida-map-studio-v1',snapshot:studioSnapshot(g),edits:[]});
export function roadKey(r){return r.studioId||'draft:'+geometryFingerprint(r.coords);}
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=-256&&n<=1280);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function intersects(a,b,c,d){
 if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))return false;
 const on=(p,q,r)=>Math.abs(cross(p,q,r))<1e-10&&r[0]>=Math.min(p[0],q[0])-1e-10&&r[0]<=Math.max(p[0],q[0])+1e-10&&r[1]>=Math.min(p[1],q[1])-1e-10&&r[1]<=Math.max(p[1],q[1])+1e-10;
 return (cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
export function validateRing(r,max=500){
 if(!Array.isArray(r)||r.length<3||r.length>max||!r.every(point))throw Error('Draw 3–'+max+' valid points.');
 if(new Set(r.map(p=>p.join(','))).size!==r.length)throw Error('Remove duplicate vertices.');
 let area=0;
 for(let i=0;i<r.length;i++){
   const j=(i+1)%r.length;area+=r[i][0]*r[j][1]-r[j][0]*r[i][1];
   for(let k=i+1;k<r.length;k++){const l=(k+1)%r.length;if(j===k||l===i)continue;if(intersects(r[i],r[j],r[k],r[l]))throw Error('Shape crosses itself. Move the points to form a simple outline.');}
 }
 if(Math.abs(area)<.00001)throw Error('Shape must enclose an area.');
 return r;
}
// Stable shape IDs cover the original map and draft-created polygons.
export function studioShape(g,prepared,key,includeHidden=false){
 if(!includeHidden&&prepared.hiddenShapes?.has(key))return null;
 if(prepared.shapes?.has(key))return prepared.shapes.get(key);
 const h=/^hole:land:(\d+):(\d+)$/.exec(key);
 if(h){const parent='land:'+h[1],j=Number(h[2]),r=g.land?.[Number(h[1])]?.rings?.[j];if(!j||!r||prepared.hiddenShapes?.has(parent))return null;return {key,fill:'inland',placement:'hole:'+parent,rings:[prepared.rings.get(parent+':'+j)?.ring||openRing(r)]};}
 const m=/^(land|surface|buildings):(\d+)$/.exec(key);if(!m)return null;
 const [,layer,i]=m,p=(layer==='buildings'?buildingFootprints(g):g[layer])?.[Number(i)];if(!p)return null;
 const rings=p.rings.flatMap((r,j)=>prepared.hiddenShapes?.has('hole:'+key+':'+j)?[]:[prepared.rings.get(key+':'+j)?.ring||openRing(r)]);
 for(const s of prepared.shapes?.values()||[])if(s.placement==='hole:'+key&&!prepared.hiddenShapes.has(s.key))rings.push(...s.rings);
 return {key,fill:layer==='land'?'land':p.layer,placement:layer,rings};
}
function polygonBounds(rings){return boundsOf(rings[0]);}
function mergePlacement(a,b,fill){
 if(!a||!b)throw Error('One of the selected shapes is missing.');
 if(!TERRAIN_TYPES.includes(fill))throw Error('Choose a valid result fill.');
 if(a.placement.startsWith('hole:')||b.placement.startsWith('hole:')){
  if(a.placement!==b.placement||fill!=='inland')throw Error('Enclosed water holes can only merge with water holes in the same landmass. To change its terrain, draw a fill over it.');
  return a.placement;
 }
 // Preserve the original terrain layer for unchanged fills. Recoloring a
 // union is an explicit overlay, so the chosen fill remains visible.
 if(a.fill!==fill||b.fill!==fill)return 'overlay';
 return a.placement===b.placement?a.placement:a.placement==='overlay'?b.placement:b.placement==='overlay'?a.placement:'overlay';
}
export function mergeStudioShapes(g,prepared,keys,id,fill){
 if(!Array.isArray(keys)||keys.length!==2||keys[0]===keys[1])throw Error('Choose two different shapes.');
 const [a,b]=keys.map(k=>studioShape(g,prepared,k));fill=fill??a?.fill;
 mergePlacement(a,b,fill);
 return {id,type:'merge',sources:[...keys],fill,rings:unionTerrainPolygons(a.rings,b.rings)};
}
export function prepareStudioEdits(g,raw,catalog){
 if(!raw)return null;
 if(raw.schema!=='leonida-map-studio-v1'||raw.snapshot!==studioSnapshot(g)||!Array.isArray(raw.edits)||raw.edits.length>1000)throw Error('Edit file does not match this map snapshot or is invalid.');
 const roads=new Map(),terrain=[],links=[],rings=new Map(),ids=new Set(),edits=[],shapes=new Map(),hiddenShapes=new Set();
 const staged={rings,shapes,hiddenShapes};
 for(const e of raw.edits){
  if(!e||typeof e.id!=='string'||e.id.length>100||ids.has(e.id))throw Error('Invalid or duplicate edit ID.');
  ids.add(e.id);
  if(e.type==='terrain'){
   if(!TERRAIN_TYPES.includes(e.fill))throw Error('Unknown terrain type.');
   validateRing(e.ring,6000);const ring=e.ring.map(p=>[...p]);const shape={key:'terrain:'+e.id,rings:[ring],b:boundsOf(ring),fill:e.fill,placement:'overlay'};shapes.set(shape.key,shape);terrain.push(shape);edits.push({id:e.id,type:e.type,fill:e.fill,ring});
  }else if(e.type==='merge'){
   if(!Array.isArray(e.sources)||e.sources.length!==2||e.sources[0]===e.sources[1]||!e.sources.every(k=>typeof k==='string'))throw Error('Merge requires two different source shapes.');
   const [a,b]=e.sources.map(k=>studioShape(g,staged,k));const placement=mergePlacement(a,b,e.fill);
   if(!Array.isArray(e.rings)||!e.rings.length||e.rings.length>1000||e.rings.reduce((n,r)=>n+(Array.isArray(r)?r.length:0),0)>30000)throw Error('Invalid merged outline.');
   const result=e.rings.map(r=>validateRing(r,6000).map(p=>[...p]));
   for(const hole of result.slice(1))if(pointInPolygon(hole[0],[result[0]])!==1)throw Error('Merged hole must remain inside its outline.');
   const shape={key:'merge:'+e.id,fill:e.fill,placement,rings:result,b:polygonBounds(result)};
   e.sources.forEach(k=>hiddenShapes.add(k));shapes.set(shape.key,shape);
   if(placement==='overlay')terrain.push(shape);
   edits.push({id:e.id,type:e.type,sources:[...e.sources],fill:e.fill,rings:result});
  }else if(e.type==='link'){
   if(!ROAD_TYPES.includes(e.kind)||!Array.isArray(e.coords)||e.coords.length<2||e.coords.length>500||!e.coords.every(point)||new Set(e.coords.map(p=>p.join(','))).size!==e.coords.length)throw Error('Draw a road with 2–500 distinct points.');
   const coords=e.coords.map(p=>[...p]);links.push({coords,kind:e.kind,b:boundsOf(coords),parts:[{coords}],length:roadLength(coords),link:true,continuous:true});
   edits.push({id:e.id,type:e.type,kind:e.kind,coords});
  }else if(e.type==='ring'){
   const original=['land','surface','buildings'].includes(e.layer)&&(e.layer==='buildings'?buildingFootprints(g):g[e.layer])?.[e.polygon]?.rings?.[e.ringIndex];
   if(!original||!Number.isInteger(e.polygon)||!Number.isInteger(e.ringIndex)||geometryFingerprint(original)!==e.fingerprint)throw Error('Terrain boundary does not match the source.');
   validateRing(e.ring,6000);const ring=e.ring.map(p=>[...p]);
   const clean={id:e.id,type:e.type,layer:e.layer,polygon:e.polygon,ringIndex:e.ringIndex,fingerprint:e.fingerprint,ring};
   rings.set(e.layer+':'+e.polygon+':'+e.ringIndex,clean);edits.push(clean);
  }else if(e.type==='road'){
   const r=catalog.get(e.road);
   if(!r||geometryFingerprint(r.coords)!==e.fingerprint||!['remove',...ROAD_TYPES].includes(e.kind)||!Number.isInteger(e.start)||!Number.isInteger(e.end)||e.start<0||e.end<=e.start||e.end>=r.coords.length)throw Error('Road edit has an invalid source or section.');
   let a=roads.get(e.road);if(!a)roads.set(e.road,a=new Map());
   for(let i=e.start;i<e.end;i++)a.set(i,e.kind);
   edits.push({id:e.id,type:e.type,road:e.road,fingerprint:e.fingerprint,start:e.start,end:e.end,kind:e.kind});
  }else throw Error('Unknown edit type.');
 }
 return {raw:{schema:raw.schema,snapshot:raw.snapshot,edits},roads,terrain:terrain.filter(p=>!hiddenShapes.has(p.key)),links,rings,shapes,hiddenShapes,mergedBase:[...shapes.values()].filter(p=>['land','surface','buildings'].includes(p.placement)&&!hiddenShapes.has(p.key)),mergedHoles:[...shapes.values()].filter(p=>p.placement.startsWith('hole:')&&!hiddenShapes.has(p.key)&&!hiddenShapes.has(p.placement.slice(5))),key:geometryFingerprint(edits)};
}
export function applyStudioRoad(r,prepared){
 const overrides=prepared?.roads.get(roadKey(r));if(!overrides)return [r];
 const result=[];let start=0;
 const mode=i=>overrides.get(i)||'original';
 for(let i=1;i<=r.coords.length-1;i++){
  if(i<r.coords.length-1&&mode(i)===mode(start))continue;
  const kind=mode(start),coords=r.coords.slice(start,i+1);start=i;
  if(kind==='remove')continue;
  result.push({...r,coords,b:boundsOf(coords),parts:[{coords}],length:roadLength(coords),kind:kind==='original'?r.kind:kind,uncertain:kind==='original'?r.uncertain:null,continuous:kind==='original'?r.continuous:true});
 }
 return result;
}
export function nearestStudioRoads(roads,p,tolerance){
 const results=[];
 for(const r of roads){
  let best=Infinity,edge=-1;
  for(let i=0;i<r.coords.length-1;i++){
   const a=r.coords[i],b=r.coords[i+1],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
   const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
   const d=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
   if(d<best){best=d;edge=i;}
  }
  if(best<=tolerance)results.push({road:r,edge,d:best});
 }
 return results.sort((a,b)=>a.d-b.d).slice(0,12);
}

// A deliberately non-destructive terrain union: overlap both selected shapes
// with a user-sized connector. The original outlines remain independently editable.
export function terrainJoinRing(a,b,width){
 if(!point(a)||!point(b)||!Number.isFinite(width)||width<=0)throw Error('Select two valid join points and a positive width.');
 const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
 if(length<.0001)throw Error('Choose two different join points.');
 const ux=dx/length,uy=dy/length,h=width/2,nx=-uy*h,ny=ux*h;
 const start=[a[0]-ux*h,a[1]-uy*h],end=[b[0]+ux*h,b[1]+uy*h];
 return validateRing([[start[0]+nx,start[1]+ny],[end[0]+nx,end[1]+ny],[end[0]-nx,end[1]-ny],[start[0]-nx,start[1]-ny]]);
}
