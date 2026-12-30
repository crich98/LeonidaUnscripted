import {geometryFingerprint,roadLength,reviewedRoadFragment} from './map-quality.js';
// Candidate review only: no geometry edits or routing connections.
export function auditMajorRoadClasses(roads){
const rank={minor:0,street:1,main:2,highway:3},max=.75,key=(x,y)=>Math.floor(x/max)+','+Math.floor(y/max),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const ends=roads.flatMap((r,i)=>{if(!r.coords?.length||r.uncertain||reviewedRoadFragment(r)||!(r.kind in rank)||r.coords[0].join(',')===r.coords.at(-1).join(','))return [];return [0,r.coords.length-1].flatMap((j,k)=>{const p=r.coords[j],s=k?-1:1;let z=j+s;while(z>=0&&z<r.coords.length&&dist(p,r.coords[z])<1e-9)z+=s;if(z<0||z>=r.coords.length)return [];let q=r.coords[z],d=dist(p,q);return [{i,k,p,u:[(p[0]-q[0])/d,(p[1]-q[1])/d],kind:r.kind}];})});
const grid=new Map();for(const e of ends){const k=key(...e.p);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(e)}
const best=new Map(),byRoad=new Map();
for(const e of ends){if(!byRoad.has(e.i))byRoad.set(e.i,[]);byRoad.get(e.i).push(e);const [x,y]=e.p.map(n=>Math.floor(n/max)),q=[];for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)for(const f of grid.get((x+k)+','+(y+j))||[]){if(f.i===e.i)continue;const d=dist(e.p,f.p),a=-dot(e.u,f.u);if(d>max||a<.85)continue;if(d>.001){const u=[(f.p[0]-e.p[0])/d,(f.p[1]-e.p[1])/d];if(dot(e.u,u)<.85||dot(f.u,u)>-.85)continue}q.push({f,d,a,score:d+.3*(1-a)});}
 q.sort((a,b)=>a.score-b.score);if(q.length&&(q.length===1||q[1].score-q[0].score>.03))best.set(e,q[0]);
}
const reciprocal=e=>{const v=best.get(e);return v&&best.get(v.f)?.f===e?v:null;};
let cross=[],classCandidates=[];
for(const e of ends){const v=reciprocal(e);if(!v||v.f.i<=e.i||v.f.kind===e.kind||Math.max(rank[e.kind],rank[v.f.kind])<2||v.d<=.22)continue;cross.push({ends:[e.p,v.f.p],classes:[e.kind,v.f.kind],sourceRoadFingerprints:[geometryFingerprint(roads[e.i].coords),geometryFingerprint(roads[v.f.i].coords)],distance:v.d,alignment:v.a});}
for(const [i,pair] of byRoad){if(pair.length!==2||roadLength(roads[i].coords)>10)continue;const [a,b]=pair.map(reciprocal);if(!a||!b||a.f.i===b.f.i||a.f.kind!==b.f.kind||rank[a.f.kind]<2||a.f.kind===roads[i].kind)continue; // Only promote: a lower class may be a ramp, but downgrading highway is risky.
if(rank[a.f.kind]<=rank[roads[i].kind])continue;
classCandidates.push({fingerprint:geometryFingerprint(roads[i].coords),current:roads[i].kind,proposed:a.f.kind,length:roadLength(roads[i].coords),ends:pair.map(e=>e.p),anchors:[a,b].map(x=>({fingerprint:geometryFingerprint(roads[x.f.i].coords),gap:x.d,alignment:x.a,kind:x.f.kind}))});}
return {cross,classCandidates};
}
