// Companion-created factual summaries of individual entries reported in
// public gameplay guides, bound to exact bundled marker IDs. Not game artwork
// or extracted guide text. Unconfirmed requirements remain optional.
export const GUIDE_SOURCES=Object.freeze({
  jumps:{name:'GTA Vice — Stunt Jumps guide',url:'https://www.gtavice.net/guides/stunt-jumps'},
  cards:{name:'Cavaliers Gaming — Collectible Cards',url:'https://www.cavaliersgaming.com/games/gta-6/collectible-cards/'}
});
const J=(label,fields={})=>({label,source:'jumps',...fields});
export const STUNT_GUIDE=Object.freeze({
 'gg:native_stuntjump_f98a3000_966439620':J('Successfully land in a Declasse Burrito.',{vehicleModel:'Declasse Burrito',plan:true}),
 'gg:native_stuntjump_f989b000_602161326':J('Touch down on West Royale Street.',{landing:'West Royale Street',plan:true}),
 'gg:native_stuntjump_f98c6000_3427100789':J('Land on the Mariner’s Highway.',{landing:'Mariner’s Highway',plan:true}),
 'gg:native_stuntjump_f989b000_2500718798':J('Use a stolen vehicle and bring your partner.',{ownership:'stolen',partner:true,plan:true}),
 'gg:native_stuntjump_f98c6000_309456425':J('Land in a stolen vehicle while the HUD shows three wanted stars.',{ownership:'stolen',wanted:3,plan:true}),
 'gg:native_stuntjump_f989b000_2687198725':J('Use your personal vehicle with the other protagonist aboard.',{ownership:'personal',partner:true,plan:false}),
 'gg:native_stuntjump_f989b000_188563153':J('Use a personal vehicle for the landing.',{ownership:'personal',plan:false}),
 'gg:native_stuntjump_f98c4000_2308532323':J('Cross a passing train in a law-enforcement vehicle.',{vehicleClass:'law enforcement',timing:'Train passing',plan:false}),
 'gg:native_stuntjump_f989b000_1361999423':J('Chain the East and West bridge jumps consecutively.',{pairedId:'gg:native_stuntjump_f989b000_1728885107',plan:false}),
 'gg:native_stuntjump_f989b000_1728885107':J('Chain the West and East bridge jumps consecutively.',{pairedId:'gg:native_stuntjump_f989b000_1361999423',plan:false})
});
const CARD_HINTS=Object.freeze({
 'gg:card_corkers_terrence_jackson_silver':'Check the wooden boards inside the shipping container at the farm north of Millport.',
 'gg:card_panic_marquise_bernard_standard':'Check the barrel outdoors at Island Dreams on Key Lento.',
 'gg:card_panic_santiago_lopez_standard':'Look beside the bed in the trailer south of Jason’s Key Lento house.',
 'gg:card_pounders_bingo_johnson_standard':'Search a trailer refrigerator in the park south of Gellhorn Outfitters.'
});
const clean=(x,max=1200)=>typeof x==='string'?x.trim().slice(0,max):'';
const notes=x=>Array.isArray(x)?x.map(v=>typeof v==='string'?v:typeof v?.description==='string'?v.description:'').filter(Boolean).join('; '):clean(x);
export function personalDetails(value={}){
 if(!value||typeof value!=='object')value={};
 return {hint:clean(value.hint??value.note),secondary:clean(value.secondary,700),vehicleModel:clean(value.vehicleModel,100)};
}
export function locationDetails(p={}){
 if(p.locationDetails)return p.locationDetails;
 const meta=p.metadata||{},local=personalDetails(meta.personalDetails||{}),sourceHint=clean(meta.description),sourceSecondary=notes(meta.secondary),card=CARD_HINTS[p.id],stunt=STUNT_GUIDE[p.id]||null;
 const hints=[];
 if(card)hints.push({text:card,source:'cards'});
 if(sourceHint)hints.push({text:sourceHint,source:'native'});
 if(local.hint)hints.push({text:local.hint,source:'personal'});
 const secondary=[];
 if(stunt)secondary.push({text:stunt.label,source:stunt.source});
 if(sourceSecondary)secondary.push({text:sourceSecondary,source:'native'});
 if(local.secondary)secondary.push({text:local.secondary,source:'personal'});
 if(local.vehicleModel)secondary.push({text:'Player-recorded vehicle: '+local.vehicleModel,source:'personal'});
 return {hints,secondary,stunt,local};
}
export function hasLocationDetails(d){return !!(d.hints?.length||d.secondary?.length);}
export function sourceLabel(id){return GUIDE_SOURCES[id]?.name||({native:'Source map note',personal:'Your saved notes'})[id]||'Location data';}
export function modelMatches(name,required){
 const norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
 const n=norm(name),r=norm(required);
 return !!r&&(n===r||n.endsWith(' '+r));
}
// Only these guide-backed secondary conditions can currently be planned
// without guessing a personal-vehicle state, train timing or game availability.
export function canPlanSecondary(p,s,profile){
 const g=locationDetails(p).stunt;if(!g?.plan)return false;
 if(g.partner&&(s.chapter<2||s.crew==='solo'))return false;
 if(g.wanted&&(profile!=='pressure'||['lawful','low-profile','careful'].includes(s.drivingRule)))return false;
 if(g.ownership==='stolen'&&['lawful','low-profile'].includes(s.drivingRule))return false;
 if(g.vehicleModel&&s.vehicleClass&&s.vehicleClass!=='any')return false;
 return true;
}
export function secondaryFitsBound(guide,m,prior=[]){
 if(!guide?.plan)return false;
 const car=prior.filter(st=>['car','van'].includes(st.activityId)).at(-1)?.point;
 if(guide.vehicleModel&&(!car||!modelMatches(car.name,guide.vehicleModel)))return false;
 if(guide.partner&&m.crew!=='With partner')return false;
 if(guide.ownership==='stolen'&&!m.settings.requiredStuntStolen)return false;
 if(m.settings.requiredStuntWanted&&guide.wanted!==m.settings.requiredStuntWanted)return false;
 if(guide.wanted&&(m.profile!=='pressure'||m.settings.requiredStuntWanted!==guide.wanted||m.conditionIds?.some(c=>['lawful','low-profile','careful'].includes(c))))return false;
 return true;
}
