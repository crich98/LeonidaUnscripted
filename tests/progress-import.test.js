import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseProgressInput,reviewProgress,selectedProgress,exportProgress} from '../src/progress-import.js';
const d=JSON.parse(await readFile(new URL('../data-cache.json',import.meta.url),'utf8'));
test('358 discovery marks round trip in a native export and never duplicate existing progress',()=>{
 const selected=d.points.filter(p=>['collectible','stunt'].includes(p.type)).slice(0,358),found=new Set(selected.map(p=>p.id));assert.equal(found.size,358);
 const rows=parseProgressInput(JSON.stringify(exportProgress(d.points,found))),review=reviewProgress(rows,d.points,found),ids=selectedProgress(review,d.points);
 assert.equal(rows.length,358);assert.equal(ids.length,358);assert.ok(review.every(x=>x.alreadyFound));assert.deepEqual(new Set(ids),found);
});
test('cross-source names and categories are matched conservatively; ambiguous and external-only IDs stay unresolved',()=>{
 const points=[{id:'gg:a',name:'Harbor Jump',type:'stunt',rawCategory:'native_stunt_jumps',region:'Vice City'},{id:'gg:b',name:'Harbor Jump',type:'stunt',rawCategory:'native_stunt_jumps',region:'Leonida Keys'},{id:'gg:c',name:'Hotel Card',type:'collectible',rawCategory:'native_cards',region:'Vice City'}];
 const rows=parseProgressInput('name,category,region,found\nHarbor Jump,Stunt Jump,Vice City,true\nHarbor Jump,Stunt Jump,,true\nHotel Card,Collectible,,false\nHarbor Jump,Stunt Jump,Vice City,true');
 const review=reviewProgress(rows,points);assert.equal(rows.length,2);assert.equal(review[0].matchId,'gg:a');assert.equal(review[1].matchId,null);assert.equal(review[1].candidates.length,2);
 const idOnly=reviewProgress(parseProgressInput('{"locationIds":[123,456]}'),points);assert.ok(idOnly.every(x=>!x.matchId&&!x.candidates.length));assert.equal(selectedProgress(idOnly,points).length,0);
});
test('a full unmarked point database is rejected instead of marking every location complete',()=>{
 assert.throws(()=>parseProgressInput('{"locations":[{"id":"a","name":"Harbor"}]}'),/full marker database/);
 assert.equal(parseProgressInput('{"locations":[{"id":"a","found":true},{"id":"b","found":false}]}').length,1);
 assert.equal(parseProgressInput('plain name\nplain name').length,1);
});
test('explicit coordinate system disambiguates repeated names; unknown MapGenie coordinates are not guessed',()=>{
 const pts=[{name:'Jump',id:'open:1',type:'stunt',source:'open',coordinateSpace:'native',x:100,y:100},{name:'Jump',id:'open:2',type:'stunt',source:'open',coordinateSpace:'native',x:104,y:104}];
 const x=reviewProgress(parseProgressInput(JSON.stringify([{name:'Jump',source:'open',coordinateSpace:'native',x:100.1,y:100.1},{name:'Jump',source:'mapgenie',x:100.1,y:100.1}])),pts);
 assert.equal(x[0].matchId,'open:1');assert.equal(x[1].matchId,null);
});

test('MapGenie category crosswalk matches unique card editions across different region taxonomies, and keeps ambiguous records',async()=>{
 const {mergeExternalProgress,externalKey,searchProgressCandidates}=await import('../src/progress-import.js');
 const points=[
  {id:'gg:card-a',name:'Player A - Bronze',type:'collectible',region:'Other Leonida',metadata:{category:'native_cards_corkers'}},
  {id:'gg:card-b',name:'Player A - Gold',type:'collectible',region:'Vice City',metadata:{category:'native_cards_corkers'}},
  {id:'gg:card-other',name:'Player A - Bronze',type:'collectible',region:'Other Leonida',metadata:{category:'native_cards_flamingos'}},
  {id:'gg:jump',name:'Tower North',type:'stunt',region:'Vice City',metadata:{category:'native_base_jumps'}},
  {id:'gg:hoop1',name:'Basketball hoop',type:'recreation',region:'Vice City',metadata:{category:'native_world_basketball_hoops'}},
  {id:'gg:hoop2',name:'Basketball hoop',type:'recreation',region:'Vice City',metadata:{category:'native_world_basketball_hoops'}}
 ];
 const rows=parseProgressInput('id,name,category,region,found\n100,Player A - Bronze,Los Santos Corkers,Some Other District,true\n101,Tower North Base Jump,Base Jump,Another District,true\n102,Hoop 14 - County,Basketball Hoop,Another District,true',{sourceHint:'mapgenie'});
 const review=reviewProgress(rows,points);assert.deepEqual(review.map(r=>r.matchId),['gg:card-a','gg:jump',null]);
 const found=new Set(selectedProgress(review,points)),ledger=mergeExternalProgress([],review,points);
 assert.equal(ledger.length,3);assert.equal(ledger.filter(r=>r.matchId).length,2);
 assert.equal(externalKey(ledger[2]),'mapgenie:102');
 assert.equal(searchProgressCandidates(rows[2],points).length,2);
 const backup=exportProgress(points,found,ledger),restored=parseProgressInput(JSON.stringify(backup)),again=reviewProgress(restored,points,found);
 assert.equal(mergeExternalProgress([],again,points).length,3);
 assert.equal(mergeExternalProgress(ledger,review,points).length,3);
 assert.ok(again.some(r=>r.row.id==='102'&&!r.matchId));
});
test('duplicate tracker IDs do not duplicate records, distinct IDs cannot automatically claim one native marker',async()=>{
 const {mergeExternalProgress}=await import('../src/progress-import.js');
 const rows=parseProgressInput('id,name,category,found\n100,Player A - Bronze,Los Santos Corkers,true\n100,Player A - Bronze,Los Santos Corkers,true\n101,Player A - Bronze,Los Santos Corkers,true',{sourceHint:'mapgenie'});
 assert.equal(rows.length,2);const points=[{id:'gg:a',name:'Player A - Bronze',type:'collectible',metadata:{category:'native_cards_corkers'}}];
 const review=reviewProgress(rows,points);assert.ok(review.every(r=>!r.matchId));assert.equal(mergeExternalProgress([],review,points).length,2);
});
