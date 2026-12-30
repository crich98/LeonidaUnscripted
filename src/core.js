import { STARTER, SOURCES, CAPABILITIES, REGIONS, TYPES } from './data.js';
import { connectGeometry, enrichRegions } from './map-engine.js';
import { generateScenario } from './scenarios.js';
import {difficultyFor} from './difficulty.js';
import { composeMission } from './director-engine.js';
import { accessAllows } from './spawn-access.js';
import { createRoutePlan } from './map-engine.js';

export const MODES = { everyday:'Everyday life', discovery:'Exploration', action:'Action', intense:'High stakes' };
const text = v => typeof v === 'string' ? v.trim() : '';
const num = v => v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
const arr = v => Array.isArray(v) ? v : [];
const key = v => text(v).toLowerCase().replace(/[^a-z0-9]+/g,' ');

export function classify(raw) {
  const s = key(raw);
  if(/native under bridges|native knife flights|native base jumps|native stunt jumps/.test(s)) return 'stunt';
  if(/native vehicle model/.test(s)) return 'vehicle';
  if(/native region convenience stores/.test(s)) return 'robbery';
  if(/waink landmarks|named landmarks|landmark places/.test(s)) return 'landmark';
  if(/random encounter/.test(s)) return 'other';
  const tests = [
    ['transit', /bus stop|train station|metro station|ferry terminal|transit|rail station/],
    ['fence', /fence|drop off/], ['hideout', /gang operation|illegal operation|gang compound|hideout/],
    ['safehouse', /safehouse|safe house|personal home/],
    ['robbery', /bank job|\bbanks?\b|payday|smash n grab|smash and grab|stick up|robber|towable atm|pawn shop|jewelry store|\bsafes?\b/],
    ['stunt', /stunt jump|base jump|under the bridge|knife flight|parachut|drone trial/],
    ['race', /raceway|race challenge|\brace[s]?\b|\bracing\b|motocross|bmx/], ['food', /food|cafe|coffee|restaurant|\bbars?\b|\bpub\b|tavern|liquor|takeout|diner|nightclub/],
    ['shopping', /cloth|footwear|hair|salon|barber|tattoo|electronics|convenience|shop|store|retail/],
    ['recreation', /golf|pool|basketball|gym|fitness|arcade|shooting range|meditation|recreation|sports/],
    ['service', /gas station|fuel|ev charger|electric charger|garage|mod shop|car wash|pay n spray|parking/],
    ['water', /marina|dock|fishing|water|boat rental|dive shop|scuba|beach/],
    ['nature', /wildlife|hunting|animal|forest|national park|nature|trail|wetland/],
    ['vehicle', /vehicle|airfield|airport|helipad|dealership|car meet|car rental/],
    ['collectible', /collectible|card|meteorite|doubloon|treasure|waink|flamingo|magazine|mural|discovery|street art|playlist|weapon pickup/],
    ['landmark', /landmark|curiosity|place|district|building|city town|point of interest|sculpture|lookout|motel/]
  ];
  return tests.find(([,re])=>re.test(s))?.[0] || (Object.hasOwn(TYPES,s) ? s : 'other');
}

function records(payload, depth=0) {
  if (!payload || depth > 4) return [];
  if (Array.isArray(payload)) return payload.flatMap(p=>p && typeof p==='object' ? (Array.isArray(p)?records(p,depth+1):[p]) : []);
  if (typeof payload !== 'object') return [];
  if (payload.type==='FeatureCollection') return arr(payload.features);
  for (const k of ['locations','markers','places','features','data','items','results']) {
    if (payload[k] && typeof payload[k] === 'object') { const result=records(payload[k], depth+1); if (result.length) return result; }
  }
  if (payload.x != null || payload.y != null || payload.geometry || payload.position || payload.lnglat || payload.name || payload.title) return [payload];
  return Object.entries(payload).flatMap(([id,v])=>records(v,depth+1).map((r,i)=>({...r,id:r.id??r.key??`${id}-${i}`,kind:r.kind??r.category??id})));
}

