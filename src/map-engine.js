import {reviewedRoadFragment} from './map-quality.js';
// Common coordinate system: Open GTA 6 Map's documented 1024-unit square.
// Its x axis runs east and y axis south. GTA6.GG uses native game units.
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const validPair=p=>Array.isArray(p)&&finite(p[0])&&finite(p[1]);
const cleanLine=line=>Array.isArray(line)?line.filter(validPair).map(p=>[p[0],p[1]]):[];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const worldFromMercator=(lng,lat)=>[(lng+180)/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2];
export function projectPoint(p) {
  if(!p||!finite(p.x)||!finite(p.y))return null;
  if(p.source==='gg'){
    if(p.coordinateSpace==='pair'){
      const [u,v]=worldFromMercator(p.x,p.y);
      return [(24576*(256*u-127)-15872+16384)/32,(16384-(13312-24576*(256*v-127)))/32];
    }
    return [(p.x+16384)/32,(16384-p.y)/32];
  }
  if(p.source==='open'){
    if(p.coordinateSpace==='pair'){const [u,v]=worldFromMercator(p.x,p.y);return [u*8192-3072,v*8192-3072];}
    return [p.x,p.y];
  }
  return [p.x,-p.y];
}
export function isAligned(p){return p?.source==='gg'||p?.source==='open';}
function lineFeatures(raw, fallback='street') {
  const list=raw?.features??(raw?.type==='Feature'?[raw]:Array.isArray(raw)?raw:[]);
  const out=[];
  for(const feature of list){const g=feature.geometry??feature,props=feature.properties??{};const kind=String(props.kind??props.highway??feature.kind??fallback).toLowerCase();const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];for(const line of lines){const coords=cleanLine(line);if(coords.length>=2){const name=props.name??feature.name;out.push({kind,coords,...(typeof name==='string'&&name.trim()?{name:name.trim()}: {})});}}}
  return out;
}
function polygonFeatures(raw, fallback='land') {
  if(Array.isArray(raw))return raw.map(poly=>({layer:fallback,rings:Array.isArray(poly)?poly.map(cleanLine).filter(r=>r.length>=3):[]})).filter(p=>p.rings.length);
  const out=[];for(const feature of raw?.features??(raw?.type==='Feature'?[raw]:[])){const g=feature.geometry??feature,props=feature.properties??{};const layer=String(props.layer??feature.layer??fallback).toLowerCase();const polygons=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];for(const rings of polygons){if(!Array.isArray(rings))continue;const good=rings.map(cleanLine).filter(r=>r.length>=3);if(good.length)out.push({layer,rings:good});}}
  return out;
}
export function normalizeGeometry({roads,land,surface,rails,districts,labels}={}) {
  return {source:'open',license:'CC BY 4.0 — Open GTA 6 Map community vector data',roads:lineFeatures(roads),rails:lineFeatures(rails,'rail'),land:polygonFeatures(land),surface:polygonFeatures(surface,'urban').filter(p=>['urban','park','sand','paved','shallow'].includes(p.layer)),districts:Array.isArray(districts)?districts.filter(d=>d.name&&Array.isArray(d.rings)).map(d=>({name:d.name,rings:d.rings.map(cleanLine).filter(r=>r.length>=3)})):[],labels:Array.isArray(labels)?labels.filter(l=>l.name&&finite(l.x)&&finite(l.y)).map(l=>({name:l.name,x:l.x,y:l.y})):[],importedAt:new Date().toISOString()};
}

