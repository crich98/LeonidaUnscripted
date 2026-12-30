export const REGIONS = ['Vice City', 'Leonida Keys', 'Port Gellhorn', 'Grassrivers', 'Ambrosia', 'Mount Kalaga'];
export const TYPES = {
  'transit':'Public transit', 'food':'Food & drink', 'shopping':'Shopping', 'recreation':'Leisure & sport', 'race':'Racing',
  'nature':'Nature & wildlife', 'landmark':'Landmarks', 'water':'Water & marinas', 'stunt':'Stunt locations',
  'vehicle':'Vehicles', 'service':'Vehicle services', 'hideout':'Gang operations', 'robbery':'Robbery locations',
  'fence':'Fences', 'collectible':'Discoveries & collectibles', 'safehouse':'Safehouses', 'other':'Other locations'
};
export const SOURCES = {
  starter: { name:'Research starter', url:'https://www.powerpyx.com/gta-6-grand-theft-auto-vi-wiki-strategy-guide/', license:'Manually curated factual location names; no map art or precise coordinates.', coordinates:'None' },
  open: { name:'Open GTA 6 Map', url:'https://github.com/fbritoferreira/gta6', license:'CC BY 4.0 (community data only); normalized names and categories, original UI; no game artwork.', coordinates:'Source map units or GeoJSON coordinates' },
  gg: { name:'gta6.gg open data', url:'https://gta6.gg/apis/', license:'CC BY 4.0; GTAVIMap by Jean Ropke, subject to rights of game owners. Normalized data; no artwork.', coordinates:'Native game units' },
  file: { name:'Imported file', url:'', license:'User-supplied dataset; verify permission and attribution before redistribution.', coordinates:'Source coordinates' }
};

// Named locations from post-launch guide research, without invented coordinates.
const rows = [
  ['Leaf Links Golf Challenge','recreation','Vice City'], ['Vice Beach','landmark','Vice City'], ['Little Cuba','landmark','Vice City'],
  ['Downtown Vice City','landmark','Vice City'], ['La Perle','landmark','Vice City'], ['Vespucci Island','landmark','Vice City'],
  ['VCIA Airport','vehicle','Vice City'], ['Griffin Shooting Range','recreation','Vice City'], ['Stockyard bus stop','transit','Vice City'],
  ['Little Cuba bus stop','transit','Vice City'], ['Vice Decor District bus stop','transit','Vice City'], ['Vice City Global Boatyard','landmark','Vice City'],
  ['Port Vice City Sanitation','landmark','Vice City'], ['Drip Drops, La Perle','shopping','Vice City'], ['King Gator Adventure Golf','recreation',null],
  ['Frontier Adventure Golf','recreation',null], ['Dino Golf Challenge','recreation',null], ['Rodgers Ranch & Shooting Range','recreation',null],
  ['Key Lento','landmark','Leonida Keys'], ['The Rusty Anchor','food','Leonida Keys'], ['The Cheeky Mutineer','food','Leonida Keys'],
  ['Kenton’s dive shop','water','Leonida Keys'], ['Mile Zero Air Station','landmark','Leonida Keys'], ['Port Gellhorn','landmark','Port Gellhorn'],
  ['Starlet Motel','landmark','Port Gellhorn'], ['Gellhorn Raceway','race','Port Gellhorn'], ['Kingpin Bowling','hideout','Port Gellhorn'],
  ['Port Gellhorn Garage','service','Port Gellhorn'], ['Pelican Valley','nature','Grassrivers'], ['Watson Bay','water','Grassrivers'],
  ['Bobcat Key','landmark','Grassrivers'], ['Tola Bay','water','Grassrivers'], ['Ambrosia','landmark','Ambrosia'], ['Ambrosia Raceway','race','Ambrosia'],
  ['Allied Crystal','landmark','Ambrosia'], ['Lake Leonida','water','Ambrosia'], ['Mount Kalaga National Park','nature','Mount Kalaga'],
  ['Mount Kalaga Visitor Center','landmark','Mount Kalaga'], ['Lake Tallaloko','water','Mount Kalaga'], ['Lovers Lookout','landmark','Mount Kalaga'],
  ['Mount Kalaga summit BASE jump','stunt','Mount Kalaga'], ['Killtelligence Provisions','nature',null], ['Mount Hailes Golf Challenge','recreation',null],
  ['Waxman ferry terminal','transit',null], ['Dalton ferry terminal','transit',null], ['Catalan Blvd bus stop','transit',null],
  ['Westbrook Dr bus stop','transit',null], ['Admiral Cswy bus stop','transit',null], ['Hyde Island','landmark',null],
  ['Ocean Beach','landmark','Vice City'], ['Balsero','landmark','Vice City'], ['Salton','landmark',null]
];
export const STARTER = rows.map(([name,type,region],i) => ({id:`starter-${i+1}`, name,type, region:region || 'Other Leonida', rawCategory:type, x:null,y:null, source:'starter', locationConfidence:'named only', metadata:{}}));