function categoryLabel(categories, id) {
  if (!categories) return '';
  const values = Array.isArray(categories) ? categories : categories.categories ?? categories;
  let value = Array.isArray(values) ? values.find(v=>String(v.id??v.key??v.kind??v.slug)===String(id)) : values?.[id];
  return typeof value==='string'?value:text(value?.name||value?.label||value?.title);
}

function inferRegion(raw) {
  const s = key(raw);
  if (/vice city|vice beach|little cuba|balsero|la perle|downtown|vice dale|vespucci/.test(s)) return 'Vice City';
  if (/leonida keys|key lento|mile zero|mariana county/.test(s)) return 'Leonida Keys';
  if (/port gellhorn|gellhorn|kelly county/.test(s)) return 'Port Gellhorn';
  if (/grassrivers|watson bay|pelican valley|tola bay/.test(s)) return 'Grassrivers';
  if (/ambrosia|lake leonida|leonard county/.test(s)) return 'Ambrosia';
  if (/mount kalaga|kalaga|tallaloko|lummox county/.test(s)) return 'Mount Kalaga';
  return 'Other Leonida';
}

export function normalizeDataset(payload, {source='file', categories=null}={}) {
  const out = new Map();
  let skipped = 0;
  for (const [i,raw] of records(payload).entries()) {
    if (i>60000) break;
    const p = raw.properties && typeof raw.properties==='object' ? {...raw,...raw.properties} : raw;
    const category = text(p.kind)||text(p.category)||text(p.type)||text(p.category_id)||text(p.group)||'other';
    const label = categoryLabel(categories,category);
    const rawCategory = [category,label,text(p.group),text(p.type)].filter(Boolean).join(' / ');
    const name = text(p.name)||text(p.title)||text(p.label)||text(p.english_name)||text(p.en)||text(p.name?.en)||text(p.name_en)||text(p.description?.name)||label;
    const pos = p.position??p.coords??p.coordinate??{};
    let x=num(p.x??pos.x??p.game_x), y=num(p.y??pos.y??p.game_y), coordinateSpace='native';
    if (x===null || y===null) {
      const pair=arr(raw.geometry?.coordinates)[0]!==undefined?raw.geometry.coordinates:arr(p.lnglat).length?p.lnglat:arr(p.coordinates).length?p.coordinates:Array.isArray(pos)?pos:null;
      if (pair && !Array.isArray(pair[0])) { x=num(pair[0]); y=num(pair[1]); coordinateSpace='pair'; }
      else if (num(p.lng??p.lon)!==null && num(p.lat)!==null) {x=num(p.lng??p.lon);y=num(p.lat);coordinateSpace='pair';}
    }
    if ((x===null || y===null) && !name) {skipped++;continue;}
    const district = text(p.district)||text(p.area)||text(p.region)||text(p.county);
    const fallback = label || category.replace(/[-_]/g,' ');
    const type=classify(rawCategory+' '+(name||''));
    const id = `${source}:${String(p.id??p.key??p.markerId??`${category}-${i}`)}`;
    const minChapter = Math.max(1,Math.min(5,num(p.chapter??p.minChapter??p.min_chapter)||1));
    const result={id,name:name||`${fallback} (${i+1})`,type,region:inferRegion(district+' '+name),district,rawCategory,x:x??null,y:y??null,coordinateSpace,source,locationConfidence:x!==null&&y!==null?'community coordinates':'named only',metadata:{minChapter,missable:p.missable===true||p.missable==='true',edition:text(p.edition),description:text(p.note||p.description).slice(0,1200),secondary:p.secondaryRequirements??p.secondary_requirements??p.secondaryObjective??p.secondary_objective??p.challenge??'',collectible:p.collectible===true,category:category,group:text(p.group),z:num(p.z)}};
    if (out.has(id)) { const prior=out.get(id); if (prior.x===null&&x!==null) out.set(id,result); continue; }
    out.set(id,result);
  }
  return { points:[...out.values()], skipped };
}

