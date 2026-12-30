// Display/route quality overlay for specific disconnected source components.
// Fingerprints identify the original permitted community vectors, not new roads.
// These were reviewed against source topology and the player's screenshots,
// not verified as nonexistent in the game. Retain all original coordinates.
export function geometryFingerprint(coords){
  let h=2166136261;
  for(const c of JSON.stringify(coords))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return h.toString(16);
}
const reviewedAirport=new Set(['3f2fb9a4','c50c1d0c','dddaf36','7b2761a6','74aa8763','d89e70e0','1538e5bc','f2bba763','b9938b0b','a7173595','a98bcd2','614b75ec','50713043']);
const reviewedGloriana=new Set(['eb4384b','c083080f','9cc23eb5','eb70a757']);
const within=([x,y],a,b,c,d)=>x>=a&&x<=c&&y>=b&&y<=d;
const qualityCache=new WeakMap();
export function reviewedRoadFragment(road){
  if(!road?.coords?.length)return null;
  if(qualityCache.has(road))return qualityCache.get(road);
  const first=road.coords[0];let result=null;
  if(within(first,415,515,460,555)&&reviewedAirport.has(geometryFingerprint(road.coords)))result='Airport: disconnected community road detail';
  else if(within(first,512,542,553,580)&&reviewedGloriana.has(geometryFingerprint(road.coords)))result='Gloriana Key: disconnected community road detail';
  qualityCache.set(road,result);return result;
}
export function roadLength(coords){let length=0;for(let i=1;i<coords.length;i++)length+=Math.hypot(coords[i][0]-coords[i-1][0],coords[i][1]-coords[i-1][1]);return length;}
// Short source highway sections are drawn more lightly when their length
// approaches casing width. This retains ramps and parallel geometry without
// assigning a made-up road class, smoothing unrelated roads together, or
// widening every tiny source subdivision into a gold blob.
export function compactRoadWidth(kind,length,scale,width){
  if(kind!=='highway'&&kind!=='main')return width;
  const floor=kind==='highway'?.56:.72;
  const ratio=length*scale/(Math.max(1,width)*6);
  return width*Math.min(1,Math.max(floor,ratio));
}

// Exact geometry only. Endpoint tangents point outward from each source line.
function endpoints(road,index){
 const c=road.coords;if(c.length<2||c[0].join(',')===c.at(-1).join(','))return [];
 return [0,c.length-1].flatMap(i=>{
  const p=c[i],step=i===0?1:-1;let j=i+step;
  while(j>=0&&j<c.length&&p.join(',')===c[j].join(','))j+=step;
  if(j<0||j>=c.length)return [];
  const dx=p[0]-c[j][0],dy=p[1]-c[j][1],n=Math.hypot(dx,dy);
  return [{p,u:[dx/n,dy/n],index,kind:road.kind,end:i===0?0:1}];
 });
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const major=r=>r.kind==='highway'||r.kind==='main';
// A short source subdivision with a straight same-class continuation at both
// ends is not a short ramp. Use its normal class width, not its feature length.
export function continuousMajorRoads(roads){
 const groups=new Map(),ends=roads.map((r,i)=>major(r)&&!r.uncertain&&!reviewedRoadFragment(r)?endpoints(r,i):[]);
 for(const list of ends)for(const e of list){const k=e.p.join(',');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);}
 return new Set(ends.flatMap((list,i)=>list.length===2&&list.every(e=>groups.get(e.p.join(',')).some(f=>f.index!==i&&f.kind===e.kind&&dot(e.u,f.u)<-.85))?[i]:[]));
}
// Review hints only: reciprocal nearest, facing, same-class free ends. Do not
// mark exact junctions, tolerance-snapped joins, crossings or parallel lanes.
// The hints never change source geometry or the routing graph.
export function candidateRoadGaps(roads,{min=.22,max=.75}={}){
 const known=roads.map((r,i)=>({r,i})).filter(({r})=>!r.uncertain&&!reviewedRoadFragment(r)&&['highway','main','street','minor'].includes(r.kind));
 const vertices=new Map();
 for(const {r,i} of known)for(const p of r.coords){const k=p.join(',');const owner=vertices.get(k);if(owner===undefined)vertices.set(k,i);else if(owner!==i)vertices.set(k,-1);}
 const ends=known.flatMap(({r,i})=>endpoints(r,i)).filter(e=>vertices.get(e.p.join(','))===e.index);
 const grid=new Map(),key=(x,y)=>x+','+y;
 for(const e of ends){const k=key(Math.floor(e.p[0]/max),Math.floor(e.p[1]/max));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(e);}
 const best=new Map();
 for(const e of ends){
  let nearest=null,distance=max,ambiguous=false;
  const x=Math.floor(e.p[0]/max),y=Math.floor(e.p[1]/max);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)for(const f of grid.get(key(x+dx,y+dy))||[]){
   if(f.index===e.index||f.kind!==e.kind)continue;
   const d=Math.hypot(f.p[0]-e.p[0],f.p[1]-e.p[1]);if(d<=min||d>max)continue;
   const u=[(f.p[0]-e.p[0])/d,(f.p[1]-e.p[1])/d];
   if(dot(e.u,u)<.9||dot(f.u,u)>-.9)continue;
   if(d<distance-1e-8){nearest=f;distance=d;ambiguous=false;}else if(Math.abs(d-distance)<1e-8){if(!nearest){nearest=f;distance=d;}else ambiguous=true;}
  }
  if(nearest&&!ambiguous)best.set(e,nearest);
 }
 const result=[];
 for(const [a,z] of best){if(a.index>=z.index||best.get(z)!==a)continue;
  const p=[(a.p[0]+z.p[0])/2,(a.p[1]+z.p[1])/2];
  result.push({p,ends:[a.p,z.p],kind:a.kind,distance:Math.hypot(a.p[0]-z.p[0],a.p[1]-z.p[1]),b:{minX:p[0],maxX:p[0],minY:p[1],maxY:p[1]}});
 }
 return result;
}
