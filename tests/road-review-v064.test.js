import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditMajorRoadClasses} from '../src/road-class-audit.js';
import {roadReviewDraft,majorClassDraft} from '../src/road-review-draft.js';
import {geometryFingerprint} from '../src/map-quality.js';
import {makeView} from '../src/map-view.js';
const data=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url))),roads=data.geometry.roads;
test('player decisions match exact source endpoints and leave undecided cases alone',()=>{
 const before=JSON.stringify(roads),draft=roadReviewDraft(roads);
 assert.equal(draft.patches.length,43);
 assert.deepEqual(draft.pending,['G27','G29','G30','G34','G35','G36']);
 assert.equal(draft.classes.size,3);
 assert.ok([...draft.classes].every(([r,k])=>r.kind==='main'&&k==='highway'));
 assert.equal(draft.patches.find(x=>x.id==='G24').kind,'highway');assert.ok(draft.patches.some(x=>x.id==='G24b'));
 assert.equal(JSON.stringify(roads),before);
 const changed=roads.filter(r=>geometryFingerprint(r.coords)!=='835595fd');
 assert.equal(roadReviewDraft(changed).patches.length,40);
});
test('cross-class audit finds aligned major road transitions and exact-anchor promotion hypotheses',()=>{
 const a=auditMajorRoadClasses(roads),draft=majorClassDraft(roads);
 assert.equal(a.classCandidates.length,69);assert.equal(a.cross.length,9);
 assert.equal(draft.classes.size,69);assert.equal(draft.patches.length,9);
 assert.ok(a.classCandidates.every(x=>x.anchors.every(y=>y.gap===0&&y.kind==='highway')));
 assert.ok(draft.patches.every(x=>['highway','main'].includes(x.kind)));
 assert.ok(makeView().layers.reviewedRoadDraft&&makeView().layers.majorClassDraft);
 const first=a.classCandidates[0],missing=roads.filter(r=>geometryFingerprint(r.coords)!==first.anchors[0].fingerprint);
 assert.ok(!majorClassDraft(missing).classCandidates.some(r=>r.fingerprint===first.fingerprint));
});
test('only promote a short lower class when both aligned neighbors are matching major classes',()=>{
 const r=(kind,coords)=>({kind,coords});
 const fixture=[r('main',[[0,0],[2,0]]),r('street',[[2,0],[3,0]]),r('main',[[3,0],[5,0]]),r('highway',[[0,5],[2,5]]),r('minor',[[2,5],[2,6]])];
 const result=auditMajorRoadClasses(fixture);assert.equal(result.classCandidates.length,1);assert.equal(result.classCandidates[0].proposed,'main');
});