async function getJSON(url, fetcher=fetch) {
  const res=await fetcher(url,{signal:AbortSignal.timeout(25000)});
  if (!res.ok) throw Error(`${res.status} from ${new URL(url).hostname}`);
  return res.json();
}
export async function connectSource(source, fetcher=fetch) {
  if (source==='open') {
    const base='https://gta6.fbritoferreira.com/data/';
    const [loc,places,categories] = await Promise.all([getJSON(base+'locations.json',fetcher),getJSON(base+'places.json',fetcher).catch(()=>null),getJSON(base+'categories.json',fetcher).catch(()=>null)]);
    const a=normalizeDataset(loc,{source,categories}), b=normalizeDataset(places,{source,categories});
    const all=new Map([...a.points,...b.points].map(p=>[p.id,p]));
    if (!all.size) throw Error('The source did not contain recognizable points. Import a JSON export manually.');
    return {source, points:[...all.values()], skipped:a.skipped+b.skipped, importedAt:new Date().toISOString()};
  }
  if (source==='gg') {
    const raw=await getJSON('https://gta6.gg/wp-json/gta6gg-map/v1/open/markers',fetcher);
    const result=normalizeDataset(raw,{source});
    if (!result.points.length) throw Error('No recognizable markers returned by the source.');
    return {...result,source,version:raw.version||null,sourceGenerated:raw.generated||null,importedAt:new Date().toISOString()};
  }
  throw Error('Unknown source');
}

export async function connectFullDataset(source='gg',fetcher=fetch) {
  const [dataset,geometry]=await Promise.all([connectSource(source,fetcher),connectGeometry(fetcher).catch(()=>null)]);
  if(geometry) enrichRegions(dataset.points,geometry);
  return {...dataset,geometry};
}

export function pointDistance(a,b) {
  if (!a||!b||a.x===null||a.y===null||b.x===null||b.y===null||a.source!==b.source||a.coordinateSpace!==b.coordinateSpace) return Infinity;
  return Math.hypot(a.x-b.x,a.y-b.y);
}
export function nearestPoint(point,points,type) {
  return points.filter(p=>p.type===type&&p.id!==point.id&&Number.isFinite(pointDistance(point,p))).sort((a,b)=>pointDistance(point,a)-pointDistance(point,b))[0]||null;
}