export const CAPABILITIES = [
  ['walk','Walk, explore, observe','native',1,'All characters; no special item.'],
  ['transit','Ride bus, train or ferry','native',1,'Service presence and arrivals are variable; no guaranteed timetable.'],
  ['photo','Take phone photographs','native',1,'Photo camera; not video recording.'],
  ['fly','Fly fixed-wing aircraft','conditional',1,'Mapped aircraft spawn and native stunt compatibility must be verified in-game.'],
  ['boat','Travel by boat','conditional',1,'Check actual vessel, access and waterways; the app does not chart navigation channels.'],
  ['drive','Drive normal vehicles','native',1,'Vehicle availability is not guaranteed; refuel as needed.'],
  ['scan','Scan vehicles / observe wildlife','native',1,'WAiNK app and binoculars; verify tools in early saves.'],
  ['leisure','Play listed sports and minigames','native',1,'Specific venue or activity may have a separate unlock.'],
  ['fish','Fish or explore water','native',1,'Use existing rod or appropriate water equipment.'],
  ['dive','Scuba exploration','conditional',1,'Requires access to scuba gear and a suitable location.'],
  ['hunt','Hunting jobs','conditional',2,'Jason only; hunting contact unlock in Chapter 2.'],
  ['register','Register and store vehicles','conditional',2,'Requires Chapter 2 vehicle registration unlock.'],
  ['duo','Play together / switch freely','conditional',2,'After free switching unlock; no scripted constraints.'],
  ['gang','Clear an available gang operation','conditional',2,'Target must be accessible and active in the current save.'],
  ['robbery','In-game business robberies','conditional',3,'Banks, convenience stores, payday lenders, jewelry, pawn and liquor stores are mapped target candidates. Confirm each actual native robbery interaction and required unlock/equipment in your save. Restaurant and clothing-store hits are optional side opportunities only; a mapped storefront does not prove it is robbable.'],
  ['fence','Sell stolen in-game goods','conditional',2,'Requires unlocked fence that accepts your item.'],
  ['racing','Participate in unlocked races','conditional',2,'Race type and progression vary; use an active race.'],
  ['stunt','Attempt stunt challenges','conditional',1,'Vehicle/equipment appropriate to stunt; use available target.'],
  ['wanted','In-game wanted-level challenge','native',1,'Use game HUD; no external telemetry.'],
  ['job','Work-roleplay framing','simulated',1,'Context only. Actual objectives require driving, arrival, parking and exiting; no fictional payment or cargo mechanics.'],
  ['reputation','Director reputation and XP','simulated',1,'Tracked by the companion app, not the game.'],
  ['story','Fictional mission narrative','simulated',1,'No in-game NPCs, dialogue, triggers or items are spawned.']
].map(([id,name,status,minChapter,note])=>({id,name,status,minChapter,note}));
