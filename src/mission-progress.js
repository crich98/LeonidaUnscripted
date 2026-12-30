import {activeBranch} from './adaptive-director.js';
import {isEventBlocking,canResolveEvent} from './director-engine.js';
export const nextStep=m=>m?.steps?.find(s=>!s.done)||null;
export function progressGate(m,step,{preparation=false}={}){
 if(m?.status!=='active')return {ok:false,reason:'Start mission to enable the checklist.'};
 if(!step||step.done)return {ok:false,reason:'Already completed.'};
 if(activeBranch(m))return {ok:false,reason:'Choose or decline the live director branch first.'};
 if(m.complications?.some(e=>isEventBlocking(m,e)))return {ok:false,reason:'Resolve or decline the live director event first.'};
 if(step!==nextStep(m))return {ok:false,reason:'Complete the current objective first.'};
 if(!preparation&&step.preparation?.some(p=>!p.done))return {ok:false,reason:'Complete the stunt preparation checks first.'};
 return {ok:true,reason:''};
}
export function markPreparation(m,id,prepId,checked){
 const step=m?.steps?.find(s=>s.id===id),gate=progressGate(m,step,{preparation:true});if(!gate.ok)return gate;
 const p=step.preparation?.find(p=>p.id===prepId);if(!p)return {ok:false,reason:'This preparation item is no longer available.'};
 p.done=!!checked;return {ok:true};
}
export function markStep(m,id){const step=m?.steps?.find(s=>s.id===id),gate=progressGate(m,step);if(!gate.ok)return gate;step.done=true;const checkpoint=!step.checkedBefore&&!!nextStep(m);step.checkedBefore=true;return {ok:true,checkpoint,step};}
export function resolveLiveEvent(m,index,checked){const e=m?.complications?.[index];if(m?.status!=='active'||!e||e.status==='offered'||e.done||!canResolveEvent(m,e))return {ok:false,reason:'Accept the event and complete its required leg before resolving.'};e.done=!!checked;return {ok:true};}
export function directorState(m){if(m?.status!=='active')return {kind:'briefing',message:'Start the mission to unlock the plan and live director.'};
 const b=activeBranch(m);if(b)return {kind:'blocked',message:'Decision required: choose a branch or keep your original route.'};
 const e=m.complications?.find(x=>!x.done);if(e)return {kind:isEventBlocking(m,e)?'blocked':'active',message:isEventBlocking(m,e)?'Director action required before continuing.':'Accepted challenge in progress. Complete its designated objective, then resolve the event.'};
 if(m.settings.useComplications===false&&m.settings.allowBranches===false)return {kind:'off',message:'Optional director events are disabled in this mission. Enable them below, or continue the original plan.'};
 if(!nextStep(m))return {kind:'complete',message:'All objectives complete. Finish your mission when ready.'};
 return {kind:'ready',message:'Live director is ready. Report a real in-game change or request a compatible side objective.'};
}