const pick=(a,r)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
const T = (id,mode,title,description,minutes,requirements,slots,steps,extra={})=>({id,mode,title,description,minutes,requirements,slots,steps,...extra});
export const TEMPLATES = [
  T('commute','everyday','Clock In','Your shift starts today. Get across town without a private car.',[15,45],['walk','transit','job'],[['transit'],['landmark','food','shopping']],(p)=>[
    `Start at ${p[0].name}. Check the posted service and use an available bus, train or ferry.`,
    `Make your way to ${p[1].name} using public transport and walking only.`,
    'Reach the public entrance of the destination on foot and verify arrival in-game.'],{constraints:['No stolen or private vehicles','No journey skips','Commuting challenge only; no imaginary job tasks or payments'],route:true}),
  T('errands','everyday','Out for the Morning','Give yourself a simple, useful morning routine.',[8,25],['walk'],[['food'],['shopping','landmark']],(p)=>[`Purchase or visit refreshments at ${p[0].name}.`,`Continue to ${p[1].name}; explore the publicly accessible area.`,`Return to a safe location. Record your spending if you want to track a budget.`],{constraints:['No wanted level','Use only publicly accessible spaces']}),
  T('leisure','everyday','Day Off','Take a break and spend time at a local activity.',[10,30],['leisure'],[['recreation']],p=>[`Travel to ${p[0].name}.`,`If the venue offers the listed activity in your save, complete one round or session. Otherwise explore the venue and report it unavailable.`,`Take a break and log your result.`],{constraints:['An activity must be unlocked in the current save','No unnecessary violence']}),
  T('shore','everyday','A Quiet Afternoon','Spend some time on the water or at the waterfront.',[10,30],['fish'],[['water']],p=>[`Visit ${p[0].name}.`,`If fishing is available and you have the rod, attempt one catch; otherwise take a waterfront walk.`,`Take a photograph of the surroundings.`],{constraints:['No crime','Use available equipment only']}),
  T('sightseeing','discovery','Local Correspondent','Document a small corner of the state that people usually drive past.',[10,35],['walk','photo'],[['landmark'],['landmark','food']],p=>[`Visit ${p[0].name} and photograph a distinctive detail.`,`Travel to ${p[1].name}; record a second observation.`,`Write a short note or save your photos privately.`],{constraints:['Stay in public areas','No fabricated evidence']}),
  T('nature','discovery','Field Notes','Explore the landscape and observe its wildlife.',[15,35],['walk','scan'],[['nature','water']],p=>[`Travel to ${p[0].name}.`,`Observe or study three different animals if available.`,`Record one environmental detail and return safely.`],{constraints:['No hunting required','Wildlife spawns are not guaranteed']}),
  T('hunting','discovery','A Hunter’s Morning','Take an available hunting assignment in the wilderness.',[15,35],['hunt'],[['nature']],p=>[`Travel to ${p[0].name} as Jason.`,`If the hunting contact and an appropriate target are unlocked, attempt an available native hunting activity.`,`Complete the available native hunting objective. If none is available, report the objective unavailable rather than marking it complete.`],{character:'Jason',constraints:['Jason only','Requires hunting unlock and appropriate in-game tools']}),
  T('roadtrip','discovery','Beyond the City','Take two stops on a real map-based journey.',[15,45],['drive','photo'],[['landmark','nature'],['landmark','nature','water']],p=>[`Begin near ${p[0].name} with an available road vehicle.`,`Drive to ${p[1].name}. Stop safely for fuel if needed.`,`Photograph both destinations.`],{constraints:['No fast travel','Follow accessible roads','The app does not specify unverified driving directions'],route:true}),
  T('scan','discovery','Vehicle Spotter','Explore traffic and document the vehicles you find.',[10,30],['scan','walk'],[['vehicle','landmark']],p=>[`Explore the public surroundings of ${p[0].name}.`,`Scan five distinct vehicles using the in-game vehicle database if available.`,`Record which models you encountered.`],{constraints:['No vehicle theft needed']}),
  T('dive','discovery','Below the Surface','Explore the water near a community-mapped location.',[15,35],['dive'],[['water','collectible']],p=>[`Reach ${p[0].name} and confirm the site is accessible from the water.`,`If there is an available dive location and you have the gear, explore it. If not, log the location as unsuitable.`,`Return to the surface and a safe shore or boat.`],{constraints:['Scuba gear required','Do not assume every marker is a dive site']}),
  T('race','action','Local Contender','Test your driving ability on an actual available race.',[10,30],['drive','racing'],[['race']],p=>[`Visit ${p[0].name}. Confirm a race is available in your save.`,`Enter one event with an eligible vehicle.`,`Finish the race and record your placing (or report the event unavailable).`],{constraints:['Use in-game race rules','No restart required for poor placing']}),
  T('stunt','action','Risk & Reward','Attempt a marked stunt using the required vehicle or equipment.',[10,30],['stunt'],[['stunt']],p=>[`Reach ${p[0].name}. Read its in-game stunt requirement.`,`Complete the in-game stunt at ${p[0].name} using the required equipment; report it unavailable if you cannot perform it.`,`Log success, failure or the reason it is unavailable.`],{constraints:['Three attempts maximum','Use only the correct in-game equipment']}),
  T('gang','action','Local Trouble','Take on an available in-game gang operation.',[15,35],['gang'],[['hideout']],p=>[`Visit ${p[0].name} and confirm the operation is active in your save.`,`Complete its native gameplay objective if available.`,`Leave the area and log the actual result.`],{constraints:['Do not target unrelated civilians','If already cleared or inactive, reroll the assignment']}),
  T('target','intense','High Risk Contract','A higher-risk in-game objective with a clean exit.',[20,45],['robbery','wanted'],[['robbery']],p=>[`Confirm ${p[0].name} is available as an in-game robbery target and meet its equipment requirements.`,`Complete the available in-game robbery at ${p[0].name}; mark it complete only after the actual robbery succeeds.`,`Finish the assignment only once your in-game wanted status is clear.`],{constraints:['No unrelated civilian harm','Do not invent locked targets or tools','Report an unavailable target instead of forcing it']}),
  T('escape','intense','Against the Clock','Complete a legal traversal test while managing pressure.',[15,35],['drive'],[['landmark'],['race','landmark']],p=>[`Start at ${p[0].name} with an existing vehicle.`,`Reach ${p[1].name} before the selected timer expires.`,`Finish without changing vehicles or using fast travel.`],{constraints:['Vehicle condition counts','No compulsory police pursuit','Time limit uses app real-time clock'],route:true}),
  T('wild','intense','Remote Expedition','Reach a remote site and return in a limited time window.',[20,50],['walk','drive'],[['nature'],['landmark','water']],p=>[`Prepare a suitable available vehicle and visit ${p[0].name}.`,`Reach ${p[1].name} and record a photograph or observation.`,`Return to a safe public road before the timer finishes.`],{constraints:['No fast travel','Monitor vehicle fuel','If terrain is impassable, report the route blocked'],route:true})
];

