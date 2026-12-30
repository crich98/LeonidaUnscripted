import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasCategoryKey,buildCategoryGroups,setCategoryVisibility,categoryVisible,groupCategoryState} from '../src/atlas-filters.js';
test('atlas independently hides source categories, preserves other groups, and restores all',()=>{
 const points=[{type:'collectible',rawCategory:'Cards'},{type:'collectible',rawCategory:'Cards'},{type:'collectible',rawCategory:'Flamingos'},{type:'stunt',rawCategory:'Base jumps'}],groups=buildCategoryGroups(points),cards=groups.find(g=>g.type==='collectible'),hidden=new Set();
 assert.equal(cards.items.length,2);assert.deepEqual(groupCategoryState(cards,hidden),{checked:true,partial:false,visible:2,total:2});
 setCategoryVisibility(hidden,[atlasCategoryKey(points[0])],false);assert.deepEqual(points.map(p=>categoryVisible(p,hidden)),[false,false,true,true]);assert.equal(groupCategoryState(cards,hidden).partial,true);
 setCategoryVisibility(hidden,cards.items.map(x=>x.key),false);assert.deepEqual(points.map(p=>categoryVisible(p,hidden)),[false,false,false,true]);
 setCategoryVisibility(hidden,groups.flatMap(g=>g.items.map(x=>x.key)),false);assert.ok(points.every(p=>!categoryVisible(p,hidden)));
 setCategoryVisibility(hidden,groups.flatMap(g=>g.items.map(x=>x.key)),true);assert.ok(points.every(p=>categoryVisible(p,hidden)));
});

import {readFileSync} from 'node:fs';
import {atlasGroupId,atlasGroupInfo,ultimateEditionReason,legacyAtlasCategoryKey,migrateAtlasHiddenCategories,onlyAtlasGroup,sortAtlasPoints} from '../src/atlas-filters.js';
const native=JSON.parse(readFileSync(new URL('../data-cache.json',import.meta.url),'utf8')).points;
const one=(category,name)=>native.find(p=>p.metadata?.category===category&&(!name||p.name===name));
test('gameplay groups recognize source-backed quests, mysteries, contacts and random encounters without changing native type',()=>{
 const cases=[
 ['kitty_litter_labs','story'],['kirk_effigy','story'],['native_vice_city_portal','mysteries'],['native_skunk_ape_mystery','mysteries'],['grayson_ghost_cat','mysteries'],['easter_eggs_ghost_ship','mysteries'],['contacts','characters'],['random_encounter_bud_alien_hunter','characters'],['random_encounter_swamp_witch','characters'],['random_encounter_broken_down_car','encounters'],['native_waink_curiosities','landmark'],['native_keypad_safes','access'],['native_cards_panic','collectible']
 ];
 for(const [c,g] of cases){const p=one(c),before=structuredClone(p);assert.ok(p,c);assert.equal(atlasGroupId(p),g,c);assert.deepEqual(p,before);}
});
test('Ultimate Edition separates explicit source notes and Wyman quest series from untagged same-category markers',()=>{
 const g=buildCategoryGroups(native),u=g.find(x=>x.type==='ultimate');
 assert.equal(u.count,18);
 const reward=one('native_unique_weapons','Eris Fresh DSG'),standard=one('native_unique_weapons','Jack Sheepe H&L .38'),exclusive=one('native_operation_ptt_youngin','Illegal Goods Store'),regular=one('native_operation_ptt_youngin','Southside Trap House');
 assert.equal(atlasGroupId(reward),'ultimate');assert.equal(atlasGroupId(exclusive),'ultimate');assert.equal(atlasGroupId(standard),'treasure');assert.equal(atlasGroupId(regular),'hideout');
 assert.match(ultimateEditionReason(reward),/note/i);assert.ok(!ultimateEditionReason(standard));assert.equal(native.filter(p=>p.metadata.category==='native_wyman_cars'&&atlasGroupId(p)==='ultimate').length,16);
 assert.equal(atlasGroupId({type:'vehicle',name:'Ultimate Offroader',metadata:{}}),'vehicle','names alone do not imply an edition');
 const hidden=new Set([legacyAtlasCategoryKey(standard)]);migrateAtlasHiddenCategories(hidden,native);assert.equal(categoryVisible(reward,hidden),false);setCategoryVisibility(hidden,[atlasCategoryKey(reward)],true);assert.equal(categoryVisible(reward,hidden),true);assert.equal(categoryVisible(standard,hidden),false);
});
test('taxonomy covers every point, group-only toggles never leak markers, and list sorting is stable',()=>{
 const g=buildCategoryGroups(native);assert.equal(g.reduce((s,x)=>s+x.count,0),native.length);assert.equal(g.flatMap(x=>x.items.map(i=>i.key)).length,new Set(g.flatMap(x=>x.items.map(i=>i.key))).size);assert.ok(g.length>=20);
 const hidden=new Set();onlyAtlasGroup(hidden,g,'mysteries');assert.deepEqual(native.filter(p=>categoryVisible(p,hidden)).map(p=>p.id),native.filter(p=>atlasGroupId(p)==='mysteries').map(p=>p.id));
 const u=one('native_wyman_cars'),m=one('native_vice_city_portal'),s=one('kitty_litter_labs');assert.deepEqual(sortAtlasPoints([m,u,s],'category'),[u,s,m]);assert.equal(atlasGroupInfo(u).label,'Ultimate Edition');
});
