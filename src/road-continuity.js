// Cartographic reconstruction only. Source features/IDs and mission routing
// remain untouched. Endpoint matches are hypotheses, not gameplay verification.
import {roadLength} from './map-quality.js';
const ranks={minor:0,street:1,main:2,highway:3};
const key=p=>p.join(',');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const bounds=c=>({minX:Math.min(...c.map(p=>p[0])),minY:Math.min(...c.map(p=>p[1])),maxX:Math.max(...c.map(p=>p[0])),maxY:Math.max(...c.map(p=>p[1]))});
const maxGap=(a,b)=>a===b?({highway:2.4,main:1.8,street:.85,minor:.55}[a]):Math.max(ranks[a],ranks[b])>=2?1.15:.55;
const cache=new WeakMap();
function grid(size){
 const cells=new Map(),cell=p=>p.map(v=>Math.floor(v/size));
 return {add(p,v){const k=key(cell(p));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(v);},
 addBox(b,v){for(let x=Math.floor(b.minX/size);x<=Math.floor(b.maxX/size);x++)for(let y=Math.floor(b.minY/size);y<=Math.floor(b.maxY/size);y++){const k=x+','+y;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(v);}},
 query(p,r){const out=new Set();for(let x=Math.floor((p[0]-r)/size);x<=Math.floor((p[0]+r)/size);x++)for(let y=Math.floor((p[1]-r)/size);y<=Math.floor((p[1]+r)/size);y++)for(const v of cells.get(x+','+y)||[])out.add(v);return out;}};
}
function endpoint(r,i,k,kind){
 const c=r.coords,p=c[k?c.length-1:0],step=k?-1:1;let q=p;
 // A short baseline resists tracing noise at the terminal vertex.
 for(let j=(k?c.length-2:1);j>=0&&j<c.length;j+=step){q=c[j];if(dist(p,q)>=.30)break;}
 const n=dist(p,q);if(n<1e-7)return null;
 return {i,k,p,u:sub(p,q).map(v=>v/n),kind,id:2*i+k};
}
function patch(coords,kind,reason){
 return {coords,kind,b:bounds(coords),parts:[{coords}],length:roadLength(coords),link:true,continuous:true,draft:true,reason};
}
export function reconstructRoads(roads,review=null,suggestions=null){
 if(cache.has(roads)&&cache.get(roads).review===review&&cache.get(roads).suggestions===suggestions)return cache.get(roads).result;
 const types=roads.map(r=>review?.classes.get(r)||suggestions?.classes.get(r)||r.kind);
 const old=[...(review?.patches||[]),...(suggestions?.patches||[])],fixed=new Set(old.flatMap(r=>[key(r.coords[0]),key(r.coords.at(-1))]));
 const points=grid(2.5),segments=grid(2),owners=new Map(),ends=[],byId=new Map();
 for(let i=0;i<roads.length;i++){
  const r=roads[i],c=r.coords;if(r.uncertain||!(types[i] in ranks)||c.length<2)continue;
  for(const p of c){const k=key(p),owner=owners.get(k);if(owner===undefined)owners.set(k,i);else if(owner!==i)owners.set(k,-1);}
  for(let j=1;j<c.length;j++){const a=c[j-1],b=c[j];if(dist(a,b)>1e-8)segments.addBox(bounds([a,b]),{i,a,b});}
  if(key(c[0])===key(c.at(-1)))continue;
  for(const k of [0,1]){const e=endpoint(r,i,k,types[i]);if(e){ends.push(e);byId.set(e.id,e);points.add(e.p,e);}}
 }
 const choices=new Map();
 // Exact or mutually facing gap endpoints. Reject sideways/parallel matches,
 // busy exact junctions, and competitors of nearly equal confidence.
 for(const a of ends){
  const candidates=[];
  for(const b of points.query(a.p,2.4)){
   if(a.i===b.i)continue;const d=dist(a.p,b.p),alignment=-dot(a.u,b.u);
   if(d>maxGap(a.kind,b.kind)||alignment<(d<.04?.76:.82))continue;
   if(d>.04){
    if(fixed.has(key(a.p))||fixed.has(key(b.p))||owners.get(key(a.p))===-1||owners.get(key(b.p))===-1)continue;
    const u=sub(b.p,a.p).map(v=>v/d);
    if(dot(a.u,u)<.85||dot(b.u,u)>-.85)continue;
   }
   candidates.push({b,d,score:d+.38*(1-alignment)+.07*Math.abs(ranks[a.kind]-ranks[b.kind])});
  }
  candidates.sort((x,y)=>x.score-y.score);
  if(candidates.length&&(candidates.length===1||candidates[1].score-candidates[0].score>.045))choices.set(a.id,candidates[0]);
 }
 const pair=new Map();
 for(const a of ends){const c=choices.get(a.id);if(c&&choices.get(c.b.id)?.b.id===a.id)pair.set(a.id,c.b);}
 const classes=new Map();
 // Follow entire short lower-class chains between two matching major anchors,
 // instead of treating every single vector fragment as a separate road type.
 for(const a of ends){
  const rank=ranks[a.kind];if(rank<2)continue;
  let next=pair.get(a.id),chain=[],length=0,seen=new Set([a.i]);
  while(next&&!seen.has(next.i)&&ranks[next.kind]<rank&&chain.length<6){
   seen.add(next.i);chain.push(next.i);length+=roadLength(roads[next.i].coords);
   if(length>24)break;next=pair.get(next.id^1);
  }
  if(!chain.length||length>24||!next||seen.has(next.i)||next.kind!==a.kind)continue;
  for(const i of chain)if(!classes.has(roads[i])||ranks[classes.get(roads[i])]<rank)classes.set(roads[i],a.kind);
 }
 const kind=e=>classes.get(roads[e.i])||e.kind;
 const patches=[],used=new Set(),stats={corridorGaps:0,junctionGaps:0,promotions:classes.size};
 for(const a of ends){
  const b=pair.get(a.id);if(!b||a.id>b.id)continue;
  used.add(a.id);used.add(b.id);
  const d=dist(a.p,b.p);if(d<.04||fixed.has(key(a.p))||fixed.has(key(b.p)))continue;
  // Prefer the lower rank at a real hierarchy transition. Reclassified
  // corridors have matching kinds and receive the full corridor style.
  const k=ranks[kind(a)]<=ranks[kind(b)]?kind(a):kind(b);
  patches.push(patch([a.p,b.p],k,'Facing road endpoints'));stats.corridorGaps++;
 }
 // T junctions: extend a dangling endpoint only along its existing tangent
 // until it meets an actually mapped transverse segment. No parallel snaps,
 // road crossings without an endpoint, or arbitrary point-to-point bridges.
 for(const a of ends){
  if(used.has(a.id)||fixed.has(key(a.p))||owners.get(key(a.p))===-1)continue;
  const limit=kind(a)==='highway'?.6:kind(a)==='main'?.9:kind(a)==='street'?.66:.48;
  let best=null,already=false;
  for(const s of segments.query(a.p,limit)){
   if(s.i===a.i)continue;
   const v=sub(s.b,s.a),len=Math.hypot(...v),delta=sub(s.a,a.p),den=cross(a.u,v);
   const t=Math.max(0,Math.min(1,dot(sub(a.p,s.a),v)/(len*len)));
   if(dist(a.p,[s.a[0]+t*v[0],s.a[1]+t*v[1]])<.04){already=true;break;}
   if(Math.abs(den)/len<.48)continue;
   const d=cross(delta,v)/den,along=cross(delta,a.u)/den;
   if(d<.04||d>limit||along<0||along>1)continue;
   // No guessed highway-to-local junctions (potential grade separation).
   const target=classes.get(roads[s.i])||types[s.i];
   if(Math.max(ranks[kind(a)],ranks[target])===3&&Math.min(ranks[kind(a)],ranks[target])<2)continue;
   if(!best||d<best.d)best={d,p:[a.p[0]+a.u[0]*d,a.p[1]+a.u[1]*d]};
  }
  if(already||!best)continue;
  patches.push(patch([a.p,best.p.map(v=>Math.round(v*100000)/100000)],kind(a),'Mapped junction extension'));stats.junctionGaps++;
 }
 const result={classes,patches,stats};cache.set(roads,{review,suggestions,result});return result;
}
