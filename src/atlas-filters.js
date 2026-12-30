// Atlas taxonomy only. Never change p.type, source IDs or native categories:
// those are the mission planner's compatibility inputs and import keys.
const GROUPS=[
 ['ultimate','Ultimate Edition','other','star'],
 ['story','Story missions & quests','other','book'],
 ['mysteries','Mysteries & Easter eggs','other','mystery'],
 ['characters','Characters & contacts','other','person'],
 ['encounters','Random encounters','other','pin'],
 ['collectible','Collectibles & cards','collectible','card'],
 ['treasure','Treasure, loot & equipment','collectible','jewel'],
 ['landmark','Sightseeing & WAiNK','landmark','camera'],
 ['stunt','Stunts','stunt','jump'],
 ['challenges','Challenge locations','stunt','flag'],
 ['race','Racing & time trials','race','flag'],
 ['recreation','Sports & leisure','recreation','ball'],
 ['robbery','Robbery targets','robbery','cash'],
 ['hideout','Gang & criminal operations','hideout','safe'],
 ['fence','Fences & job drop-offs','fence','pawn'],
 ['shopping','Shopping, style & beauty','shopping','bag'],
 ['food','Food, drink & nightlife','food','restaurant'],
 ['transit','Public transit','transit','bus'],
 ['service','Vehicle services','service','service'],
 ['vehicle','Vehicle spawns','vehicle','car'],
 ['water','Water & fishing','water','boat'],
 ['nature','Nature & wildlife','nature','tree'],
 ['safehouse','Safehouses','safehouse','pin'],
 ['access','Access, safes & ATMs','service','safe'],
 ['other','Other locations','other','pin']
];
const config=new Map(GROUPS.map(([type,label,iconType,glyph],rank)=>[type,{type,label,iconType,glyph,rank}]));
const normalized=x=>String(x||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
const cat=p=>normalized(p.metadata?.category||String(p.rawCategory||'').split(' / ')[0]);
const group=p=>normalized(p.metadata?.group||String(p.rawCategory||'').split(' / ')[1]);
const raw=p=>p.rawCategory||p.metadata?.category||p.type||'other';
const namedEncounters=new Set(['bud_alien_hunter','swamp_witch','jimmy_sea_captain','paleo_bro','vr_gamer','former_ceo','street_percussionist','bridge_influencer','influencer_antenna','robbed_naked_man','scooter_robber','police_car_drunk','jet_ski_dog_destination','tootsie_the_cow'].map(x=>'random_encounter_'+x));
const mysteryEncounters=new Set(['random_encounter_haunted_road','random_encounter_skunk_ape_traces','random_encounter_scarlet_sun']);
const questCategories=new Set(['native_kenton_relics','native_kentons_treasures','native_messages_in_bottles','kitty_litter_labs','kirk_effigy']);
const characterCategories=new Set(['contacts','randy_dropoff','moses_dropoff','dunk_dropoff','yasmani_dropoff','tyrone_dropoff','brian_dropoff','donnie_dropoff']);
const lootCategories=new Set(['native_doubloons','native_yellow_loot_boxes','native_yellow_phone_boxes','native_scoop_containers','native_scoop_crates','native_luxury_watches','native_unique_weapons']);
const names={
 native_vice_city_portal:'Vice City Portal',native_ufo_abduction:'UFO abduction',easter_eggs_bunkers:'Hidden bunkers',native_presidential_bunkers:'Presidential bunkers',native_crab_research_station:'Crab research station',native_skunk_ape_mystery:'Skunk Ape mystery',native_moreau_mysteries:'Moreau mysteries',firewatch_logbooks:'Firewatch logbooks',grayson_ghost_cat:'Grayson Ghost Cat',easter_eggs_dexter:'Dexter references',easter_eggs_misc:'Other Easter eggs',easter_eggs_ghost_ship:'Ghost ship',easter_eggs_circles_of_hell:'Circles of Hell',
 kitty_litter_labs:'Kitty Litter — Synthetics labs',kirk_effigy:'Kirk — Effigies',native_kenton_relics:'Kenton — Relics',native_kentons_treasures:'Kenton — Treasure sites',native_messages_in_bottles:'Messages in bottles',native_wyman_cars:'Wyman — Vehicle restoration',native_operation_ptt_youngin:'PTT Youngin$ operation',native_unique_weapons:'Unique weapons',contacts:'Activity contacts',
 native_keypad_safes:'Keypad safes',keypad_doors:'Keypad doors',native_world_atms:'ATMs',atm_towables:'Towable ATMs',
 native_waink_landmarks:'WAiNK landmarks',native_waink_curiosities:'WAiNK curiosities',native_waink_sculptures:'WAiNK sculptures',native_waink_peewees_billboards:'Peewees billboards',native_waink_no_flusher_tags:'No Flusher tags',
 native_world_bus_stops:'Bus stops',native_world_fuel_pumps:'Fuel pumps',native_world_arcade_machines:'Arcade machines',native_underwater_discoveries:'Underwater discoveries'
};
const prettify=s=>String(s).replace(/^native_/,'').replace(/^world_/,'').replace(/^region_/,'').replace(/^random_encounter_/,'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export function ultimateEditionReason(p){
 const m=p.metadata||{};if(/\bultimate(?:[ _-]+edition)?\b/i.test(String(m.edition||'')))return 'Edition field';
 if(/\bultimate[ _-]+edition\b/i.test(raw(p)))return 'Source category';
 if(/\bultimate[ -]+edition\b/i.test(String(m.description||'')))return 'Source location note';
 // The scrapyard source note marks this entire restoration quest as Ultimate;
 // the remaining members of this exact source category are its vehicle parts.
 if(cat(p)==='native_wyman_cars')return 'Wyman restoration quest (source-tagged series)';
 return '';
}
export function atlasGroupId(p){
 const c=cat(p),g=group(p),t=p.type||'other';
 if(ultimateEditionReason(p))return 'ultimate';
 if(questCategories.has(c)||g==='missions')return 'story';
 if(g==='easter_eggs'||mysteryEncounters.has(c))return 'mysteries';
 if(characterCategories.has(c)||namedEncounters.has(c))return 'characters';
 if(g==='random_encounters'||c.startsWith('random_encounter_'))return 'encounters';
 if(g==='illegal_operations')return 'hideout';
 if(g==='waink_locations'||c.startsWith('native_waink_'))return 'landmark';
 if(g==='collectible_cards')return 'collectible';
 if(lootCategories.has(c))return 'treasure';
 if(c==='native_underwater_discoveries'||c==='native_fishing_hotspots')return 'water';
 if(g==='exploration'&&/book_swaps|tattoo_magazines|reading_collectibles|magazines|playlists|murals|street_art|meteorites|flamingos/.test(c))return 'collectible';
 if(g==='challenges')return 'challenges';
 if(g==='stunts')return 'stunt';
 if(['keypad_doors','native_world_atms','native_keypad_safes','atm_towables'].includes(c))return 'access';
 if(g==='robberies')return 'robbery';
 if(g==='style'||g==='locations')return 'shopping';
 if(g==='food_drink'||c==='native_region_clubs')return 'food';
 if(g==='racing')return 'race';
 if(g==='sports'||g==='activities')return 'recreation';
 if(g==='vehicle_dropoffs'||g==='goods_dropoffs')return 'fence';
 if(g.startsWith('native_vehicle_')||g==='vehicles'&&t==='vehicle')return 'vehicle';
 return config.has(t)?t:'other';
}
export const atlasGroupInfo=p=>config.get(atlasGroupId(p))||config.get('other');
const SPECIAL_COLORS={ultimate:'#ad781c',story:'#a34b27',mysteries:'#744d80',characters:'#2b6e64',encounters:'#617756',treasure:'#8c692e',access:'#65655c'};
export const atlasGroupColor=(id,fallback)=>SPECIAL_COLORS[id]||fallback;
export const legacyAtlasCategoryKey=p=>JSON.stringify([p.type||'other',raw(p)]);
// A separately switchable edition can share a native category with standard
// markers. Only edition keys change; all other saved checkbox IDs remain valid.
export const atlasCategoryKey=p=>ultimateEditionReason(p)?JSON.stringify([p.type||'other',raw(p),'ultimate']):legacyAtlasCategoryKey(p);
export function migrateAtlasHiddenCategories(hidden,points){for(const p of points)if(ultimateEditionReason(p)&&hidden.has(legacyAtlasCategoryKey(p)))hidden.add(atlasCategoryKey(p));return hidden;}
export function atlasCategoryLabel(p){
 const c=cat(p),g=group(p);if(names[c])return names[c];
 if(c.startsWith('random_encounter_'))return p.name||prettify(c);
 if(c.startsWith('native_vehicle_model_'))return String(p.name||prettify(c))+' · '+prettify(g.replace(/^native_vehicle_/,''));
 if(c.endsWith('_dropoff'))return prettify(c.replace('_dropoff',''))+' — drop-off';
 return '';
}
export function buildCategoryGroups(points){
 const groups=new Map();
 for(const p of points){const info=atlasGroupInfo(p),key=atlasCategoryKey(p);
  if(!groups.has(info.type))groups.set(info.type,{...info,items:new Map(),count:0});const g=groups.get(info.type);
  const item=g.items.get(key)||{key,raw:raw(p),label:atlasCategoryLabel(p),pointType:p.type||'other',count:0};item.count++;g.count++;g.items.set(key,item);}
 return [...groups.values()].sort((a,b)=>a.rank-b.rank).map(({items,...g})=>({...g,items:[...items.values()].sort((a,b)=>collator.compare(a.label||a.raw,b.label||b.raw))}));
}
export function setCategoryVisibility(hidden,keys,visible){for(const key of keys)visible?hidden.delete(key):hidden.add(key);return hidden;}
export const categoryVisible=(point,hidden)=>!hidden.has(atlasCategoryKey(point));
export function groupCategoryState(group,hidden){const visible=group.items.filter(i=>!hidden.has(i.key)).length;return {checked:visible===group.items.length,partial:visible>0&&visible<group.items.length,visible,total:group.items.length};}
export function onlyAtlasGroup(hidden,groups,id){for(const g of groups)setCategoryVisibility(hidden,g.items.map(x=>x.key),g.type===id);return hidden;}
const sortCache=new WeakMap();
export function sortAtlasPoints(points,mode='category'){
 if(mode==='source')return points;
 let modes=sortCache.get(points);if(!modes){modes=new Map();sortCache.set(points,modes);}
 if(modes.has(mode))return modes.get(mode);
 const tagged=points.map(p=>({p,info:atlasGroupInfo(p),label:atlasCategoryLabel(p)||raw(p)}));
 tagged.sort((a,b)=>(mode==='category'?a.info.rank-b.info.rank||collator.compare(a.label,b.label):mode==='region'?collator.compare(a.p.region||'',b.p.region||''):0)||collator.compare(a.p.name||'',b.p.name||'')||collator.compare(a.p.id||'',b.p.id||''));
 const sorted=tagged.map(x=>x.p);modes.set(mode,sorted);return sorted;
}


// The same filter result is reused on every camera frame. A change to any
// filter or exact set membership (including same-size changes) invalidates it.
export function createAtlasFilter(){
 let source,lastKey,lastResult,metadata=new WeakMap();
 return (points,filter,hidden,found)=>{
  const q=String(filter.query||'').toLowerCase().trim(),region=filter.region||'All Leonida',hide=Boolean(filter.hideFound);
  const key=JSON.stringify([q,region,hide,[...hidden],hide?[...found]:[]]);
  if(source===points&&key===lastKey)return lastResult;
  if(source!==points){source=points;metadata=new WeakMap();}
  lastKey=key;
  if(!q&&region==='All Leonida'&&!hidden.size&&(!hide||!found.size))return lastResult=points;
  return lastResult=points.filter(p=>{
   if(hide&&found.has(p.id)||region!=='All Leonida'&&p.region!==region)return false;
   let m=metadata.get(p);if(!m){m={};metadata.set(p,m);}
   if(hidden.size&&hidden.has(m.key??=atlasCategoryKey(p)))return false;
   if(q){m.search??=`${p.name} ${p.rawCategory} ${atlasGroupInfo(p).label} ${atlasCategoryLabel(p)} ${p.region} ${p.district||''}`.toLowerCase();if(!m.search.includes(q))return false;}
   return true;
  });
 };
}
