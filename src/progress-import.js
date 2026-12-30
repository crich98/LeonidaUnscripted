// Import the player's own discovery records. No MapGenie login, endpoint,
// credentials, or third-party data collection. External IDs are kept in a
// separate local ledger; matching never guesses incompatible coordinates.
import {projectPoint} from './map-engine.js';
import {personalDetails} from './location-details.js';
const str=v=>v===undefined||v===null?'':String(v).trim();
const norm=v=>str(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const positive=v=>v===true||v===1||['true','yes','1','found','completed','complete','collected','done'].includes(norm(v));
const negative=v=>v===false||v===0||['false','no','0','unfound','not found','incomplete','not completed'].includes(norm(v));
function csv(text,delimiter=','){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';}else value+=c;}
 if(quoted)throw Error('Unclosed quoted field in CSV.');
 if(row.length||value){row.push(value);rows.push(row);}return rows.filter(r=>r.some(x=>str(x)));
}
function toRow(v,sourceHint=""){
 if(typeof v==='number')v={id:String(v)};
 if(typeof v==='string'){const t=v.trim();v=/^\d+$|^(gg|open|file):/i.test(t)?{id:t}:{name:t};}
 if(!v||typeof v!=='object')return null;
 if(['found','completed','collected','is_found','isFound','checked','status'].some(k=>k in v&&negative(v[k])))return null;
 const id=str(v.id??v.marker_id??v.location_id??v.locationId??v.markerId),name=str(v.name??v.title??v.label??v.location_name??v.locationName),category=str(v.category?.name??v.category??v.type??v.rawCategory),region=str(v.region??v.district??v.area??v.zone);
 const source=str(v.source||(/^(gg|open|file|starter):/i.test(id)?id.split(':')[0]:sourceHint||'external')).toLowerCase(),space=str(v.coordinateSpace??v.coordinate_space??v.coordinatesystem??v.coordinate_system).toLowerCase(),x=num(v.x),y=num(v.y);
 // Only transform explicitly declared compatible coordinates. Unknown MapGenie
 // x/y or latitude/longitude are not assumed compatible with the community map.
 const point=x!==null&&y!==null&&['gg','open'].includes(source)&&['native','pair'].includes(space)?projectPoint({x,y,source,coordinateSpace:space}):null;
 const details=personalDetails(v.details||{hint:v.hint??v.note??v.description,secondary:v.secondary??v.secondary_requirement??v.secondary_objective,vehicleModel:v.vehicleModel??v.vehicle_model});
 return id||name?{id,name,category,region,source,point,x,y,coordinateSpace:space,linkedId:str(v._confirmedLink),...(Object.values(details).some(Boolean)?{details}:{})}:null;
}
function foundFromJSON(obj){
 if(Array.isArray(obj))return obj;
 if(!obj||typeof obj!=='object')throw Error('Supply a JSON array or a discovery export object.');
 for(const k of ['foundLocations','completedLocations','discoveries','found_locations','completed_locations']){
  if(Array.isArray(obj[k]))return obj[k];
 }
 const ids=obj.foundIds??obj.foundLocationIds??obj.locationIds??obj.completedIds??obj.found_location_ids;
 if(Array.isArray(ids)){
   const records=Array.isArray(obj.locations)?obj.locations:Array.isArray(obj.markers)?obj.markers:[];
   const index=new Map(records.map(r=>[str(r?.id??r?.marker_id??r?.location_id),r]));
   const native=ids.map(id=>index.get(str(id))??id);
   // A Leonida backup carries both the native map marks and the independent
   // external records. A previously confirmed cross-reference is reusable.
   return obj.format==='leonida-unscripted-discoveries-v2'&&Array.isArray(obj.externalDiscoveries)?
     [...native,...obj.externalDiscoveries.map(r=>({...r,_confirmedLink:r.matchId||''}))]:native;
 }
 // Full exports with per-marker explicit statuses are safe to filter. A bare
 // locations list is not accepted as "found" unless the user supplied that list
 // directly as an array of discoveries.
 if(Array.isArray(obj.locations)||Array.isArray(obj.markers)){
   const list=obj.locations??obj.markers;
   const keys=['found','completed','collected','is_found','isFound','checked','status'];
   if(!list.some(v=>v&&keys.some(k=>k in v)))throw Error('This appears to be a full marker database, not discovery progress. Supply only completed locations or a found-ID list.');
   return list.filter(v=>v&&keys.some(k=>positive(v[k])));
 }
 throw Error('No supported found-location list. Export completed marker names, categories and IDs rather than your account credentials.');
}
export function parseProgressInput(input,{sourceHint=""}={}){
 const text=str(input).replace(/^\uFEFF/,'');if(!text)throw Error('Paste or choose a progress export first.');
 if(text.length>6_000_000)throw Error('Progress file exceeds 6 MB.');
 let items;
 if(/^[\[{]/.test(text)){let j;try{j=JSON.parse(text);}catch{throw Error('Invalid JSON. Check the file or paste a CSV / location list.');}items=foundFromJSON(j);}
 else {
  const first=text.split(/\r?\n/,1)[0],delimiter=first.includes('\t')?'\t':',',rows=csv(text,delimiter),headers=rows[0]?.map(s=>norm(s).replace(/ /g,'_'))||[];
  const known=headers.some(h=>['id','marker_id','location_id','name','title','location_name','locationname','category','region','found','completed'].includes(h));
  if(known)items=rows.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]??''])));
  else items=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 }
 const rows=items.map(v=>toRow(v,sourceHint)).filter(Boolean);
 if(rows.length>5000)throw Error('Import at most 5,000 found locations at a time.');
 if(!rows.length)throw Error('No completed location records found.');
 const seen=new Set();return rows.filter(r=>{const key=r.id?JSON.stringify([r.source,r.id]):JSON.stringify([r.source,norm(r.name),norm(r.category),norm(r.region),r.point]);if(seen.has(key))return false;seen.add(key);return true;});
}
// Explicit crosswalk of the public display labels to the actual native
// dataset keys. A numbered hoop / playlist from another map is not an ID.
const CATEGORY_ALIASES=Object.fromEntries(Object.entries({
 native_cards_corkers:['Los Santos Corkers'],native_cards_flamingos:['Vice City Flamingos'],
 native_cards_swingers:['Liberty City Swingers'],native_cards_narcos:['Vice City Narcos'],
 native_cards_panic:['Los Santos Panic'],native_cards_penetrators:['Liberty City Penetrators'],
 native_cards_manatees:['Vice City Manatees'],native_cards_pounders:['Los Santos Pounders'],
 native_cards_wrath:['Liberty City Wrath'],native_cards_clubfutbol:['Vice City Club de Futbol'],
 native_cards_bywrestling:['B.A.M. Backyard Wrestling','BAM Backyard Wrestling'],
 native_cards_hooker:["America's Next Top Hooker"],native_cards_jack_of_hearts:['Jack of Hearts'],
 native_cards_delights:['Delights'],native_cards_nine1nine:['Nine1Nine'],
 native_cards_amhero:["Right Wing: America's Hero"],native_cards_eduni:['Ed Universe'],
 native_cards_ratface:['Legends of Ratface'],native_cocaine_flamingos:['Cocaine Flamingo','Cocaine Flamingos'],
 native_world_basketball_hoops:['Basketball Hoop','Basketball Hoops'],
 native_world_pool_tables:['Pool Table','Pool Tables'],native_book_swaps:['Book Swap','Book Swaps'],
 native_unique_playlists:['Unique Playlist','Unique Playlists'],
 native_base_jumps:['Base Jump','Base Jumps','Parachute Jump'],native_stunt_jumps:['Stunt Jump','Stunt Jumps'],
 native_under_bridges:['Under Bridge','Under Bridges','Under the Bridge'],native_knife_flights:['Knife Flight','Knife Flights','Knife Edge Flight'],
 native_waink_landmarks:['Landmark','Landmarks'],native_waink_curiosities:['Curiosity','Curiosities'],
 native_waink_sculptures:['Sculpture','Sculptures']
}).flatMap(([key,labels])=>[key,...labels].map(label=>[norm(label),key])));
export function displayCategory(raw){const key=str(raw).split(" / ")[0];const aliases=Object.entries(CATEGORY_ALIASES).filter(([k,v])=>v===key&&k!==norm(key));const label=aliases[0]?.[0]||key.replace(/^native_/,"").replace(/_/g," ");return label.replace(/\b\w/g,c=>c.toUpperCase());}
const categoryKey=row=>CATEGORY_ALIASES[norm(str(row.category).split(' / ')[0])]||null;
const nativeCategory=p=>p.metadata?.category||str(p.rawCategory).split(' / ')[0];
function categoryMatches(row,p){
 const q=norm(row.category);if(!q)return true;
 const key=categoryKey(row);if(key)return norm(nativeCategory(p))===norm(key);
 const c=norm([p.rawCategory,p.metadata?.category,p.metadata?.group,p.type].filter(Boolean).join(' '));
 if(['stunt','stunts'].includes(q))return p.type==='stunt';
 if(['collectibles','collectible','collectables','collectable'].includes(q))return p.type==='collectible'||p.metadata?.collectible===true;
 const words=q.split(' ').filter(w=>!['native','location','locations','the','a','s'].includes(w));return words.length>0&&words.every(w=>c.includes(w)||c.includes(w.replace(/s$/,'')));
}
const regionMatches=(r,p)=>!r.region||[p.region,p.district].some(x=>norm(x)===norm(r.region));
const regionEvidence=(r,p)=>Boolean(r.region&&[p.region,p.district].some(x=>norm(x)===norm(r.region)));
const pointDistance=(row,p)=>{const q=projectPoint(p);return row.point&&q?Math.hypot(row.point[0]-q[0],row.point[1]-q[1]):Infinity;};
const tokenScore=(a,b)=>{const aa=new Set(a.split(' ').filter(w=>w.length>1)),bb=new Set(b.split(' ').filter(w=>w.length>1));let n=0;for(const k of aa)if(bb.has(k))n++;return n/Math.max(1,aa.size,bb.size);};
function titleKey(name,category){
 let n=norm(name);
 // In MapGenie the type is often appended to an otherwise identical proper
 // name. Only strip it in the corresponding specific stunt category.
 const suffix={native_base_jumps:/ base jump$/,native_stunt_jumps:/ stunt jump$/,native_under_bridges:/ under (the )?bridge$/,native_knife_flights:/ knife (edge )?flight$/}[category];
 if(suffix)n=n.replace(suffix,'');
 return n;
}
function candidate(p){return {id:p.id,name:p.name,region:p.region,district:p.district,category:p.rawCategory||p.type,x:p.x,y:p.y};}
export function externalKey(row){
 const source=str(row.source||'external').toLowerCase();
 // Native exports are stored by the app's found-ID set. Everything else
 // retains its own identity independently, including unmatchable numeric IDs.
 if(/^(gg|open|file|starter):/i.test(row.id)||['gg','open','file','starter'].includes(source))return null;
 return row.id?source+':'+row.id:source+':name:'+JSON.stringify([norm(row.name),norm(row.category),norm(row.region),row.x??null,row.y??null]);
}
export function reviewProgress(rows,points,found=new Set(),ledger=[]){
 const byId=new Map(points.map(p=>[p.id,p])),byName=new Map(),byCategory=new Map(),saved=new Map(ledger.map(row=>[externalKey(row),row]));
 for(const p of points){const n=norm(p.name),c=norm(nativeCategory(p));if(!byName.has(n))byName.set(n,[]);byName.get(n).push(p);if(!byCategory.has(c))byCategory.set(c,[]);byCategory.get(c).push(p);}
 const result=rows.map((row,index)=>{
  let matches=[],reason='',matchId=null;const key=externalKey(row),prior=key?saved.get(key):null,previous=byId.get(prior?.matchId||row.linkedId),exactId=!key?byId.get(row.id):null;
  if(previous){matches=[previous];matchId=previous.id;reason='Previously confirmed tracker link';}
  else if(exactId){matches=[exactId];matchId=exactId.id;reason='Exact Leonida ID';}
  else{
   const category=categoryKey(row),pool=category?byCategory.get(norm(category))||[]:points,title=titleKey(row.name,category),named=title?(category?pool.filter(p=>titleKey(p.name,category)===title):byName.get(title)||[]):[];
   const exact=named.filter(p=>categoryMatches(row,p)),regional=exact.filter(p=>regionMatches(row,p));
   if(row.point){
    const eligible=(exact.length?exact:row.category&&!title?pool.filter(p=>categoryMatches(row,p)&&regionMatches(row,p)):[]).map(p=>({p,d:pointDistance(row,p)})).filter(x=>x.d<=.8).sort((a,b)=>a.d-b.d);
    if(eligible.length===1||eligible.length>1&&eligible[0].d+.35<eligible[1].d){matchId=eligible[0].p.id;matches=eligible.map(x=>x.p).slice(0,12);reason='Matching name/category and compatible coordinates';}
   }
   // Specific category + unique exact identity is stronger than incompatible
   // district names; generic names still need a compatible region.
   if(!matchId&&!row.point&&exact.length===1&&(category||regional.length===1)){
     matchId=exact[0].id;matches=exact;reason=category&&!regionMatches(row,exact[0])?'Exact name + category; tracker uses different region labels':'Unique exact name and category';
   }
   if(!matchId&&!row.point&&exact.length>1&&row.region&&regional.length===1){matchId=regional[0].id;matches=regional;reason='Exact name and category; uniquely matching region';}
   if(!matchId){
    if(exact.length)matches=exact.slice(0,40);
    else if(category&&title){
     const scored=pool.map(p=>({p,score:tokenScore(title,titleKey(p.name,category))})).filter(x=>x.score>=.28)
       .sort((a,b)=>b.score-a.score||Number(regionEvidence(row,b.p))-Number(regionEvidence(row,a.p)));
     matches=scored.map(x=>x.p).slice(0,16);
    }else if(named.length)matches=named.slice(0,12);
    else if(title)matches=points.filter(p=>categoryMatches(row,p)&&regionMatches(row,p)).map(p=>({p,score:tokenScore(title,norm(p.name))})).filter(x=>x.score>=.6).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.p);
    reason=matches.length?'Review suggestions — identity not confirmed':row.id&&!row.name?'External ID only; preserve in tracker ledger':'No reliable match — saved in tracker ledger';
   }
  }
  return {index,row,matchId,reason,alreadyFound:!!matchId&&found.has(matchId),candidates:matches.map(candidate)};
 });
 // Two different external tracker IDs cannot both automatically claim one
 // native marker. Retain a previously confirmed link, otherwise review both.
 const claims=new Map(),knownLinks=new Map(ledger.filter(r=>r.matchId).map(r=>[r.matchId,externalKey(r)]));
 for(const r of result)if(r.matchId&&externalKey(r.row)){const a=claims.get(r.matchId)||[];a.push(r);claims.set(r.matchId,a);}
 for(const [id,rs] of claims){const known=knownLinks.get(id);if(rs.length>1||known&&rs.some(r=>externalKey(r.row)!==known))for(const r of rs)if(!known||externalKey(r.row)!==known){r.matchId=null;r.alreadyFound=false;r.reason='Multiple external records claim this marker — review manually';}}
 return result;
}
export function searchProgressCandidates(row,points,query='',limit=80){
 const cat=categoryKey(row),q=norm(query);
 const eligible=points.filter(p=>categoryMatches(row,p));
 const ranked=eligible.filter(p=>!q||norm([p.name,p.region,p.district,p.id,p.rawCategory].join(' ')).includes(q))
 .map(p=>({p,e:Number(regionEvidence(row,p)),s:tokenScore(titleKey(row.name,cat),titleKey(p.name,cat))}))
 .sort((a,b)=>b.s-a.s||b.e-a.e||a.p.name.localeCompare(b.p.name));
 return ranked.slice(0,limit).map(x=>candidate(x.p));
}
export function selectedProgress(review,points){const allowed=new Set(points.map(p=>p.id));return [...new Set(review.map(r=>r.matchId).filter(id=>id&&allowed.has(id)))];}
export function mergeExternalProgress(ledger,review,points){
 const allowed=new Set(points.map(p=>p.id)),byKey=new Map(ledger.map(r=>[externalKey(r),r]));
 const claims=new Map(ledger.filter(r=>r.matchId).map(r=>[r.matchId,externalKey(r)]));
 for(const r of review){
  const key=externalKey(r.row);if(!key)continue;
  const prior=byKey.get(key);let matchId=r.matchId&&allowed.has(r.matchId)?r.matchId:null;
  // Preserve existing confirmed links when a reimport has no replacement;
  // do not double-claim a native location using two external IDs.
  if(matchId&&claims.has(matchId)&&claims.get(matchId)!==key)matchId=null;
  if(!matchId&&prior?.matchId&&!r.manualChoice)matchId=prior.matchId;
  if(prior?.matchId&&prior.matchId!==matchId&&claims.get(prior.matchId)===key)claims.delete(prior.matchId);
  if(matchId)claims.set(matchId,key);
  const {linkedId,point,...record}=r.row;
  byKey.set(key,{...prior,...record,found:true,matchId:matchId||null});
 }
 return [...byKey.values()];
}
export function exportProgress(points,found,ledger=[],extras={}){const matches=points.filter(p=>found.has(p.id));return {format:'leonida-unscripted-discoveries-v2',exportedAt:new Date().toISOString(),foundIds:[...found],locations:matches.map(p=>({id:p.id,name:p.name,category:p.rawCategory||p.type,region:p.region,source:p.source,coordinateSpace:p.coordinateSpace,x:p.x,y:p.y,found:true})),externalDiscoveries:ledger,...(extras.locationDetails?{locationDetails:extras.locationDetails}:{}),...(extras.secondaryCompletedIds?{secondaryCompletedIds:extras.secondaryCompletedIds}:{}),...(extras.spawnAccess?{spawnAccess:extras.spawnAccess}:{})};}
