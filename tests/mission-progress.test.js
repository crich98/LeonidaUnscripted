import test from 'node:test';
import assert from 'node:assert/strict';
import {progressGate,markStep,markPreparation,resolveLiveEvent,directorState,nextStep} from '../src/mission-progress.js';
const make=()=>({status:'planned',settings:{useComplications:true,allowBranches:true},steps:[{id:'pickup',done:false},{id:'stunt',done:false,preparation:[{id:'gear',done:false},{id:'approach',done:false}]},{id:'debrief',done:false}],complications:[],branches:[]});
test('start unlocks the first objective, future steps are explained and stunt preparation gates completion',()=>{
 const m=make();assert.match(markStep(m,'pickup').reason,/Start mission/);m.status='active';assert.ok(progressGate(m,m.steps[0]).ok);assert.match(markStep(m,'stunt').reason,/current objective first/i);
 assert.ok(markStep(m,'pickup').checkpoint);assert.equal(nextStep(m).id,'stunt');assert.match(markStep(m,'stunt').reason,/preparation/);
 assert.ok(markPreparation(m,'stunt','gear',true).ok);assert.ok(!progressGate(m,m.steps[1]).ok);assert.ok(markPreparation(m,'stunt','approach',true).ok);assert.ok(markStep(m,'stunt').ok);assert.ok(markStep(m,'debrief').ok);assert.equal(directorState(m).kind,'complete');
});
test('pending branch or offered detour has a visible reason and acceptance / resolution unlocks progress',()=>{
 const m=make();m.status='active';m.branches=[{id:'a',status:'offered'}];assert.match(markStep(m,'pickup').reason,/branch/);assert.equal(directorState(m).kind,'blocked');m.branches[0].status='declined';
 m.complications=[{id:'side',status:'offered',done:false}];assert.match(markStep(m,'pickup').reason,/event/);assert.ok(!resolveLiveEvent(m,0,true).ok);m.complications[0].status='accepted';assert.ok(resolveLiveEvent(m,0,true).ok);assert.ok(markStep(m,'pickup').ok);
});
test('accepted physical event permits its designated leg, then requires resolution before the following step',()=>{
 const m=make();m.status='active';m.steps[0].done=true;m.complications=[{id:'physical',physical:true,targetStageId:'stunt',status:'accepted',done:false}];assert.equal(directorState(m).kind,'active');assert.ok(markPreparation(m,'stunt','gear',true).ok);assert.ok(markPreparation(m,'stunt','approach',true).ok);assert.ok(!resolveLiveEvent(m,0,true).ok);assert.ok(markStep(m,'stunt').ok);assert.equal(directorState(m).kind,'blocked');assert.ok(!markStep(m,'debrief').ok);assert.ok(resolveLiveEvent(m,0,true).ok);assert.ok(markStep(m,'debrief').ok);
});
