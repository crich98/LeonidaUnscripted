// Rendering indexes are deliberately independent of the raw road graph.
// Buckets only cull features outside the camera; source draw order is preserved.
const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minY<=b.maxY&&a.maxY>=b.minY;
export function spatialIndex(items,cell=32){
  const cells=new Map(),broad=[];
  for(let i=0;i<items.length;i++){
    const b=items[i].b; if(!Number.isFinite(b?.minX))continue;
    const x0=Math.floor(b.minX/cell),y0=Math.floor(b.minY/cell),x1=Math.floor(b.maxX/cell),y1=Math.floor(b.maxY/cell);
    if((x1-x0+1)*(y1-y0+1)>80){broad.push(i);continue;}
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const k=x+','+y;let bucket=cells.get(k);if(!bucket){bucket=[];cells.set(k,bucket);}bucket.push(i);}
  }
  return {query(b){
    const x0=Math.floor(b.minX/cell),y0=Math.floor(b.minY/cell),x1=Math.floor(b.maxX/cell),y1=Math.floor(b.maxY/cell);
    // A state-wide overview is cheaper to scan once than to gather, deduplicate
    // and sort most of the index. Preserve exact intersection semantics.
    const count=(x1-x0+1)*(y1-y0+1);
    if(count>4096||count>Math.max(16,cells.size*.65))return items.filter(g=>intersects(g.b,b));
    const indices=new Set(broad);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)for(const i of cells.get(x+','+y)||[])indices.add(i);
    return [...indices].sort((a,b)=>a-b).map(i=>items[i]).filter(g=>intersects(g.b,b));
  }};
}
function segmentDistanceSquared(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
  return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
}
// Screen-space LOD: preserve both endpoints and every bend whose error exceeds
// the tolerance. Never use simplified display geometry for route calculation.
export function simplifyDisplayLine(coords,tolerance){
  if(coords.length<=2||tolerance<=0)return coords;
  const keep=new Uint8Array(coords.length);keep[0]=keep[coords.length-1]=1;
  const stack=[[0,coords.length-1]],limit=tolerance*tolerance;
  while(stack.length){const [a,b]=stack.pop();let max=limit,k=-1;for(let i=a+1;i<b;i++){const d=segmentDistanceSquared(coords[i],coords[a],coords[b]);if(d>max){max=d;k=i;}}if(k!==-1){keep[k]=1;stack.push([a,k],[k,b]);}}
  return coords.filter((_,i)=>keep[i]);
}
const lodCache=new WeakMap();
export function displayLine(line,scale){
  const bucket=2**Math.ceil(Math.log2(Math.max(.0625,scale)));
  let levels=lodCache.get(line.coords);if(!levels){levels=new Map();lodCache.set(line.coords,levels);}
  if(!levels.has(bucket)){levels.set(bucket,simplifyDisplayLine(line.coords,.55/bucket));if(levels.size>3)levels.delete(levels.keys().next().value);}
  return levels.get(bucket);
}
const rasterCache=new WeakMap();
function makeRaster(width,height){
  if(typeof globalThis.OffscreenCanvas==='function')return new OffscreenCanvas(width,height);
  const canvas=globalThis.document?.createElement?.('canvas');
  if(!canvas?.getContext)return null;canvas.width=width;canvas.height=height;return canvas;
}
// A bounded, overscanned basemap raster can be moved with a single blit. Only
// rebuild it when the camera leaves the padded area, style changes or a new
// zoom level settles. The interactive zoom preview is temporary.
export function cachedBasemap(canvas,ctx,{geometry,w,h,dpr,scale,invert,style,interacting=false},paint){
  const [x,y]=invert(0,0),[right,bottom]=invert(w,h);
  let cache=rasterCache.get(canvas);
  const scaleMatch=c=>Math.abs(c.scale-scale)<1e-8||(interacting&&scale/c.scale>=.8&&scale/c.scale<=1.25);
  const covers=c=>x>=c.x-1e-7&&y>=c.y-1e-7&&right<=c.right+1e-7&&bottom<=c.bottom+1e-7;
  if(!cache||cache.geometry!==geometry||cache.style!==style||cache.w!==w||cache.h!==h||cache.dpr!==dpr||!scaleMatch(cache)||!covers(cache)){
    const padX=w*.23,padY=h*.23,W=w+padX*2,H=h+padY*2;
    // Cap the extra bitmap to about 16 MB per visible map. Native DPR is used
    // where practical, but an oversized 4K backing canvas is wasteful.
    const ratio=Math.min(dpr,Math.sqrt(4000000/(W*H)));
    const raster=makeRaster(Math.max(1,Math.ceil(W*ratio)),Math.max(1,Math.ceil(H*ratio))),base=raster?.getContext('2d');
    if(!base)return false;
    const x0=x-padX/scale,y0=y-padY/scale;
    base.setTransform(ratio,0,0,ratio,0,0);
    paint(base,W,H,p=>[(p[0]-x0)*scale,(p[1]-y0)*scale],{minX:x0,minY:y0,maxX:x0+W/scale,maxY:y0+H/scale});
    cache={geometry,style,w,h,dpr,scale,ratio,x:x0,y:y0,right:x0+W/scale,bottom:y0+H/scale,raster};
    rasterCache.set(canvas,cache);
  }
  const sx=Math.max(0,(x-cache.x)*cache.scale*cache.ratio),sy=Math.max(0,(y-cache.y)*cache.scale*cache.ratio);
  const sw=(right-x)*cache.scale*cache.ratio,sh=(bottom-y)*cache.scale*cache.ratio;
  ctx.drawImage(cache.raster,sx,sy,sw,sh,0,0,w,h);return true;
}

// Preserve T junctions and shared vertices at every display scale. Split only
// at identical coordinates. Never snap a crossing or add a graph edge.
export function roadDisplayParts(roads){
 const seen=new Set(),shared=new Set();
 for(const road of roads)if(!road.uncertain)for(const p of road.coords){
  const k=p.join(',');if(seen.has(k))shared.add(k);else seen.add(k);
 }
 return roads.map(road=>{
  const parts=[],c=road.coords;let start=0;
  for(let i=1;i<c.length-1;i++)if(shared.has(c[i].join(','))){
   parts.push({coords:c.slice(start,i+1)});start=i;
  }
  if(!parts.length)return [road];
  parts.push({coords:c.slice(start)});return parts;
 });
}
