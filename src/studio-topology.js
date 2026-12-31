// Planar polygon union for the editor. Original source coordinates are not
// modified. Edges are split at real intersections, interior seams discarded,
// and remaining directed edges stitched into an outer boundary and holes.
import {spatialIndex} from './map-performance.js';
import {boundsOf} from './map-engine.js';
const EPS=1e-8, snap=p=>p.map(v=>Math.round(v/EPS)*EPS), key=p=>snap(p).join(',');
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
export const signedArea=r=>r.reduce((s,p,i)=>s+cross(p,r[(i+1)%r.length]),0)/2;
export function openRing(r){const out=[];for(const p of r)if(!out.length||key(p)!==key(out.at(-1)))out.push([...p]);if(out.length>1&&key(out[0])===key(out.at(-1)))out.pop();return out;}
function polygonClassifier(rings){
 const idx=spatialIndex(rings.map(ring=>({ring,b:boundsOf(ring)})),8);
 return p=>pointInPolygon(p,idx.query(boundsNear(p)).map(x=>x.ring));
}
function orientedRings(rings){
 const opened=rings.map(openRing),idx=spatialIndex(opened.map((ring,i)=>({ring,i,b:boundsOf(ring)})),8);
 return opened.map((r,i)=>{const count=idx.query(boundsNear(r[0])).filter(x=>x.i!==i&&pointInPolygon(r[0],[x.ring])===1).length;return (signedArea(r)>0)===(count%2===0)?r:r.reverse();});
}
function onSegment(p,a,b){const d=sub(b,a),q=sub(p,a),len=Math.hypot(...d);return len>EPS&&Math.abs(cross(d,q))<=EPS*len&&dot(q,d)>=-EPS*len&&dot(sub(p,b),d)<=EPS*len;}
export function pointInPolygon(p,rings){
 let inside=false;for(const ring of rings){for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[j],b=ring[i];if(onSegment(p,a,b))return 0;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}}
 return inside?1:-1;
}
const edges=rings=>rings.flatMap(r=>r.map((a,i)=>{const b=r[(i+1)%r.length];return {a,b,d:sub(b,a),b0:boundsOf([a,b]),cuts:[0,1]};}).filter(e=>Math.hypot(...e.d)>EPS));
function cut(e,f){
 const r=e.d,s=f.d,q=sub(f.a,e.a),den=cross(r,s),rr=dot(r,r),ss=dot(s,s);
 if(Math.abs(den)>EPS*Math.sqrt(rr*ss)){const t=cross(q,s)/den,u=cross(q,r)/den;if(t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS){e.cuts.push(Math.max(0,Math.min(1,t)));f.cuts.push(Math.max(0,Math.min(1,u)));}}
 else if(Math.abs(cross(q,r))<=EPS*Math.sqrt(rr)){
  for(const p of [f.a,f.b]){const t=dot(sub(p,e.a),r)/rr;if(t>0&&t<1)e.cuts.push(t);}
  for(const p of [e.a,e.b]){const t=dot(sub(p,f.a),s)/ss;if(t>0&&t<1)f.cuts.push(t);}
 }
}
const at=(e,t)=>[e.a[0]+e.d[0]*t,e.a[1]+e.d[1]*t];
function edgeIndex(es){return spatialIndex(es.map(e=>({e,b:e.b0})),4);}
function boundsNear(p){return {minX:p[0]-EPS,minY:p[1]-EPS,maxX:p[0]+EPS,maxY:p[1]+EPS};}
export function unionTerrainPolygons(a,b){
 const ar=orientedRings(a),br=orientedRings(b);
 if([...ar,...br].reduce((n,r)=>n+r.length,0)>30000)throw Error('These outlines have too many vertices for a safe merge. Try smaller neighboring shapes.');
 if(ar.some(r=>r.length<3)||br.some(r=>r.length<3))throw Error('Select two valid polygon boundaries.');
 const A=edges(ar),B=edges(br),ai=edgeIndex(A),bi=edgeIndex(B);
 for(const e of A)for(const {e:f} of bi.query(e.b0))cut(e,f);
 const result=new Map();
 function collect(es,other,oi,first){
  const classify=polygonClassifier(other);
  for(const e of es){const cuts=[...new Set(e.cuts)].sort((a,b)=>a-b);
   for(let i=1;i<cuts.length;i++){const p=at(e,cuts[i-1]),q=at(e,cuts[i]);if(key(p)===key(q))continue;
    const m=at(e,(cuts[i-1]+cuts[i])/2),where=classify(m);
    if(where===1)continue;
    if(where===0){const coincident=oi.query(boundsNear(m)).map(x=>x.e).find(f=>onSegment(m,f.a,f.b)&&Math.abs(cross(e.d,f.d))<=EPS*Math.hypot(...e.d)*Math.hypot(...f.d));
     if(!coincident)throw Error('Ambiguous touching edges; align the vertices before merging.');
     if(dot(e.d,coincident.d)<0||!first)continue;
    }
    const u=key(p),v=key(q);result.set(u+'|'+v,{u,v,p:snap(p)});
   }
  }
 }
 collect(A,br,bi,true);collect(B,ar,ai,false);
 const outgoing=new Map(),incoming=new Map();for(const e of result.values()){if(outgoing.has(e.u)||incoming.has(e.v))throw Error('Shapes touch only at a point or have ambiguous crossings. Align a shared edge or use Fill gap first.');outgoing.set(e.u,e);incoming.set(e.v,e);}
 const rings=[];while(outgoing.size){const start=outgoing.keys().next().value,r=[];let cur=start;
  do{const e=outgoing.get(cur);if(!e)throw Error('Could not close the merged outline. No changes saved.');r.push(e.p);outgoing.delete(cur);cur=e.v;}while(cur!==start);
  if(r.length<3||Math.abs(signedArea(r))<1e-5)throw Error('Merged outline is degenerate.');
  rings.push(r);
 }
 const outer=rings.filter(r=>signedArea(r)>0);if(outer.length!==1)throw Error('Shapes must overlap or share an edge. Use Fill gap to connect separated shapes first.');
 return [outer[0],...rings.filter(r=>signedArea(r)<0)];
}
// Weld adjacent handles, retaining the target coordinates; a non-adjacent
// collapse would create a pinched, self-touching polygon instead.
export function weldVertices(r,i,j,closed=true){
 if(i===j||i<0||j<0||i>=r.length||j>=r.length)throw Error('Select two different vertices.');
 if(Math.abs(i-j)!==1&&!(closed&&Math.abs(i-j)===r.length-1))throw Error('Weld adjacent vertices; use Snap vertex to align separate boundaries.');
 if(r.length<=(closed?3:2))throw Error('This shape needs at least '+(closed?3:2)+' vertices.');
 return r.filter((_,k)=>k!==i).map(p=>[...p]);
}
