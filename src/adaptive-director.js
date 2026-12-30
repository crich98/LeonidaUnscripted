// Branching, surprise objectives and recovery. Every option is an actual
// map-grounded mutation of the remaining plan, audited before being offered
// and again on acceptance. Completed objectives are never rewritten.
import {ACTIVITIES,STUNT_IDS,SIDE_HITS,ROBBERY_ACTIVITIES,stageStep,available,permitted,travelLeg,routeOk,waypoint,distance,orderByNear,refreshFeasibility,validateCompatibility,offerGameplayComplication,offerDetour} from './director-engine.js';
import {spawnAccess} from './spawn-access.js';
import {locationDetails,secondaryFitsBound} from './location-details.js';
import {difficultyFor,rateMission} from './difficulty.js';
const rngPick=(a,r)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
const shuffle=(a,r)=>{let v=[...a];for(let i=v.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[v[i],v[j]]=[v[j],v[i]];}return v;};
const flexible={routine:['coffee','shop','leisure','photo'],explore:['photo','collect','leisure','coffee','basejump'],road:['jump'],delivery:['delivery'],flight:['bridge','knife'],water:['fish','water-view'],pressure:[]};
const surprises={routine:['coffee','photo','shop','leisure'],explore:['collect','photo','leisure','basejump'],road:['jump'],delivery:['delivery'],flight:['bridge','knife'],water:['fish','water-view'],pressure:['jump','bridge','knife']};
export const activeBranch=m=>m?.branches?.find(b=>b.status==='offered')||null;
const currentIndex=m=>m.stages.findIndex(st=>!m.steps.find(s=>s.id===st.id)?.done);
function locked(m,idx){return m.complications.some(e=>['offered','accepted'].includes(e.status)&&(e.insertBefore===idx||e.targetStageId===m.stages[idx]?.id));}
function canChangeActivity(m,old,id){if(old.activityId===id)return true;if(STUNT_IDS.has(old.activityId)&&!STUNT_IDS.has(id))return false;if(!flexible[m.profile]?.includes(old.activityId)||!flexible[m.profile]?.includes(id))return false;if(m.profile==='flight'&&m.settings.flightStunt!=='any')return false;if(m.profile==='road'&&old.activityId==='jump'&&!m.stages.some(st=>st.id!==old.id&&st.activityId==='jump'))return false;if(m.profile==='water'&&old.activityId==='fish'&&!m.stages.some(st=>st.id!==old.id&&st.activityId==='fish'))return false;return true;}
function eventPoints(m){return m.complications.flatMap(e=>[e.waypoint?.id,...(e.extraWaypoints||[]).map(p=>p.id)]).filter(Boolean);}
function createOption(m,idx,kind,activityId,p,context){
  const s=m.settings,old=m.stages[idx],a=ACTIVITIES[activityId];if(SIDE_HITS.has(activityId)&&(m.profile!=='pressure'||s.sideBusinessHits===false||m.conditionIds?.some(c=>['low-profile','lawful'].includes(c))))return null;
  if(!a||!old||!available(p,s,context)||!permitted(a,s)||!a.match(p,s)||locked(m,idx))return null;
  if(kind==='replace'&&old.requireSecondary&&(activityId!==old.activityId||!secondaryFitsBound(locationDetails(p).stunt,m,m.stages.slice(0,idx))))return null;
  const excluded=new Set([...m.locations.map(x=>x.id),...(m.replaced||[]).map(x=>x.oldId),...eventPoints(m),...(s.excludeFound?context.foundIds||[]:[])]);if(excluded.has(p.id)||m.locations.some(x=>distance(x,p)<.55))return null;
  const prev=idx?m.stages[idx-1].point:context.origin||null,next=kind==='insert'?old:m.stages[idx+1];const input=old.input,mode=old.point.legMode;
  if(!a.allowed.includes(input))return null;
  if(kind==='insert'&&(a.output||input)!==input)return null;
  if(kind==='replace'&&((a.output||input)!==old.output||!canChangeActivity(m,old,activityId)))return null;
  const leg=prev?travelLeg(prev,p,mode,context.graph):null,following=next?travelLeg(p,next.point,next.point.legMode,context.graph):null;
  if(prev&&!routeOk(leg,s)||next&&!routeOk(following,s))return null;
  const delta=a.minutes+(leg?.minutes||0)+(following?.minutes||0)-(old.leg?.minutes||0)-(kind==='replace'?old.minutes+(next?.leg?.minutes||0):0);
  if(m.feasibility.estimateMinutes+delta>s.duration)return null;
  const stage={id:kind==='replace'?old.id:`surprise-${idx+1}-${p.id}`,activityId,phase:a.label,point:waypoint(p,idx,mode,a.id),input,output:a.output||input,leg,minutes:a.minutes,conditional:a.conditional,...(kind==='replace'&&old.requireSecondary?{requireSecondary:true}:{}),...(SIDE_HITS.has(activityId)?{optionalSide:true}:{})};
  return {id:`${kind}:${activityId}:${p.id}`,kind,activityId,pointId:p.id,stage,followingLeg:following,deltaMinutes:Math.round(delta*10)/10,label:`${a.label} · ${p.name} (${p.district||p.region})`,instruction:a.describe(p,s)+(stage.requireSecondary?' Secondary challenge: '+locationDetails(p).stunt.label:'')};
}
function optionPool(m,points,idx,kind,ids,context,r,max=2){const old=m.stages[idx],prev=idx?m.stages[idx-1].point:context.origin||old.point,recent=new Set(context.recentIds||[]),results=[],reserve=[];
  for(const id of ids){const a=ACTIVITIES[id];if(!a||!permitted(a,m.settings)||!a.allowed.includes(old.input))continue;const candidates=points.filter(p=>available(p,m.settings,context)&&a.match(p,m.settings)&&p.id!==old.point.id&&distance(p,old.point)<30);let picked=false;
    const ordered=orderByNear(candidates,prev,old.point.legMode,recent,m.settings,r);if(id==='plane')ordered.sort((a,b)=>Number(spawnAccess(b,context.spawnAccess).state==='verified')-Number(spawnAccess(a,context.spawnAccess).state==='verified'));
    for(const p of ordered.slice(0,18)){const option=createOption(m,idx,kind,id,p,context);if(!option||[...results,...reserve].some(o=>o.pointId===p.id))continue;if(!picked){results.push(option);picked=true;}else reserve.push(option);if(results.length>=max)return results;if(picked&&reserve.length>=max)break;}
  }
  return [...results,...reserve.filter(o=>!results.some(p=>p.label===o.label)),...reserve.filter(o=>results.some(p=>p.label===o.label))].slice(0,max);
}
function branchRecord(m,idx,kind,options,now){return {id:`branch-${kind}-${now}`,kind,status:'offered',at:now,stageId:m.stages[idx].id,anchorId:m.stages[idx].point.id,position:idx,title:kind==='recovery'?'Target unavailable — choose a recovery':STUNT_IDS.has(m.stages[idx].activityId)?kind==='surprise'?'Optional warm-up stunt':'Choose your stunt route':kind==='surprise'?'Unexpected opportunity':'Choose the next objective',options,originalName:m.stages[idx].point.name};}
export function offerBranch(m,points,context={},r=Math.random,now=Date.now()){
  if(m?.engine!=='composition-v1'||m.status!=='active'||m.settings.allowBranches===false||activeBranch(m)||m.complications.some(e=>!e.done))return null;
  const idx=currentIndex(m),cfg=difficultyFor(m.settings),history=m.branches||[];if(idx<=0||locked(m,idx)||history.filter(b=>b.kind!=='recovery').length>=Math.min(2,cfg.maxEvents)||history.some(b=>b.stageId===m.stages[idx].id))return null;
  if((!context.manual&&r()>cfg.branchChance)||m.stages.length>=8)return null;
  const old=m.stages[idx],branchable=flexible[m.profile]?.includes(old.activityId)&&!ACTIVITIES[old.activityId].output;
  const kind=context.manual?'surprise':branchable&&r()<.55?'choice':'surprise';let ids=kind==='choice'?shuffle((flexible[m.profile]||[]).filter(id=>id!==old.activityId&&canChangeActivity(m,old,id)),r):shuffle((surprises[m.profile]||[]).filter(id=>id!=='bridge'&&id!=='knife'||m.settings.flightStunt==='any'||id===m.settings.flightStunt),r);
  // A surprise must not break a required vehicle/transport transition or change
  // an explicit native objective (e.g. an original store or stunt target).
  if(m.profile==='pressure'){
    // Business hits are opt-in, mapped side stops; never replace the main hit.
    if(kind!=='surprise')return null;
    if(m.settings.sideBusinessHits!==false&&['drive','walk'].includes(old.input))ids=[...shuffle([...SIDE_HITS],r),...ids];
    if(ROBBERY_ACTIVITIES.has(old.activityId))ids=ids.filter(id=>SIDE_HITS.has(id));
    if(old.optionalSide)ids=[];
  }
  let options=optionPool(m,points,idx,kind==='choice'?'replace':'insert',ids,context,r,2);
  if(!options.length&&kind==='choice')options=optionPool(m,points,idx,'replace',[old.activityId],context,r,2);
  if(!options.length)return null;return branchRecord(m,idx,kind,options,now);
}
export function offerRecovery(m,points,context={},r=Math.random,now=Date.now()){
  if(m?.engine!=='composition-v1'||m.status!=='active'||activeBranch(m))return {error:'Resolve the current branch before asking for a replacement.'};
  const idx=currentIndex(m);if(idx<0)return {error:'There is no pending mapped objective.'};if(locked(m,idx)||m.complications.some(e=>!e.done))return {error:'Resolve the current accepted complication before changing this target.'};
  const old=m.stages[idx],same=optionPool(m,points,idx,'replace',[old.activityId],context,r,2);
  const alternate=optionPool(m,points,idx,'replace',(flexible[m.profile]||[]).filter(id=>id!==old.activityId&&canChangeActivity(m,old,id)),context,r,1);
  // No valid alternatives is a legitimate outcome. User can retry original or
  // log partial completion, not mark an impossible objective successful.
  return {...branchRecord(m,idx,'recovery',[...same,...alternate],now),canSkipSide:!!old.optionalSide};
}
export function chooseBranch(m,points,branchId,optionId,context={},r=Math.random){
  const b=activeBranch(m);if(!b||b.id!==branchId)return {error:'This branch is no longer pending.'};
  if(optionId==='original'){b.status='declined';b.chosen='original';return {ok:true,label:'Original route retained.'};}
  if(optionId==='skip-side'){
    const idx=currentIndex(m),old=m.stages[idx],prev=m.stages[idx-1],next=m.stages[idx+1];
    if(b.kind!=='recovery'||!b.canSkipSide||!old?.optionalSide||idx!==b.position||old.id!==b.stageId||!prev||!next||locked(m,idx))return {error:'This stop cannot be skipped.'};
    const direct=travelLeg(prev.point,next.point,next.point.legMode,context.graph);if(!routeOk(direct,m.settings))return {error:'The direct route could not be verified; retry or replace the side stop.'};
    const copy=structuredClone(m);copy.stages.splice(idx,1);copy.steps.splice(copy.steps.findIndex(x=>x.id===old.id),1);copy.stages[idx].leg=direct;
    copy.locations=copy.stages.map((st,i)=>({...st.point,order:i+1}));copy.stages.forEach((st,i)=>st.point=copy.locations[i]);
    for(const e of copy.complications)if(Number.isInteger(e.insertBefore)&&e.insertBefore>idx)e.insertBefore--;
    refreshFeasibility(copy);const originalIds=new Set(m.locations.map(x=>x.id));const audit=validateCompatibility(copy,points,{...context,foundIds:(context.foundIds||[]).filter(id=>!originalIds.has(id))});
    if(!audit.passed)return {error:'Restoring the main route failed compatibility: '+audit.errors.join('; ')};
    copy.compatibility=audit;copy.difficultyRating=rateMission(copy);copy.variables=copy.variables.map(([k,v])=>[k,k==='Stops'?String(copy.stages.length):v]);
    copy.skippedSideStops??=[];copy.skippedSideStops.push({id:old.point.id,name:old.point.name,reason:'No available native robbery interaction'});
    const record=copy.branches.find(x=>x.id===b.id);record.status='accepted';record.chosen='skip-side';record.resultName=next.point.name;Object.assign(m,copy);
    return {ok:true,label:'Unavailable side hit skipped. Original mission route restored.'};
  }
  const stored=b.options.find(o=>o.id===optionId),idx=currentIndex(m);if(!stored||idx!==b.position||m.stages[idx]?.id!==b.stageId||m.stages[idx].point.id!==b.anchorId)return {error:'The active route changed. Retain the original or request another branch.'};
  const p=points.find(v=>v.id===stored.pointId),fresh=p&&createOption(m,idx,stored.kind,stored.activityId,p,context);if(!fresh)return {error:'The selected branch is no longer feasible. Keep the original or ask for a recovery.'};
  // Apply transactionally. Auditing a copy prevents failed choices from damaging
  // live mission state. Existing found marks on completed stops are not retroactive.
  const copy=structuredClone(m),old=copy.stages[idx],a=ACTIVITIES[fresh.activityId],stage=fresh.stage;
  const step=stageStep(stage,copy.settings,copy.stages.slice(0,idx));
  if(fresh.kind==='insert'){
    copy.stages.splice(idx,0,stage);copy.steps.splice(idx,0,step);copy.stages[idx+1].leg=fresh.followingLeg;
    for(const e of copy.complications)if(Number.isInteger(e.insertBefore)&&e.insertBefore>=idx)e.insertBefore++;
  }else{
    copy.stages[idx]=stage;const si=copy.steps.findIndex(s=>s.id===old.id);copy.steps[si]=step;if(copy.stages[idx+1])copy.stages[idx+1].leg=fresh.followingLeg;
    copy.replaced??=[];copy.replaced.push({oldId:old.point.id,oldName:old.point.name,newId:stage.point.id,newName:stage.point.name,stageId:stage.id,at:Date.now(),reason:b.kind});
  }
  if(ACTIVITIES[stage.activityId].output){for(let i=idx+1;i<copy.stages.length;i++){const st=copy.stages[i],step=copy.steps.find(s=>s.id===st.id);if(STUNT_IDS.has(st.activityId)&&!step.done)Object.assign(step,stageStep(st,copy.settings,copy.stages.slice(0,i)));}}
  copy.locations=copy.stages.map((st,i)=>({...st.point,order:i+1}));copy.stages.forEach((st,i)=>st.point=copy.locations[i]);
  copy.requirements=[...new Set([...copy.requirements,...a.requirements])];refreshFeasibility(copy);
  const originalIds=new Set(m.locations.map(x=>x.id));const audit=validateCompatibility(copy,points,{...context,foundIds:(context.foundIds||[]).filter(id=>!originalIds.has(id))});
  if(!audit.passed)return {error:'The branch failed its compatibility audit: '+audit.errors.join('; ')};
  if(copy.feasibility.estimateMinutes>copy.duration)return {error:'The changed route exceeds the session budget.'};
  copy.compatibility=audit;copy.difficultyRating=rateMission(copy);copy.variables=copy.variables.map(([k,v])=>[k,k==='Stops'?String(copy.stages.length):v]);
  const record=copy.branches.find(x=>x.id===b.id);record.status='accepted';record.chosen=optionId;record.resultName=stage.point.name;record.acceptedAt=Date.now();
  Object.assign(m,copy);return {ok:true,label:`Route updated: ${stage.point.name}`,point:stage.point};
}
export function recordPartial(m,reason='Required objective unavailable'){const completed=m.steps.filter(s=>s.done).length;return {completed,total:m.steps.length,reason,completedStageIds:m.steps.filter(s=>s.done).map(s=>s.id),remainingStageIds:m.steps.filter(s=>!s.done).map(s=>s.id)};}