export const DEFAULT_SETTINGS={mode:'mixed',region:'All Leonida',chapter:5,character:'Either',duration:30,excludeFound:true,scenario:'auto',crew:'random',vehicleClass:'any',flightStunt:'any',aircraftAccess:'prefer',stuntSecondary:'prefer',crimeTarget:'random',sideBusinessHits:true,timeWindow:'any',strictVehicle:true,composition:'random',transport:'any',stageCount:'auto',routePolicy:'strict',avoidRecent:true,useComplications:true,drivingRule:'none',cheatDrunk:false,cheatWeather:false,gearFirearm:'unknown',gearMelee:'unknown',gearParachute:'unknown',gearFishing:'unknown',difficulty:'balanced',allowBranches:true};
function pool(points,slot,settings) {
  return points.filter(p=>slot.includes(p.type)&&(settings.region==='All Leonida'||settings.region===p.region)&&(p.metadata?.minChapter||1)<=settings.chapter&&(!p.metadata?.edition||p.metadata.edition!=='ultimate')&&!p.metadata?.missable);
}
function eligible(t,s,points) {
  if (s.mode!=='mixed'&&t.mode!==s.mode) return false;
  if (t.character&&s.character!=='Either'&&s.character!==t.character) return false;
  if (s.duration<t.minutes[0]) return false;
  if (t.requirements.some(id=>{const c=CAPABILITIES.find(c=>c.id===id);return c&&s.chapter<c.minChapter;})) return false;
  return t.slots.every(slot=>pool(points,slot,s).length>0);
}
function weightedPick(templates,rng) {
  // Genre is an explicit selector; mixed mode samples categories without a
  // separate excitement variable or rewarding one genre over another.
  const modes=[...new Set(templates.map(t=>t.mode))],mode=pick(modes,rng);return pick(templates.filter(t=>t.mode===mode),rng);
}

