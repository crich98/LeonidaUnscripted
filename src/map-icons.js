import {atlasGroupId} from './atlas-filters.js';
// Original 24-unit pictograms, not extracted or traced game sprites.
// Resolve the native marker category first, then its broad atlas group.
const L=(...v)=>({kind:'line',v}),C=(x,y,r)=>({kind:'circle',x,y,r}),R=(x,y,w,h)=>({kind:'rect',x,y,w,h});
const GLYPHS={
 bank:[L(3,9,12,3,21,9,3,9),L(5,11,5,18),L(10,11,10,18),L(14,11,14,18),L(19,11,19,18),L(3,20,21,20)],
 cash:[R(3,5,18,14),L(6,8,18,8),L(6,16,18,16),C(12,12,2.5)],
 store:[L(4,10,4,21,20,21,20,10),L(3,10,5,4,19,4,21,10,3,10),R(8,13,4,8),R(15,13,3,3)],
 jewel:[L(3,9,7,4,17,4,21,9,12,21,3,9,21,9),L(7,4,9,9,12,21,15,9,17,4)],
 pawn:[L(4,5,15,5,21,11,12,20,4,12,4,5),C(8,9,1.3),L(11,12,16,12),L(13.5,10,13.5,14)],
 bottle:[L(9,3,15,3,15,7,18,11,18,20,6,20,6,11,9,7,9,3),L(6,13,18,13),L(6,17,18,17)],
 restaurant:[L(5,3,5,8,7,10,9,8,9,3),L(7,3,7,21),L(17,3,15,6,15,12,18,12,18,21),L(18,3,18,12)],
 coffee:[L(4,8,17,8,17,15,15,18,7,18,4,15,4,8),L(17,10,21,10,21,14,17,15),L(3,21,20,21),L(9,3,8,5),L(14,3,13,5)],
 clothing:[L(4,6,9,3,10,6,14,6,15,3,20,6,23,11,19,14,17,11,17,21,7,21,7,11,5,14,1,11,4,6)],
 bag:[R(5,8,14,13),L(9,8,9,5,10,3,14,3,15,5,15,8)],
 bus:[R(4,3,16,16),L(5,12,19,12),L(8,5,8,10),L(16,5,16,10),C(7,16,1),C(17,16,1),L(7,19,7,21),L(17,19,17,21)],
 train:[R(5,3,14,15),L(6,11,18,11),C(8,15,1),C(16,15,1),L(8,18,4,22),L(16,18,20,22),L(6,21,18,21)],
 boat:[L(4,13,9,13,9,7,15,7,18,13,21,13,18,19,6,19,3,13,4,13),L(3,22,7,21,12,22,17,21,21,22)],
 plane:[L(12,2,14,9,21,12,21,15,14,13,14,19,17,21,12,20,7,21,10,19,10,13,3,15,3,12,10,9,12,2)],
 helicopter:[L(3,4,21,4),L(12,4,12,8),L(4,10,9,10,11,8,16,8,20,12,20,16,11,16,8,13,4,13,2,11,4,10),L(8,19,20,19),L(12,16,11,19),L(18,16,19,19)],
 car:[L(3,11,6,5,18,5,21,11,21,18,3,18,3,11,21,11),L(5,18,5,21),L(19,18,19,21),C(7,15,1.3),C(17,15,1.3)],
 truck:[R(2,5,13,12),L(15,9,19,9,22,13,22,17,15,17),C(6,19,2),C(18,19,2)],
 bike:[C(5,17,4),C(19,17,4),L(5,17,10,7,15,17,5,17),L(10,7,16,7,19,17),L(8,6,12,6),L(15,7,14,4,18,4)],
 motorcycle:[C(5,18,3.5),C(19,18,3.5),L(5,18,9,11,15,13,19,18),L(10,11,7,8,12,8),L(15,13,17,6,20,6)],
 gas:[R(4,3,11,18),R(6,5,7,6),L(15,9,19,9,21,12,21,18,19,20,17,18,17,15),L(2,21,17,21)],
 service:[L(5,5,9,9,7,11,3,7,3,12,7,16,11,15,17,21,21,17,15,11,16,7,12,3,7,3,11,7,9,9)],
 carwash:[L(4,10,7,6,17,6,20,10,20,17,4,17,4,10,20,10),L(6,17,6,19),L(18,17,18,19),L(3,3,3,5),L(12,2,12,4),L(21,3,21,5)],
 spray:[R(8,8,8,13),R(9,4,6,4),L(15,5,20,4),L(15,5,21,7),L(15,5,19,9),L(8,13,16,13)],
 charge:[L(13,2,5,13,11,13,10,22,19,10,13,10,13,2)],
 jump:[L(2,20,9,20,16,13,22,13),L(6,13,10,9,16,5,20,5),L(16,2,20,5,17,9)],
 bridge:[L(2,8,22,8),L(3,8,3,18),L(21,8,21,18),L(3,17,8,12,16,12,21,17),L(6,21,12,18,18,21)],
 knife:[L(5,7,16,18),L(8,3,17,12,21,19,14,15,10,11,5,11,3,8,8,9,8,3)],
 parachute:[L(2,9,4,5,8,3,16,3,20,5,22,9,2,9),L(2,9,12,20,22,9),L(8,9,12,20,16,9),C(12,21,1.2)],
 flag:[L(5,22,5,3,20,3,20,14,5,14),L(10,3,10,14),L(15,3,15,14),L(5,8.5,20,8.5)],
 card:[R(5,3,14,18),L(9,7,15,7),L(9,17,15,17),L(12,10,15,13,12,16,9,13,12,10)],
 book:[L(12,5,7,3,2,4,2,19,7,18,12,20,17,18,22,19,22,4,17,3,12,5,12,20)],
 star:[L(12,2,15,9,22,9,16,14,18,21,12,17,6,21,8,14,2,9,9,9,12,2)],
 music:[L(9,18,9,5,20,3,20,15),C(5.5,18,3.5),C(16.5,15,3.5)],
 meteor:[C(15,15,6),L(3,3,10,10),L(8,2,13,8),L(2,8,7,13),C(16,13,1.1)],
 mural:[R(3,4,18,16),L(5,17,10,11,14,15,17,12,20,16),C(15,8,2)],
 camera:[R(3,7,18,13),L(6,7,8,4,16,4,18,7),C(12,13,4)],
 ball:[C(12,12,9),L(3,12,21,12),L(12,3,12,21),L(6,5,9,12,6,19),L(18,5,15,12,18,19)],
 arcade:[R(5,3,14,18),R(8,6,8,7),L(8,16,8,18),L(7,17,9,17),C(16,17,.7)],
 golf:[L(6,21,20,21),L(12,20,12,3,21,7,12,10),C(7,18,1)],
 fish:[L(3,12,8,8,14,8,19,12,22,8,22,16,19,12,14,16,8,16,3,12),C(8,11.5,.8)],
 tree:[L(12,2,3,14,8,14,3,19,21,19,16,14,21,14,12,2),L(12,19,12,22)],
 target:[C(12,12,9),C(12,12,5),C(12,12,1)],
 home:[L(2,11,12,3,22,11),L(5,10,5,21,19,21,19,10),R(10,15,4,6)],
 safe:[R(3,3,18,18),R(6,6,12,12),C(12,12,3),L(12,9,12,15),L(9,12,15,12)],
 landmark:[L(12,3,18,8,16,20,8,20,6,8,12,3),L(3,21,21,21),L(9,9,15,9)],
 person:[C(12,7,4),L(4,21,4,17,7,13,17,13,20,17,20,21,4,21)],
 mystery:[C(10,10,6),L(14,14,21,21),L(8,7,10,5,12,7,12,9,10,11),C(10,13,.65)],
 pin:[C(12,9,5),L(8,13,12,21,16,13)]
};
const types={transit:'bus',food:'restaurant',shopping:'bag',recreation:'ball',race:'flag',nature:'tree',landmark:'landmark',water:'boat',stunt:'jump',vehicle:'car',service:'service',hideout:'home',robbery:'cash',fence:'pawn',collectible:'star',safehouse:'home',other:'pin'};
export function iconKey(p={}){
 const grouping=atlasGroupId(p);if(grouping==='characters')return 'person';if(grouping==='mysteries')return 'mystery';if(grouping==='story')return 'book';if(grouping==='ultimate')return 'star';
 const c=String(p.metadata?.category||p.rawCategory||'').toLowerCase(),g=String(p.metadata?.group||'').toLowerCase(),v=c+' '+g;
 if(/pay_n_spray|pay.*spray/.test(c))return 'spray';
 if(/payday|loan/.test(c))return 'cash';
 if(/jewel/.test(c))return 'jewel';
 if(/pawn|fence/.test(c))return 'pawn';
 if(/\bbanks?\b|_banks|bank_/.test(c))return 'bank';
 if(/convenience|mini.mart/.test(c))return 'store';
 if(/liquor/.test(c))return 'bottle';
 if(/classified_|region_(thrift|formal|souvenir)/.test(c))return 'clothing';
 if(/cafes|coffee|juice/.test(c))return 'coffee';
 if(/fast_food|street_food|food_kiosks|restaurant/.test(c))return 'restaurant';
 if(/bus.stop/.test(c))return 'bus';
 if(/train.station|rail.station/.test(c))return 'train';
 if(/ferry|marina|dock/.test(c))return 'boat';
 if(/vehicle/.test(v)){
   if(/helicopter/.test(v))return 'helicopter';if(/planes|aircraft/.test(v))return 'plane';if(/boats|watercraft/.test(v))return 'boat';
   if(/bicycle/.test(v))return 'bike';if(/motorcycle|motorbike/.test(v))return 'motorcycle';if(/trucks|vans|commercial|industrial/.test(v))return 'truck';
 }
 if(/knife.flight/.test(c))return 'knife';if(/under.bridge/.test(c))return 'bridge';if(/base.jump/.test(c))return 'parachute';if(/stunt.jump/.test(c))return 'jump';
 if(/gas.station/.test(c))return 'gas';if(/electric.charg/.test(c))return 'charge';if(/car.wash/.test(c))return 'carwash';
 if(/world_arcade/.test(c))return 'arcade';if(/golf/.test(c))return 'golf';if(/basketball|pool_table|sports/.test(c))return 'ball';
 if(/cards_/.test(c))return 'card';if(/reading|book/.test(c))return 'book';if(/playlist|music/.test(c))return 'music';if(/meteorite/.test(c))return 'meteor';if(/mural|street_art/.test(c))return 'mural';
 if(/shooting.range/.test(c))return 'target';if(/fishing/.test(c))return 'fish';if(/warden|wildlife|plants/.test(c))return 'tree';if(/\bsafe\b|_safes|safe_/.test(c))return 'safe';
 return types[p.type]||'pin';
}
export function glyphSVG(key){
 const items=GLYPHS[key]||GLYPHS.pin;
 const shapes=items.map(a=>a.kind==='line'?'<polyline points="'+a.v.reduce((s,v,i)=>s+(i%2?',':i?' ':'')+v,'')+'"/>':a.kind==='circle'?'<circle cx="'+a.x+'" cy="'+a.y+'" r="'+a.r+'"/>':'<rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" rx="1"/>').join('');
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shapes+'</svg>';
}
export function drawGlyph(ctx,key,x,y,size,ink='#fff4dc'){
 const a=GLYPHS[key]||GLYPHS.pin;ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/24,size/24);ctx.strokeStyle=ink;ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';
 for(const p of a){ctx.beginPath();if(p.kind==='line'){ctx.moveTo(p.v[0],p.v[1]);for(let i=2;i<p.v.length;i+=2)ctx.lineTo(p.v[i],p.v[i+1]);}else if(p.kind==='circle')ctx.arc(p.x,p.y,p.r,0,Math.PI*2);else ctx.rect(p.x,p.y,p.w,p.h);ctx.stroke();}
 ctx.restore();
}
export function drawMapIcon(ctx,p,x,y,r,color,found=false){
 ctx.save();ctx.globalAlpha=found?.72:1;const s=r*2,rr=5;ctx.beginPath();ctx.moveTo(x-r+rr,y-r);ctx.lineTo(x+r-rr,y-r);ctx.quadraticCurveTo(x+r,y-r,x+r,y-r+rr);ctx.lineTo(x+r,y+r-rr);ctx.quadraticCurveTo(x+r,y+r,x+r-rr,y+r);ctx.lineTo(x-r+rr,y+r);ctx.quadraticCurveTo(x-r,y+r,x-r,y+r-rr);ctx.lineTo(x-r,y-r+rr);ctx.quadraticCurveTo(x-r,y-r,x-r+rr,y-r);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#fff1d1';ctx.lineWidth=1.7;ctx.stroke();drawGlyph(ctx,iconKey(p),x,y,s*.76);ctx.globalAlpha=1;
 if(found){ctx.beginPath();ctx.arc(x+r-2,y+r-2,5.5,0,Math.PI*2);ctx.fillStyle='#f9e9c9';ctx.fill();ctx.strokeStyle='#204c42';ctx.lineWidth=1.4;ctx.stroke();ctx.beginPath();ctx.moveTo(x+r-5,y+r-2);ctx.lineTo(x+r-3,y+r);ctx.lineTo(x+r+1,y+r-4);ctx.stroke();}
 ctx.restore();
}