export function recoverComplication(m,eventId){const event=m?.complications?.find(e=>e.id===eventId);if(!event||event.status!=='accepted'||event.done||!event.physical)return {error:'No accepted physical challenge is available to recover.'};if(event.transportPatches||event.extraWaypoints?.length||event.waypoint)return {error:'This challenge altered required transportation. Verify the new vehicle or record partial completion; automatic rollback could invalidate the route.'};event.status='failed';event.done=true;m.recoveredFailures??=[];m.recoveredFailures.push({id:event.id,title:event.title,stageId:event.targetStageId,at:Date.now(),reason:'Player reported an accepted restriction failed. Original mission may continue only if its required vehicle and equipment remain available.'});return {ok:true,label:'Challenge failed; original mission can continue as a recovered run.'};}

// One decision per checkpoint. Give stronger difficulty presets more chances
// for physical events while retaining meaningful optional branches.
export function checkpointDecision(m,points,context={},r=Math.random,now=Date.now()){if(!m||m.status!=='active'||activeBranch(m)||m.complications.some(e=>!e.done))return null;const cfg=difficultyFor(m.settings);const branch=()=>{const value=offerBranch(m,points,context,r,now);return value?{type:'branch',value}:null;};const complication=()=>{const value=offerGameplayComplication(m,points,'checkpoint',context,r,now)||offerDetour(m,points,'checkpoint',context,r,now);return value?{type:'complication',value}:null;};return r()<(cfg.severity>=75?.35:.6)?branch()||complication():complication()||branch();}