export function generateMission(points=STARTER,options={},rng=Math.random,context={}) {
  const {foundIds=[],excitement:deprecatedExcitement,...opts}=options;const s={...DEFAULT_SETTINGS,...opts};if(!['relaxed','balanced','hard','extreme'].includes(s.difficulty))s.difficulty='balanced';if(s.timeWindow==='random')s.timeWindow=pick(['morning','day','night'],rng);
  points=points.filter(p=>accessAllows(p,s,context));
  if(s.excludeFound){const found=new Set(foundIds);points=points.filter(p=>!found.has(p.id));}
  if(s.scenario==='compose'||s.scenario==='auto'&&context.graph?.nodes?.length){
    return composeMission(points,s,rng,context);
  }
  if(['bank-getaway','stores-flight'].includes(s.scenario)&&context.graph?.nodes?.length){
    const isBank=s.scenario==='bank-getaway';const fixedSequence=isBank?['car','bank','jump']:['car','store','store','store','plane',s.flightStunt==='knife'?'knife':s.flightStunt==='bridge'?'bridge':pick(['knife','bridge'],rng)];
    const plan=composeMission(points,{...s,mode:'intense',composition:'pressure',transport:isBank?'drive':'air',stageCount:fixedSequence.length},rng,{...context,fixedSequence});
    if(!plan.error)plan.title=isBank?'The Long Jump':'Three Stops, One Takeoff';return plan;
  }
  if(s.scenario&&s.scenario!=='auto'&&s.scenario!=='standard'){
    // Retain the two named scenarios and validate their actual mapped ground legs
    // when a native road graph is present. No false claim of route feasibility.
    for(let i=0;i<12;i++){
      const m=generateScenario(s.scenario,points,s,rng,context);if(m.error)return m;
      if(!context.graph?.nodes?.length)return m;
      const route=createRoutePlan(context.origin?[context.origin,...m.locations]:m.locations,context.geometry,{graph:context.graph});
      const gaps=route.legs.filter(l=>l.status==='unrouted').length;
      if(!gaps||s.routePolicy==='relaxed'){m.originId=context.origin?.id||null;m.feasibility={roadLegs:route.computed,directionalLegs:route.legs.filter(l=>['air','water'].includes(l.status)).length,unroutedLegs:gaps,conditionalObjectives:m.locations.length,policy:s.routePolicy};return m;}
    }
    return {error:'No connected road approach was found for this scenario. Try a broader region or relaxed routing.'};
  }
  if(s.scenario==='auto'&&['mixed','action','intense'].includes(s.mode)&&s.duration>=30&&s.chapter>=3&&rng()<.25){const scenario=generateScenario(rng()<.5?'bank-getaway':'stores-flight',points,s,rng,context);if(!scenario.error)return scenario;}
  let choices=TEMPLATES.filter(t=>eligible(t,s,points));
  if (!choices.length) return {error:'No matching missions with the selected region, duration, chapter and available map points. Broaden your filters or import more locations.'};
  while (choices.length) {
    const t=weightedPick(choices,rng), selected=[];
    for (const slot of t.slots) {
      let candidates=pool(points,slot,s).filter(p=>!selected.some(x=>x.id===p.id));
      if (!candidates.length) break;
      // Keep multi-stop challenges local where possible, using source-coordinate proximity
      // rather than pretending to know roads or transit schedules.
      if(selected.length){const prev=selected.at(-1);const same=candidates.filter(p=>p.region===prev.region&&p.region!=='Other Leonida');if(same.length)candidates=same;const near=candidates.filter(p=>Number.isFinite(pointDistance(prev,p))).sort((a,b)=>pointDistance(prev,a)-pointDistance(prev,b));if(near.length)candidates=near.slice(0,Math.min(12,Math.max(3,Math.ceil(near.length*.12))));}
      selected.push(pick(candidates,rng));
    }
    if (selected.length!==t.slots.length) {choices=choices.filter(a=>a!==t);continue;}
    const route=selected.map((p,i)=>({id:p.id,name:p.name,region:p.region,type:p.type,order:i+1,x:p.x,y:p.y,source:p.source,coordinateSpace:p.coordinateSpace,rawCategory:p.rawCategory}));
    const nearest=t.id==='commute'?nearestPoint(selected[1],points,'transit'):null;
    return {id:`mission-${Date.now()}-${Math.floor(rng()*1e6)}`,templateId:t.id,mode:t.mode,title:t.title,description:t.description,createdAt:new Date().toISOString(),duration:Math.min(s.duration,t.minutes[1]),settings:{...s,character:t.character||s.character},locations:route,steps:t.steps(selected).map((label,i)=>({id:`s${i}`,label,done:false})),timeRequirement:s.timeWindow,equipment:t.requirements.includes('dive')?['Scuba equipment']:t.requirements.includes('fish')?['Fishing rod if fishing']:t.requirements.includes('drive')?['Available road vehicle']:[],completionCriteria:['Complete the actual in-game actions at each mapped location.','Resolve accepted complications.'],failureCriteria:['If a native activity or equipment is unavailable, report the objective unavailable instead of marking it complete.'],conditionIds:[],constraints:[...(t.constraints||[]),...({night:['Begin after dark.'],day:['Begin during daylight.'],morning:['Begin 06:00–10:00 in-game.']}[s.timeWindow]||[])],requirements:t.requirements,routeHint:t.route?(t.id==='commute'?(nearest?`Nearest mapped transit point to the destination: ${nearest.name}. Use an actual service shown at the stop. Timetables and transfers are not verified.`:'Use the in-game stop signage to plan the trip. The map shows an approximate road corridor, not a confirmed transit route.'):'Follow the approximate community road route on the mission map. Verify the path in-game.'):null,complications:[],status:'planned',xp:Math.round(20+difficultyFor(s).severity*.3+(t.mode==='intense'?25:0))};
  }
  return {error:'Not enough distinct matching places. Select a larger region.'};
}

