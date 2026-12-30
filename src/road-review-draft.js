import {geometryFingerprint,reviewedRoadFragment,roadLength} from './map-quality.js';
import {REVIEW_FEEDBACK,CLASS_HYPOTHESES,CROSS_CLASS_HYPOTHESES} from './road-review-feedback.js';
const bnds=c=>({minX:Math.min(...c.map(p=>p[0])),minY:Math.min(...c.map(p=>p[1])),maxX:Math.max(...c.map(p=>p[0])),maxY:Math.max(...c.map(p=>p[1]))});
const cache=new WeakMap();
// Pure display draft. Resolve each original source feature and exact reviewed
// endpoint before proposing a connection. Never pass these roads to routing.
export function roadReviewDraft(roads){
 if(cache.has(roads))return cache.get(roads);
 const byEndpoint=new Map();
 for(const r of roads){
  if(r.uncertain||reviewedRoadFragment(r)||r.coords.length<2)continue;
  // Only hash lines with an endpoint explicitly present in the review.
  for(const p of [r.coords[0],r.coords.at(-1)]){const k=p.join(',');if(!byEndpoint.has(k))byEndpoint.set(k,[]);byEndpoint.get(k).push(r);}
 }
 const patches=[],classes=new Map(),pending=[];
 for(const row of REVIEW_FEEDBACK){
  if(!['missing_connection','wrong_class'].includes(row.decision)){pending.push(row.id);continue;}
  const resolved=row.ends.map((p,i)=>(byEndpoint.get(p.join(','))||[]).filter(r=>r.kind===row.kind&&geometryFingerprint(r.coords)===row.sourceRoadFingerprints[i]));
  if(resolved.some(list=>list.length!==1)||resolved[0][0]===resolved[1][0])continue;
  const reclass=row.id==='G24'&&row.decision==='wrong_class';
  const kind=reclass?'highway':row.kind;
  if(reclass)for(const [r] of resolved)classes.set(r,kind);
  const coords=row.ends.map(p=>[...p]);
  patches.push({id:row.id,coords,kind,b:bnds(coords),parts:[{coords}],length:roadLength(coords),link:true,continuous:true,draft:true});
 }
 // G24 feedback explicitly asked for full continuity. The next two
 // interruptions are larger than the generic 0.75-unit limit. Only this exact
 // aligned chain is extended; its endpoint is already a pair of highways.
 if(patches.some(p=>p.id==='G24')){
  const lookup=(pt,kind,fp)=>(byEndpoint.get(pt.join(','))||[]).filter(r=>r.kind===kind&&geometryFingerprint(r.coords)===fp);
  const upstream=lookup([457.22,465.69],'main','3f388c68');
  const middle=lookup([456.19,466.44],'main','f01745fd');
  const highway=lookup([453.24,468.52],'highway','5a949530');
  if(upstream.length===1&&middle.length===1&&highway.length===1&&middle[0].coords.at(-1).join(',')==='454.59,467.56'){
   classes.set(middle[0],'highway');
   for(const [id,coords] of [['G24a',[[457.22,465.69],[456.19,466.44]]],['G24b',[[454.59,467.56],[453.24,468.52]]]]){
    patches.push({id,coords,kind:'highway',b:bnds(coords),parts:[{coords}],length:roadLength(coords),link:true,continuous:true,draft:true});
   }
  }
 }
 const result={patches,classes,pending};cache.set(roads,result);return result;
}
const classCache=new WeakMap();
// The audited hypotheses are snapshot-bound; a newer source does not get
// speculative automatic promotions. Confirm all three original features and
// both anchors; reject ambiguous fingerprints and changed/missing geometry.
export function majorClassDraft(roads){
 if(classCache.has(roads))return classCache.get(roads);
 const wanted=new Set(CLASS_HYPOTHESES.flatMap(x=>[x.fingerprint,...x.anchors.map(a=>a.fingerprint)]));
 for(const x of CROSS_CLASS_HYPOTHESES)for(const fp of x.sourceRoadFingerprints)wanted.add(fp);
 const byFingerprint=new Map(),ends=new Set([...CLASS_HYPOTHESES,...CROSS_CLASS_HYPOTHESES].flatMap(x=>x.ends.map(p=>p.join(','))));
 for(const r of roads){if(r.uncertain||reviewedRoadFragment(r)||!r.coords.length||![r.coords[0],r.coords.at(-1)].some(p=>ends.has(p.join(','))))continue;const fp=geometryFingerprint(r.coords);if(!wanted.has(fp))continue;if(byFingerprint.has(fp))byFingerprint.set(fp,null);else byFingerprint.set(fp,r);}
 const hasEnd=(r,p)=>r&&[r.coords[0],r.coords.at(-1)].some(q=>q[0]===p[0]&&q[1]===p[1]);
 const classes=new Map(),classCandidates=[];
 for(const x of CLASS_HYPOTHESES){
   const r=byFingerprint.get(x.fingerprint),anchors=x.anchors.map(a=>byFingerprint.get(a.fingerprint));
   if(!r||r.kind!==x.current||!x.ends.every(p=>hasEnd(r,p))||anchors.some((a,i)=>!a||a.kind!==x.anchors[i].kind||!hasEnd(a,x.ends[i])))continue;
   classes.set(r,x.proposed);classCandidates.push(x);
 }
 const rank={minor:0,street:1,main:2,highway:3},cross=[],patches=[];
 for(const x of CROSS_CLASS_HYPOTHESES){
   const pair=x.sourceRoadFingerprints.map(f=>byFingerprint.get(f));
   if(pair.some((r,i)=>!r||r.kind!==x.classes[i]||!hasEnd(r,x.ends[i])))continue;
   const coords=x.ends.map(p=>[...p]),kind=pair.map(r=>classes.get(r)||r.kind).sort((a,b)=>rank[b]-rank[a])[0];
   cross.push(x);patches.push({coords,kind,b:bnds(coords),parts:[{coords}],length:roadLength(coords),link:true,continuous:true,draft:true});
 }
 const result={cross,classCandidates,classes,patches};classCache.set(roads,result);return result;
}