// Refreshes may return roads but omit land or terrain. For the same documented
// Open Map coordinate system, retain the bundled layer when a fetch omitted it.
export function completeGeometryLayers(geometry,fallback){
  if(!fallback?.land?.length||fallback.source!=='open')return geometry;
  if(!geometry)return fallback;
  if(geometry.source!=='open')return geometry;
  const repaired={...geometry};
  for(const key of ['land','surface','roads','rails','districts','labels'])if(!geometry[key]?.length&&fallback[key]?.length)repaired[key]=fallback[key];
  return repaired;
}
export const GEOMETRY_BASE='https://gta6.fbritoferreira.com/data/';
export async function connectGeometry(fetcher=fetch) {
  const names=['roads','land','surface','rails','districts','labels'];
  const raw=Object.fromEntries(await Promise.all(names.map(async n=>{try{const r=await fetcher(`${GEOMETRY_BASE}${n}.json`,{signal:AbortSignal.timeout(35000)});if(!r.ok)throw Error(String(r.status));return [n,await r.json()];}catch{return [n,null];}})));
  const geometry=normalizeGeometry(raw);
  if(!geometry.roads.length&&!geometry.land.length)throw Error('No road or coastline geometry could be loaded.');
  return geometry;
}
const districtRegions={'Vice City':'Vice City','Vice Beach':'Vice City','Gloriana Key':'Vice City','Hamlet':'Grassrivers','Capri':'Port Gellhorn','Key Lento':'Leonida Keys','Watson Bay':'Grassrivers','Port Gellhorn':'Port Gellhorn','Ambrosia':'Ambrosia','Waning Sands':'Mount Kalaga'};
function inRing(point,ring){let inside=false;const [x,y]=point;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
export function enrichRegions(points,geometry){
  // Open-map district outlines are approximate, not official boundaries.
  const districts=(geometry?.districts||[]).map(d=>({...d,rings:d.rings.map(r=>({r,b:boundsOf(r)}))}));
  for(const p of points){if(!isAligned(p))continue;const q=projectPoint(p);if(!q)continue;const d=districts.find(d=>d.rings.some(({r,b})=>q[0]>=b.minX&&q[0]<=b.maxX&&q[1]>=b.minY&&q[1]<=b.maxY&&inRing(q,r)));if(d){p.district=p.district||d.name;if(p.region==='Other Leonida')p.region=districtRegions[d.name]||p.region;}}
  return points;
}
export function boundsOf(coords){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const p of coords){if(!validPair(p))continue;minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}return {minX,minY,maxX,maxY};}
class Queue {
  constructor(){this.a=[];}
  push(id,f){const n={id,f};this.a.push(n);let i=this.a.length-1;while(i>0){const p=(i-1)>>1;if(this.a[p].f<=f)break;this.a[i]=this.a[p];i=p;}this.a[i]=n;}
  pop(){if(!this.a.length)return null;const first=this.a[0],last=this.a.pop();if(this.a.length){let i=0;while(i*2+1<this.a.length){let j=i*2+1;if(j+1<this.a.length&&this.a[j+1].f<this.a[j].f)j++;if(this.a[j].f>=last.f)break;this.a[i]=this.a[j];i=j;}this.a[i]=last;}return first;}
  get size(){return this.a.length;}
}
// Only join close/shared vertices, not all visually crossing roads: the source
// has no complete grade-separation, direction or lane metadata. A tolerance snap
// is a candidate connection, not proof; the renderer explicitly marks any gap.
export function buildRoadGraph(roads=[],tolerance=.22) {
  const nodes=[],cells=new Map();
  const bucket=p=>[Math.floor(p[0]/tolerance),Math.floor(p[1]/tolerance)];
  const nodeFor=p=>{const [cx,cy]=bucket(p);let best=null,bestD=tolerance;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)for(const i of cells.get(`${cx+dx},${cy+dy}`)||[]){const d=distance(p,nodes[i].p);if(d<=bestD){best=i;bestD=d;}}if(best!==null)return best;const id=nodes.length;nodes.push({p,edges:[]});const k=`${cx},${cy}`;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(id);return id;};
  const edge=(a,b,kind,coords,start,end)=>{if(a===b)return;const d=distance(nodes[a].p,nodes[b].p);if(d<.0001)return;nodes[a].edges.push({to:b,length:d,kind,coords,start,end});nodes[b].edges.push({to:a,length:d,kind,coords,start:end,end:start});};
  for(const road of roads){if(reviewedRoadFragment(road))continue;const coords=road.coords??[];let last=null,start=0;for(let i=0;i<coords.length;i++){const p=coords[i];if(!validPair(p)){last=null;continue;}const idx=nodeFor(p);if(last===null){last=idx;start=i;}else if(last!==idx){edge(last,idx,road.kind,coords,start,i);last=idx;start=i;}}}
  // Identify connected components for snap selection and fast failure.
  const components=new Int32Array(nodes.length).fill(-1),sizes=[];for(let i=0;i<nodes.length;i++){if(components[i]!==-1)continue;const id=sizes.length,queue=[i];components[i]=id;for(let q=0;q<queue.length;q++)for(const e of nodes[queue[q]].edges){if(components[e.to]===-1){components[e.to]=id;queue.push(e.to);}}sizes.push(queue.length);}
  return {nodes,roadCount:roads.length,components,sizes};
}
const routeWeight=(kind,mode)=>mode==='walk'?(kind==='highway'?8:kind==='main'?1.2:1):(kind==='highway'?.81:kind==='main'?.9:kind==='minor'?1.26:1);
// Cache a coarse spatial index per graph: mission composition checks dozens of
// candidate legs, so avoid scanning the entire graph for each snap.
const snapIndex=new WeakMap();
function nearestNodes(graph,p,max=9){
  let idx=snapIndex.get(graph);const cell=8;
  if(!idx){idx=new Map();for(let i=0;i<graph.nodes.length;i++){const n=graph.nodes[i];if(!n.edges.length)continue;const k=`${Math.floor(n.p[0]/cell)},${Math.floor(n.p[1]/cell)}`;if(!idx.has(k))idx.set(k,[]);idx.get(k).push(i);}snapIndex.set(graph,idx);}
  const byComponent=new Map();
  for(let x=Math.floor((p[0]-max)/cell);x<=Math.floor((p[0]+max)/cell);x++)for(let y=Math.floor((p[1]-max)/cell);y<=Math.floor((p[1]+max)/cell);y++)for(const i of idx.get(`${x},${y}`)||[]){const n=graph.nodes[i],d=distance(p,n.p);if(d>max)continue;const c=graph.components[i],known=byComponent.get(c);if(!known||d<known.d)byComponent.set(c,{id:i,d,c});}
  return byComponent;
}
export function routeBetween(graph,start,end,{mode='drive',maxSnap=9}={}) {
  if(!validPair(start)||!validPair(end)||!graph?.nodes?.length)return {status:'unrouted',reason:'Road graph or coordinates unavailable.',path:[]};
  const aC=nearestNodes(graph,start,maxSnap),bC=nearestNodes(graph,end,maxSnap);let a=null,b=null,score=Infinity;for(const [c,v] of aC){const w=bC.get(c);if(w&&v.d+w.d<score){a=v;b=w;score=v.d+w.d;}}
  if(!a||!b)return {status:'unrouted',reason:'No connected roads within waypoint snap radius.',path:[start,end]};
  const nodes=graph.nodes,prev=new Int32Array(nodes.length).fill(-1),cost=new Float64Array(nodes.length).fill(Infinity),visited=new Uint8Array(nodes.length),prevEdge=new Array(nodes.length),q=new Queue();
  cost[a.id]=0;q.push(a.id,distance(nodes[a.id].p,nodes[b.id].p)*.8);
  while(q.size){const {id}=q.pop();if(visited[id])continue;visited[id]=1;if(id===b.id)break;for(const edge of nodes[id].edges){if(visited[edge.to])continue;const c=cost[id]+edge.length*routeWeight(edge.kind,mode);if(c<cost[edge.to]){cost[edge.to]=c;prev[edge.to]=id;prevEdge[edge.to]=edge;q.push(edge.to,c+distance(nodes[edge.to].p,nodes[b.id].p)*.8);}}}
  if(!Number.isFinite(cost[b.id]))return {status:'unrouted',reason:'No connected path in the community road network.',path:[start,end]};
  const path=[];let cursor=b.id;for(let i=0;i<=nodes.length&&cursor>=0;i++){path.push(nodes[cursor].p);if(cursor===a.id)break;cursor=prev[cursor];}path.reverse();
  let length=0;for(let i=1;i<path.length;i++)length+=distance(path[i-1],path[i]);
  // A snap on the same tiny component is not a credible multi-stop route.
  if(path.length<2&&distance(start,end)>1)return {status:'unrouted',reason:'Both waypoints could only snap to the same road vertex.',path:[start,end]};
  // Draw only segments actually present in the source, not the simplified graph
  // representatives. A change of polyline at a tolerance-snapped vertex is a
  // dashed directional link; it is never drawn as a verified road connection.
  const edgePath=[];for(let cursor=b.id;cursor!==a.id&&prevEdge[cursor];cursor=prev[cursor])edgePath.push(prevEdge[cursor]);edgePath.reverse();
  const roadPaths=[],junctionGaps=[];let current=[];
  for(const e of edgePath){const piece=e.coords.slice(Math.min(e.start,e.end),Math.max(e.start,e.end)+1);if(e.start>e.end)piece.reverse();if(!piece.length)continue;
    if(current.length&&distance(current.at(-1),piece[0])>1e-7){junctionGaps.push([current.at(-1),piece[0]]);roadPaths.push(current);current=[];}
    if(!current.length)current.push(piece[0]);current.push(...piece.slice(1));}
  if(current.length)roadPaths.push(current);
  const first=roadPaths[0]?.[0]??path[0],last=roadPaths.at(-1)?.at(-1)??path.at(-1);
  return {status:'routed',reason:junctionGaps.length?'Mapped road segments with approximate junction connections; follow in-game roads at dashed gaps.':'Community road geometry; access and grade separation not game-verified.',path,roadPaths,junctionGaps,connectors:[[start,first],[last,end]],length,lengthGameUnits:Math.round(length*32),snapDistances:[a.d,b.d]};
}
export function createRoutePlan(points,geometry,{mode='drive',graph=null}={}) {
  const waypoints=points.map((p,i)=>({...p,projected:projectPoint(p),number:i+1}));
  const legs=[];const routingGraph=graph??buildRoadGraph(geometry?.roads||[]);
  for(let i=1;i<waypoints.length;i++){
    const a=waypoints[i-1],b=waypoints[i];const travel=b.legMode||mode;
    if(!a.projected||!b.projected){legs.push({status:'unrouted',reason:'Coordinates unavailable.',path:[],mode:travel,from:a.name,to:b.name,index:i-1});continue;}
    const result=travel==='air'||travel==='water'?{status:travel,reason:travel==='air'?'Directional flight waypoint; no verified altitude or flight corridor clearance.':'Directional water waypoint; no verified navigable channel or access.',path:[a.projected,b.projected]}:isAligned(a)&&isAligned(b)?routeBetween(routingGraph,a.projected,b.projected,{mode:travel==='walk'||travel==='bike'?'walk':'drive',maxSnap:b.activity?(travel==='walk'?4:7):9}):{status:'unrouted',reason:'Unaligned coordinate source.',path:[a.projected,b.projected]};
    legs.push({...result,mode:travel==='transit'?'road corridor (not transit itinerary)':travel,from:a.name,to:b.name,index:i-1});
  }
  return {waypoints,legs,mode,computed:legs.filter(l=>l.status==='routed').length};
}