const EVENTS = [
  {id:'missed',trigger:'transit',requires:['transit'],title:'Missed connection',text:'Your next service is delayed. Wait for the next one or walk the remaining accessible route. Keep the no-private-car rule.',mode:'everyday'},
  {id:'walk',trigger:'delay',requires:[],title:'Plan B',text:'A small delay changes your plan. Complete the remaining destination by a slower, public route; do not use fast travel.',mode:'everyday'},
  {id:'fuel',trigger:'vehicle',requires:['drive'],title:'Low fuel',text:'Before continuing, find an accessible fuel or charging location appropriate to your current vehicle. If none is practical, report the remaining route blocked instead of breaking an assignment rule.',mode:'action'},
  {id:'photo',trigger:'checkpoint',requires:['photo'],title:'Extra evidence',text:'Take one additional in-game photograph of a distinctive public detail at your next destination.',mode:'discovery'},
  {id:'route',trigger:'blocked',requires:[],title:'Route blocked',text:'Find a different accessible route to the next waypoint. If no accessible route exists, flag this assignment as blocked.',mode:'action'},
  {id:'heat',trigger:'wanted',requires:[],title:'Unwanted attention',text:'You reported an active wanted level. Pause the current task and resume only once the game indicates the wanted state has cleared.',mode:'intense'},
  {id:'finish',trigger:'checkpoint',requires:[],title:'Tight deadline',text:'Finish the remaining assignment without using journey skips or fast travel. Record the actual completion time.',mode:'intense'}
];
export function complication(mission,trigger='checkpoint',rng=Math.random,now=Date.now()) {
  if (!mission||mission.status!=='active'||mission.settings.useComplications===false) return null;
  const manual=trigger!=='checkpoint';
  const config=difficultyFor(mission.settings);const cap=config.maxEvents;
  if ((mission.complications||[]).length>=cap) return null;
  const last=mission.complications?.at(-1);
  if (!manual&&last&&now-last.at<120000) return null;
  if (!manual&&rng()>config.complicationChance) return null;
  const matches=EVENTS.filter(e=>e.trigger===trigger&&e.requires.every(c=>mission.requirements.includes(c))&&!mission.complications?.some(v=>v.id===e.id));
  if (!matches.length) return null;
  const e=pick(matches,rng);
  return {...e,at:now,done:false,simulated:true};
}

export function sourceInfo(source) {return SOURCES[source]||SOURCES.file;}
export function categoriesFor(points) {return Object.entries(points.reduce((a,p)=>(a[p.type]=(a[p.type]||0)+1,a),{})).sort((a,b)=>b[1]-a[1]);}
export {REGIONS,TYPES,STARTER,CAPABILITIES};
