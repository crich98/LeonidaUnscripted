import publishedStudio from './studio-published.js';
import {prepareStudioEdits,applyStudioRoad,roadKey,buildingFootprints} from './studio-edits.js?v=0.6.11';
import {roadReviewDraft,majorClassDraft} from './road-review-draft.js';
import {roadContinuityLayer} from './road-continuity-layer.js';
import {atlasGroupId,atlasGroupInfo,atlasGroupColor} from './atlas-filters.js';
import {boundsOf,projectPoint,isAligned} from './map-engine.js';
import {reviewedMapRepairs} from './map-repairs.js';
import {iconKey,drawMapIcon,drawGlyph} from './map-icons.js';
import {roadDisplayParts,spatialIndex,displayLine,cachedBasemap} from './map-performance.js';
import {reviewedRoadFragment,roadLength,compactRoadWidth,continuousMajorRoads,candidateRoadGaps} from './map-quality.js';
// Original printed-cartography palette applied to the community vector data.
// Land-cover colors follow the supplied vector surface classifications. The
// source includes no surveyed elevations or contours; green is not elevation.
export const TERRAIN_PALETTE=Object.freeze({
  water:'#285c5e',inland:'#3c7271',shallow:'#568b87',land:'#a8b78c',park:'#748d66',
  urban:'#dcd2bf',sand:'#f1dfb0',building:'#8f8273',paved:'#a7ada8',neutral:'#e9dabb'
});
export const NAVIGATION_PALETTE=Object.freeze({water:'#38696c',inland:'#4c7e7c',shallow:'#769c97',land:'#dddcc6',park:'#c6d2af',urban:'#e7ddca',sand:'#f4e6bd',building:'#9b8e7b',paved:'#c1c4bb',neutral:'#e9e1cc'});
// Measured in screen pixels, independent of display pixel density. Only the source road classes are shown.
export const ROAD_STYLES=Object.freeze({
  minor:{width:1.5,casing:.42,edge:'#5d6158',fill:'#c0bfac',min:2.0,labelMin:5.5},
  street:{width:2.4,casing:.58,edge:'#626b62',fill:'#fffef8',min:.72,labelMin:3.3},
  main:{width:3.55,casing:.75,edge:'#665233',fill:'#ffe49a',min:0,labelMin:2.1},
  highway:{width:4.75,casing:.85,edge:'#674127',fill:'#ec9843',min:0,labelMin:1.5}
});
export const ROAD_LEGEND=Object.freeze([['highway','Highway'],['main','Main road'],['street','Local street'],['minor','Minor road / path']]);
export function roadStyle(kind,scale,navigation=false,showBelowMin=false){const style=ROAD_STYLES[kind];if(!style||(!showBelowMin&&scale<(navigation?style.min*.85:style.min)))return null;const factor=Math.min(1.26,Math.max(.58,Math.sqrt(scale)*.88));return {...style,width:style.width*factor*(navigation?1.08:1),casing:style.casing*factor};}
export const TERRAIN_LEGEND=Object.freeze([
  ['land','Unclassified land'],['park','Mapped parks / green space'],
  ['urban','Built-up area'],['building','Mapped building footprint'],['paved','Mapped pavement'],['sand','Sand / beaches'],
  ['shallow','Mapped shallows'],['inland','Enclosed water'],['water','Other water']
]);
export const SURFACE_ORDER=Object.freeze(['urban','park','sand','paved']);
export const LEG_COLORS=['#b8441c','#b8441c','#b8441c','#b8441c','#b8441c'];
export const CATEGORY_COLORS={transit:'#176a73',food:'#a54b22',shopping:'#77547e',recreation:'#486b37',race:'#9b4337',nature:'#3c674f',landmark:'#875a22',water:'#216788',stunt:'#a54c20',vehicle:'#3e5967',service:'#536748',hideout:'#9b3f3b',robbery:'#9b3f3b',fence:'#805b2e',collectible:'#725286',safehouse:'#31665d',other:'#566366'};
export const CATEGORY_MARKS={transit:'T',food:'F',shopping:'S',recreation:'R',race:'⚑',nature:'✳',landmark:'◆',water:'≈',stunt:'↗',vehicle:'V',service:'+',hideout:'!',robbery:'$',fence:'≡',collectible:'★',safehouse:'H',other:'•'};
const cache=new WeakMap();
const overlaps=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minY<=b.maxY&&a.maxY>=b.minY;
const addBounds=(a,b)=>({minX:Math.min(a.minX,b.minX),minY:Math.min(a.minY,b.minY),maxX:Math.max(a.maxX,b.maxX),maxY:Math.max(a.maxY,b.maxY)});
const extend=(b,size=55)=>{const w=Math.max(b.maxX-b.minX,size),h=Math.max(b.maxY-b.minY,size);const x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2;return {minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2};};
export function mapIndex(geometry){
  if(!geometry)return null;if(cache.has(geometry))return cache.get(geometry);
  const line=(a,isRoad=false)=>(a||[]).map(g=>({...g,b:boundsOf(g.coords),length:roadLength(g.coords),uncertain:isRoad?reviewedRoadFragment(g):null}));
  const poly=a=>(a||[]).map(g=>({...g,areas:g.rings.map(ringArea),b:g.rings.reduce((s,r)=>addBounds(s,boundsOf(r)),{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity})}));
  const roads=line(geometry.roads,true),rails=line(geometry.rails),land=poly(geometry.land),surface=poly(geometry.surface),districts=poly(geometry.districts),buildings=poly(buildingFootprints(geometry));
  const inland=land.flatMap(p=>p.rings.slice(1).map(r=>({rings:[r],b:boundsOf(r)})));
  const parts=roadDisplayParts(roads),continuous=continuousMajorRoads(roads);
  const major=new Set();
  for(const r of roads)if(!r.uncertain&&['highway','main'].includes(r.kind))for(const p of r.coords)major.add(p.join(','));
  roads.forEach((r,i)=>{
    r.studioId="source:"+i;
    r.continuous=continuous.has(i);
    r.parts=parts[i].map(({coords})=>({coords}));
    const c=r.coords;
    r.link=c.length>1&&c[0].join(',')!==c.at(-1).join(',')&&major.has(c[0].join(','))&&major.has(c.at(-1).join(','));
  });
  const b=[...land,...roads].reduce((s,g)=>addBounds(s,g.b),{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity});
  const bySurface=Object.fromEntries(['shallow',...SURFACE_ORDER].map(layer=>[layer,spatialIndex(surface.filter(p=>p.layer===layer))]));
  const result={roads,rails,land,surface,buildings,districts,repairs:reviewedMapRepairs(geometry),labels:geometry.labels||[],bounds:b,index:{roads:spatialIndex(roads),rails:spatialIndex(rails),land:spatialIndex(land),inland:spatialIndex(inland),surface:bySurface,buildings:spatialIndex(buildings),districts:spatialIndex(districts)}};
  cache.set(geometry,result);return result;
}
const pointCache=new WeakMap();
function projectedPoints(points){
  if(pointCache.has(points))return pointCache.get(points);
  const items=[];for(const p of points){const q=projectPoint(p);if(!q)continue;items.push({p,q,aligned:isAligned(p),info:atlasGroupInfo(p),b:{minX:q[0],maxX:q[0],minY:q[1],maxY:q[1]}});}
  const result={items,index:spatialIndex(items),aligned:items.some(i=>i.aligned),bounds:boundsOf(items.map(i=>i.q)),byId:new Map(items.map(i=>[i.p.id,i]))};pointCache.set(points,result);return result;
}
export function routeBounds(route){const all=(route?.waypoints||[]).map(p=>p.projected).filter(Boolean);for(const l of route?.legs||[])all.push(...(l.path||[]));return all.length?extend(boundsOf(all),18):null;}
export function makeView(mode='atlas'){return {zoom:1,dx:0,dy:0,focus:null,overview:false,navigation:mode==='director',drawn:[],emphasis:'all',backgroundOpacity:.30,density:'clean',layers:{route:mode!=='atlas',objectives:mode!=='atlas',points:mode==='atlas',terrain:true,buildings:true,roads:true,labels:true,districts:true,landmarks:true,streetNames:true,isolatedRoads:false,landRepairs:true,allRoads:false,roadGaps:false,reconstructedRoads:true,originalRoads:false,reviewedRoadDraft:true,majorClassDraft:true,crossClassGaps:false},drag:null,interacting:false};}
function path(ctx,coords,xy){if(!coords?.length)return;const first=xy(coords[0]);ctx.moveTo(...first);for(let i=1;i<coords.length;i++)ctx.lineTo(...xy(coords[i]));}
// Draw each polygon separately: its inner rings are water, while another
// polygon inside that water is a separate island. Never globally XOR land.
function ringArea(r){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return Math.abs(a/2);}
function drawPoly(ctx,p,xy,outline=null,scale=1){ctx.beginPath();for(const ring of p.rings){path(ctx,ring,xy);ctx.closePath();}ctx.fill('evenodd');
  // Coastline outlines used to be almost as wide as tiny islands / holes.
  // Keep the fill geometry intact, and omit outlines of subpixel features.
  if(outline){ctx.beginPath();let count=0;for(let i=0;i<p.rings.length;i++){const ring=p.rings[i];if((p.areas?.[i]??ringArea(ring))*scale*scale<10)continue;path(ctx,ring,xy);ctx.closePath();count++;}if(count){ctx.lineWidth=Math.min(.55,Math.max(.16,scale*.18));ctx.strokeStyle=outline;ctx.stroke();}}
}
export function mapTransform(bounds,w,h,view={}){const pad=14,b=view.focus||extend(bounds,12),sx=Math.max(1,w-2*pad)/Math.max(1,b.maxX-b.minX),sy=Math.max(1,h-2*pad)/Math.max(1,b.maxY-b.minY),scale=Math.max(.001,Math.min(sx,sy)*(view.zoom||1)),cx=(b.maxX+b.minX)/2,cy=(b.maxY+b.minY)/2,dx=view.dx||0,dy=view.dy||0;return {scale,xy:p=>[w/2+dx+(p[0]-cx)*scale,h/2+dy+(p[1]-cy)*scale],invert:(x,y)=>[(x-w/2-dx)/scale+cx,(y-h/2-dy)/scale+cy]};}
function stroke(ctx,line,xy,width,color,dash=[]){if(!line||line.length<2)return;ctx.beginPath();path(ctx,line,xy);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();ctx.setLineDash([]);}
function pin(ctx,sx,sy,label,color,number,{current=false,showLabel=false,glyph=null}={}){
  ctx.save();const r=current?15:13;ctx.shadowColor='#183c3b55';ctx.shadowBlur=3;ctx.beginPath();ctx.moveTo(sx,sy+2);ctx.bezierCurveTo(sx-r*.54,sy-5,sx-r,sy-10,sx-r,sy-16);ctx.arc(sx,sy-16,r,Math.PI,0);ctx.bezierCurveTo(sx+r,sy-10,sx+r*.54,sy-5,sx,sy+2);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#fff4d9';ctx.lineWidth=current?3:2;ctx.stroke();ctx.font=`700 ${current?14:12}px Fraunces, Georgia, serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff7e5';if(glyph)drawGlyph(ctx,glyph,sx,sy-16,r*1.5);else ctx.fillText(String(number),sx,sy-16);if(showLabel&&label){ctx.font='700 11px DM Sans, sans-serif';ctx.textAlign='left';const text=label.length>32?label.slice(0,30)+'…':label,wide=ctx.measureText(text).width+14;ctx.fillStyle='#faf2dceF';ctx.strokeStyle='#8e8873';ctx.lineWidth=.7;let x=sx+r+6;if(x+wide>ctx.canvas.width/(Math.min(2,globalThis.window?.devicePixelRatio||1)))x=sx-r-wide-6;ctx.fillRect(x,sy-24,wide,20);ctx.strokeRect(x,sy-24,wide,20);ctx.fillStyle='#253a36';ctx.fillText(text,x+7,sy-14);}ctx.restore();return r;
}
// Screen-space clustering keeps markers readable, not just points-per-pixel.
// The returned representative has the original ids so clusters can be inspected.
export function clusterPoints(points,cellSize=32){const cells=new Map();for(const item of points){const key=`${Math.floor(item.sx/cellSize)},${Math.floor(item.sy/cellSize)}`;const q=cells.get(key)||{items:[],sx:0,sy:0};q.items.push(item);q.sx+=item.sx;q.sy+=item.sy;cells.set(key,q);}return [...cells.values()].map(q=>({items:q.items,sx:q.sx/q.items.length,sy:q.sy/q.items.length}));}
// Cluster adjacent grid cells if their markers would touch. Every source ID
// is retained and each cluster has a consistent screen-space separation.
export function markerClusters(points,cellSize=64,spacing=34,emphasis='all'){
  const primary=item=>(item.info||atlasGroupInfo(item.p)).type===emphasis;
  const front=emphasis==='all'?[]:points.filter(primary);
  const rest=emphasis==='all'?points:points.filter(item=>!primary(item));
  // Focused locations get their own finer grid. Only merge focus & context
  // representatives when they would collide on screen.
  const clusters=[...clusterPoints(rest,emphasis==='all'?cellSize:cellSize*1.2),...clusterPoints(front,Math.max(30,cellSize*.55))];
  for(const c of clusters)c.focusCount=emphasis==='all'?0:c.items.reduce((n,item)=>n+Number(primary(item)),0);
  // The grid keeps collision checks local. Re-index merged representatives,
  // preserving every source ID and the focused representative's position.
  const cell=spacing||1,hash=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
  const grid=new Map(),active=new Set(),queue=[...clusters];
  const insert=c=>{const key=hash(c.sx,c.sy);let bucket=grid.get(key);if(!bucket){bucket=new Set();grid.set(key,bucket);}bucket.add(c);active.add(c);};
  const remove=c=>{grid.get(hash(c.sx,c.sy))?.delete(c);active.delete(c);};
  for(const c of queue){
    let merged=c;
    for(;;){let near=null;const cx=Math.floor(merged.sx/cell),cy=Math.floor(merged.sy/cell);
      for(let y=cy-1;y<=cy+1&&!near;y++)for(let x=cx-1;x<=cx+1&&!near;x++)for(const other of grid.get(x+','+y)||[]){if(Math.hypot(merged.sx-other.sx,merged.sy-other.sy)<spacing){near=other;break;}}
      if(!near)break;remove(near);
      const focus=merged.focusCount+near.focusCount,n=focus?merged.focusCount:merged.items.length,m=focus?near.focusCount:near.items.length;
      merged.sx=(merged.sx*n+near.sx*m)/(n+m);merged.sy=(merged.sy*n+near.sy*m)/(n+m);merged.focusCount=focus;
      for(const item of near.items)merged.items.push(item);
    }
    insert(merged);
  }
  return [...active];
}
export function markerLayout(scale,visibleCount,w,h,density='clean'){
  const base=scale<1.1?116:scale<2?90:scale<3.5?68:scale<6?51:40;
  // Use bigger cells for dense scenes, but don't over-cluster sparse filters.
  const sparse=visibleCount<35?.62:visibleCount<180?.8:1;
  const detail=density==='detail'?.72:density==='navigation'?1.38:1;
  const budgetCell=Math.sqrt(w*h/(density==='detail'?150:density==='navigation'?36:70));
  const cellSize=Math.max(36,Math.round(Math.min(density==='navigation'?175:130,Math.max(base*sparse*detail,visibleCount>500?budgetCell:0))));
  return {cellSize,spacing:density==='detail'?31:density==='navigation'?44:35};
}
export const mapGroupColor=info=>atlasGroupColor(info.type,CATEGORY_COLORS[info.iconType]||CATEGORY_COLORS.other);
export function clusterComposition(items,emphasis='all'){
  const groups=new Map();
  for(const item of items){const info=item.info||atlasGroupInfo(item.p),id=info.type;
    const group=groups.get(id)||{id,label:info.label,color:mapGroupColor(info),glyph:info.glyph,count:0,rank:info.rank};group.count++;groups.set(id,group);}
  const result=[...groups.values()].sort((a,b)=>(a.id===emphasis?-1:b.id===emphasis?1:0)||b.count-a.count||a.rank-b.rank);
  // Reserve the ring for the strongest signals, and combine the remainder.
  // The complete composition remains available in the cluster list.
  const segments=result.length<=5?result:[...result.slice(0,4),{id:'mixed',label:'Other categories',color:'#a4aaa4',count:result.slice(4).reduce((n,g)=>n+g.count,0)}];
  return {groups:result,segments,total:items.length,foreground:emphasis==='all'?items.length:groups.get(emphasis)?.count||0};
}
function smallMarker(ctx,item,r,alpha,found=false){
  const {p,sx:x,sy:y,info}=item,color=mapGroupColor(info||atlasGroupInfo(p));ctx.save();
  ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  ctx.strokeStyle='#fff5dc';ctx.lineWidth=1.25;ctx.stroke();
  if(found){ctx.beginPath();ctx.moveTo(x-r*.5,y);ctx.lineTo(x-r*.1,y+r*.42);ctx.lineTo(x+r*.58,y-r*.5);ctx.stroke();}
  ctx.restore();
}
export function clusterDisplayCount(composition,emphasis='all'){
  return emphasis!=='all'&&composition.foreground>0?composition.foreground:composition.total;
}
function clusterMarker(ctx,x,y,r,composition,emphasis='all',backgroundOpacity=.30,navigation=false){
  const {segments,total,foreground}=composition,highlight=emphasis==='all'||foreground>0;
  const primary=emphasis==='all'?null:composition.groups.find(g=>g.id===emphasis);
  const displayed=clusterDisplayCount(composition,emphasis);
  ctx.save();ctx.globalAlpha=navigation?(highlight?.72:.34):highlight?.95:Math.min(.65,backgroundOpacity+.18);
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=primary?.color||'#243e3a';ctx.fill();ctx.strokeStyle='#fff3d7';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
  let angle=-Math.PI/2;
  for(const group of segments){
    const end=angle+2*Math.PI*group.count/total;
    const alpha=navigation?.52:emphasis==='all'||group.id===emphasis?.96:backgroundOpacity+.15;
    ctx.save();ctx.globalAlpha=Math.min(1,alpha);ctx.beginPath();ctx.arc(x,y,r-2,angle,end);ctx.lineWidth=3.2;ctx.lineCap='butt';ctx.strokeStyle=group.color;ctx.stroke();ctx.restore();angle=end;
  }
  ctx.save();ctx.globalAlpha=highlight?1:Math.min(.8,backgroundOpacity+.30);
  if(primary&&displayed===1){drawGlyph(ctx,primary.glyph,x,y,Math.min(14,r*1.3));}
  else{ctx.font=`700 ${displayed>999?9:displayed>99?10:11}px DM Sans, Arial, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9eb';ctx.fillText(displayed>999?'999+':String(displayed),x,y+.3);}
  ctx.restore();
}
function compass(ctx,w,h){const x=32,y=43,r=18;ctx.save();ctx.strokeStyle='#f7ecd0';ctx.fillStyle='#f7ecd0';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();for(let i=0;i<4;i++){ctx.save();ctx.translate(x,y);ctx.rotate(i*Math.PI/2);ctx.beginPath();ctx.moveTo(0,-23);ctx.lineTo(3,0);ctx.lineTo(0,5);ctx.lineTo(-3,0);ctx.closePath();ctx.fillStyle=i%2?'#e0d4b5':'#fff4d9';ctx.fill();ctx.restore();}ctx.font='700 11px Fraunces, Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.strokeStyle='#285758';ctx.strokeText('N',x,y-31);ctx.fillStyle='#fff4d9';ctx.fillText('N',x,y-31);ctx.restore();}
function scaleBar(ctx,scale,w,h){if(!Number.isFinite(scale)||scale<=0)return;const desired=88/scale*32,power=10**Math.floor(Math.log10(desired));const factor=desired/power;const units=(factor>=5?5:factor>=2?2:1)*power;const px=units/32*scale;const x=18,y=h-22;ctx.save();ctx.lineWidth=3;ctx.strokeStyle='#264b49';ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x,y);ctx.lineTo(x+px,y);ctx.lineTo(x+px,y-5);ctx.stroke();ctx.lineWidth=1.4;ctx.strokeStyle='#fff2d7';ctx.stroke();ctx.font='700 10px DM Sans, Arial, sans-serif';ctx.textBaseline='bottom';ctx.textAlign='left';ctx.strokeStyle='#285758';ctx.lineWidth=3;ctx.strokeText(`${Math.round(units)} game units`,x,y-7);ctx.fillStyle='#fff4d9';ctx.fillText(`${Math.round(units)} game units`,x,y-7);ctx.restore();}
// Labels are taken from the retained community dataset. For local areas only,
// independently named business branches can provide a rough location anchor;
// do not turn those names into claimed boundaries or official county names.
const labelCache=new WeakMap();
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};
const center=coords=>{const x=median(coords.map(q=>q[0])),y=median(coords.map(q=>q[1]));return coords.reduce((best,q)=>Math.hypot(q[0]-x,q[1]-y)<Math.hypot(best[0]-x,best[1]-y)?q:best,coords[0]);};
export function placeLabels(data){
  if(labelCache.has(data))return labelCache.get(data);
  const districts=(data.geometry?.labels||[]).map(l=>({...l,level:'district',approx:false}));
  const names=new Set(districts.map(l=>l.name.toLowerCase()));
  const areas=new Map(),regionPoints=new Map(),landmarks=[];
  const eligible=new Set(['shopping','food','service','landmark','recreation','transit']);
  for(const p of data.points||[]){
    if(!isAligned(p))continue;const q=projectPoint(p);if(!q)continue;
    if(p.region&&p.region!=='Other Leonida'){const group=regionPoints.get(p.region)||[];group.push(q);regionPoints.set(p.region,group);}
    if(p.metadata?.category==='native_waink_landmarks'&&p.name&&!/unidentified|community member/i.test(p.name))landmarks.push({name:p.name,x:q[0],y:q[1],level:'landmark',approx:false});
    if(!eligible.has(p.type))continue;const parts=p.name?.split(' - ');if(parts?.length!==2)continue;
    const name=parts[1].trim();if(!/^[A-Za-z][A-Za-z .’'-]{2,32}$/.test(name)||names.has(name.toLowerCase())||name===p.region||name===p.district)continue;
    const key=[p.region,p.district,name].join('|'),group=areas.get(key)||{name,region:p.region,district:p.district,branches:new Map()};
    const business=parts[0].trim().toLowerCase().replace(/\s+/g,' ');if(!group.branches.has(business))group.branches.set(business,q);areas.set(key,group);
  }
  const regions=[...regionPoints].filter(([name,q])=>q.length>=3).map(([name,q])=>{
    const label=districts.find(d=>d.name===name),[x,y]=label?[label.x,label.y]:center(q);return {name,x,y,level:'region',approx:!label};
  });
  const local=[...areas.values()].flatMap(a=>{
    const coords=[...a.branches.values()];if(coords.length<2||new Set(coords.map(q=>q.map(v=>v.toFixed(2)).join(','))).size<2)return [];
    const [x,y]=center(coords);
    if(Math.max(...coords.map(q=>Math.hypot(q[0]-x,q[1]-y)))>48)return [];
    return [{name:a.name,x,y,level:'local',approx:true,support:coords.length,region:a.region,district:a.district}];
  }).sort((a,b)=>b.support-a.support||a.name.localeCompare(b.name));
  const result={regions,districts,local,landmarks};labelCache.set(data,result);return result;
}
export function labelLevel(scale){return scale<1.1?'region':scale<2.1?'district':scale<3.5?'local':'landmark';}
function drawPlaceLabels(ctx,labels,xy,scale,w,h,markers,layers,navigation=false){
  const level=labelLevel(scale);const candidates=level==='region'?(labels.regions.length?labels.regions:labels.districts):[
    ...labels.districts,...labels.regions.filter(l=>!labels.districts.some(d=>d.name===l.name)),
    ...(['local','landmark'].includes(level)?labels.local:[]),
    ...(level==='landmark'&&layers.landmarks!==false&&!navigation?labels.landmarks:[])
  ];
  const used=[];const markerBoxes=markers.map(p=>{const r=p.visualR||p.r;return {minX:p.sx-r,maxX:p.sx+r,minY:p.sy-r,maxY:p.sy+r};});
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const l of candidates){
    const [x,y]=xy([l.x,l.y]);if(x<8||x>w-8||y<8||y>h-8)continue;
    const major=l.level==='region'||l.level==='district',size=l.level==='region'?15:l.level==='district'?14:l.level==='local'?12:11;
    const label=(l.approx?'≈ ':'')+(major?l.name.toUpperCase():l.name);
    ctx.font=`700 ${size}px ${major?'Fraunces, Georgia, serif':'DM Sans, Arial, sans-serif'}`;
    const width=ctx.measureText(label).width+11,hh=size/2+5;
    let placement=null;
    for(const [ox,oy] of [[0,0],[0,-24],[0,24],[-26,0],[26,0],[0,-40],[0,40],[-26,-24],[26,24]]){
      const tx=x+ox,ty=y+oy,b={minX:tx-width/2,maxX:tx+width/2,minY:ty-hh,maxY:ty+hh};
      if(b.minX<8||b.maxX>w-8||b.minY<7||b.maxY>h-7||used.some(r=>overlaps(r,b)))continue;
      // Leave markers selectable and keep the label tethered to its source anchor.
      if(markerBoxes.some(r=>overlaps(r,b)))continue;
      placement={tx,ty,b};break;
    }
    if(!placement&&!navigation&&(major||l.level==='local')){const tx=Math.max(width/2+8,Math.min(w-width/2-8,x)),ty=y,b={minX:tx-width/2,maxX:tx+width/2,minY:ty-hh,maxY:ty+hh};if(!used.some(r=>overlaps(r,b)))placement={tx,ty,b};}
    if(!placement)continue;const {tx,ty,b}=placement;used.push(b);
    if(Math.hypot(tx-x,ty-y)>12){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.lineWidth=1;ctx.strokeStyle='#4b645f99';ctx.stroke();}
    ctx.lineWidth=major?4:3;ctx.strokeStyle='#fff4dc';ctx.strokeText(label,tx,ty);ctx.fillStyle=major?'#173c38':l.level==='local'?'#384e52':'#745129';ctx.fillText(label,tx,ty);
  }ctx.restore();return [...used,...markerBoxes];
}
// Street names are only derived from explicit, named source road features.
// Pick a long straight visible piece and reserve its label box; never infer road names from POIs.
export function roadLabelCandidates(roads,xy,scale,w,h,measure){
 const out=[];for(const road of roads){const name=typeof road.name==='string'?road.name.trim():'';const style=ROAD_STYLES[road.kind];if(!name||!style||scale<style.labelMin)continue;const width=measure(name)+12;
 let best=null;for(let i=1;i<road.coords.length;i++){const a=xy(road.coords[i-1]),b=xy(road.coords[i]);const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<width||best&&length<=best.length)continue;const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;let angle=Math.atan2(b[1]-a[1],b[0]-a[0]);if(angle>Math.PI/2)angle-=Math.PI;if(angle<-Math.PI/2)angle+=Math.PI;const hw=Math.abs(Math.cos(angle))*width/2+Math.abs(Math.sin(angle))*9,hh=Math.abs(Math.sin(angle))*width/2+Math.abs(Math.cos(angle))*9;const box={minX:x-hw,maxX:x+hw,minY:y-hh,maxY:y+hh};if(box.minX<8||box.maxX>w-8||box.minY<8||box.maxY>h-8)continue;best={name,length,x,y,angle,box,rank:ROAD_LEGEND.findIndex(([k])=>k===road.kind)};}if(best)out.push(best);}
 return out.sort((a,b)=>a.rank-b.rank||b.length-a.length);
}
function drawRoadLabels(ctx,roads,xy,scale,w,h,used){ctx.save();ctx.font='700 11px DM Sans, Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const drawn=[];for(const l of roadLabelCandidates(roads,xy,scale,w,h,n=>ctx.measureText(n).width)){if(used.some(b=>overlaps(b,l.box))||drawn.some(b=>b.name===l.name&&Math.hypot(b.x-l.x,b.y-l.y)<240))continue;used.push(l.box);drawn.push(l);ctx.save();ctx.translate(l.x,l.y);ctx.rotate(l.angle);ctx.strokeStyle='#fffdf2';ctx.lineWidth=4;ctx.strokeText(l.name,0,0);ctx.fillStyle='#343e36';ctx.fillText(l.name,0,0);ctx.restore();}ctx.restore();}
// Studio catalog shares the actual rendered source and inferred road identities.
export function studioRoadCatalog(indexed){
 if(indexed.studioCatalog)return indexed.studioCatalog;
 const review=roadReviewDraft(indexed.roads),suggestions=majorClassDraft(indexed.roads),rebuilt=roadContinuityLayer(indexed.roads);
 const roads=[...indexed.roads.map(r=>({...r,kind:review.classes.get(r)||rebuilt.classes.get(r)||suggestions.classes.get(r)||r.kind})),...review.patches,...suggestions.patches,...rebuilt.patches];
 return indexed.studioCatalog=new Map(roads.map(r=>[roadKey(r),r]));
}
export function publishedStudioEdits(geometry,indexed=mapIndex(geometry)){
 if(!geometry||!publishedStudio)return null;
 if(!('publishedStudio' in indexed)){try{indexed.publishedStudio=prepareStudioEdits(geometry,publishedStudio,studioRoadCatalog(indexed));}catch{indexed.publishedStudio=null;}}
 return indexed.publishedStudio;
}
function drawBaseGeometry(ctx,indexed,palette,layers,navigation,scale,w,h,xy,visible,studio){
  let ix=indexed.index;
  if(studio?.rings.size||studio?.hiddenShapes?.size){
    if(!studio.terrainIndex){
      const replace=(layer,polys)=>polys.map((p,i)=>{
        if(studio.hiddenShapes?.has(layer+':'+i))return null;
        let changed=false;const rings=p.rings.flatMap((r,j)=>{if(studio.hiddenShapes?.has('hole:'+layer+':'+i+':'+j)){changed=true;return [];}const edit=studio.rings.get(layer+':'+i+':'+j);if(!edit)return [r];changed=true;return [edit.ring];});
        for(const h of studio.mergedHoles||[])if(h.placement==='hole:'+layer+':'+i){changed=true;rings.push(...h.rings);}
        return changed?{...p,rings,areas:rings.map(ringArea),b:rings.reduce((b,r)=>addBounds(b,boundsOf(r)),boundsOf(rings[0]))}:p;
      }).filter(Boolean);
      const land=replace('land',indexed.land),surface=replace('surface',indexed.surface),buildings=replace('buildings',indexed.buildings);
      for(const p of studio.mergedBase||[]){const poly={...p,layer:p.fill,areas:p.rings.map(ringArea)};(p.placement==='land'?land:p.placement==='buildings'?buildings:surface).push(poly);}
      studio.terrainIndex={...ix,buildings:spatialIndex(buildings),land:spatialIndex(land),inland:spatialIndex(land.flatMap(p=>p.rings.slice(1).map(r=>({rings:[r],b:boundsOf(r)})))),surface:Object.fromEntries(['shallow',...SURFACE_ORDER].map(layer=>[layer,spatialIndex(surface.filter(p=>p.layer===layer))]))};
    }
    ix=studio.terrainIndex;
  }
  ctx.fillStyle=palette.water;ctx.fillRect(0,0,w,h);
  if(layers.terrain){ctx.fillStyle=palette.inland;for(const p of ix.inland.query(visible))drawPoly(ctx,p,xy);ctx.fillStyle=palette.shallow;for(const p of ix.surface.shallow.query(visible))drawPoly(ctx,p,xy);}
  ctx.fillStyle=layers.terrain?palette.land:palette.neutral;for(const p of ix.land.query(visible))drawPoly(ctx,p,xy,'#68867588',scale);
  if(layers.landRepairs!==false)for(const p of indexed.repairs.patches)if(overlaps(p.b,visible))drawPoly(ctx,p,xy);
  if(layers.terrain){for(const layer of SURFACE_ORDER){ctx.fillStyle=palette[layer];for(const p of ix.surface[layer].query(visible))drawPoly(ctx,p,xy);if(layer==='urban')if(layers.landRepairs!==false)for(const p of indexed.repairs.patches)if(overlaps(p.b,visible))drawPoly(ctx,p,xy);}}
  if(layers.buildings!==false&&(scale>=1.8||layers.allRoads)){ctx.fillStyle=palette.building;for(const p of ix.buildings.query(visible))if(layers.allRoads||(p.areas[0]*scale*scale>=3))drawPoly(ctx,p,xy,scale>=4?'#675b504d':null,scale);}
  for(const p of studio?.terrain||[])if((p.fill!=='building'||(layers.buildings!==false&&(scale>=1.8||layers.allRoads)))&&overlaps(p.b,visible)){ctx.fillStyle=palette[p.fill];drawPoly(ctx,p,xy);}
  if(layers.roads!==false){
  const factor=Math.min(1.65,Math.max(.72,Math.sqrt(scale)));
  if(!layers.originalRoads)for(const l of indexed.repairs.crossings)if(overlaps(l.b,visible))stroke(ctx,l.coords,xy,2.2*factor,'#887b63',[3,2]);
  const baseVisible=ix.roads.query(visible),groups=new Map();
  const review=!layers.originalRoads&&layers.reviewedRoadDraft?roadReviewDraft(indexed.roads):null;
  const suggestions=!layers.originalRoads&&(layers.majorClassDraft||layers.crossClassGaps)?majorClassDraft(indexed.roads):null;
  const rebuilt=!layers.originalRoads&&layers.reconstructedRoads?roadContinuityLayer(indexed.roads):null;
  let visibleRoads=review||suggestions||rebuilt?baseVisible.map(r=>{const kind=review?.classes.get(r)||rebuilt?.classes.get(r)||(layers.majorClassDraft?suggestions?.classes.get(r):null);return kind&&kind!==r.kind?{...r,kind,continuous:true}:r;}):baseVisible;
  if(review)for(const p of review.patches)if(overlaps(p.b,visible))visibleRoads.push(p);
  if(layers.majorClassDraft&&suggestions)for(const p of suggestions.patches)if(overlaps(p.b,visible))visibleRoads.push(p);
  if(rebuilt?.valid)visibleRoads.push(...rebuilt.index.query(visible));
  if(studio?.roads.size&&!layers.originalRoads)visibleRoads=visibleRoads.flatMap(r=>applyStudioRoad(r,studio));
  if(studio?.links.length&&!layers.originalRoads)visibleRoads=[...visibleRoads,...studio.links.filter(r=>overlaps(r.b,visible))];
  // Quantize widths so compact ramps can share a path/stroke instead of drawing
  // thousands of independent strokes. Draw low-priority/compact paths first.
  for(const kind of ['minor','street','main','highway']){
    const normal=roadStyle(kind,scale,navigation,layers.allRoads);
    const style=normal||roadStyle(kind,scale,navigation,true);
    for(const l of visibleRoads){if(l.kind!==kind||l.uncertain||(!normal&&(!l.link||rebuilt?.valid)))continue;
      // Uniform hierarchy eliminates the narrow, dark breaks created by short
      // source subdivisions. At overview, reduce the whole network equally.
      const w=rebuilt?.valid?style.width*Math.min(1,Math.max(.70,Math.sqrt(scale)*1.12)):(l.continuous?style.width:compactRoadWidth(kind,l.length,scale,style.width));
      const width=Math.max(.65,Math.round(w*4)/4);
      const key=kind+'|'+width;let group=groups.get(key);if(!group){group={style,width,kind,lines:[]};groups.set(key,group);}group.lines.push(l);}
  }
  const ordered=[...groups.values()].sort((a,b)=>['minor','street','main','highway'].indexOf(a.kind)-['minor','street','main','highway'].indexOf(b.kind)||a.width-b.width);
  // Build the paths once. In the rebuilt network, paint all casings before
  // all interiors so the outline of a neighboring class cannot stamp dark
  // caps across a junction. Higher road classes are still filled last.
  for(const g of ordered){
    const target=typeof Path2D==='function'?new Path2D():null;
    g.trace=pen=>{for(const l of g.lines)for(const part of l.parts)path(pen,displayLine(part,scale),xy);};
    if(target)g.trace(target);g.shape=target;
  }
  const paint=(g,edge)=>{
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.lineWidth=edge?g.width:Math.max(.48,g.width*(1-2*g.style.casing/g.style.width));
    ctx.strokeStyle=edge?g.style.edge:g.style.fill;
    if(g.shape)ctx.stroke(g.shape);else{ctx.beginPath();g.trace(ctx);ctx.stroke();}
  };
  if(rebuilt?.valid){for(const edge of [true,false])for(const g of ordered)paint(g,edge);}
  else for(const kind of ['minor','street','main','highway']){const batches=ordered.filter(g=>g.kind===kind);for(const edge of [true,false])for(const g of batches)paint(g,edge);}
  if(layers.isolatedRoads){ctx.beginPath();for(const l of visibleRoads)if(l.uncertain)path(ctx,displayLine(l,scale),xy);ctx.lineWidth=1.15;ctx.strokeStyle='#786f64';ctx.lineCap='butt';ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);}
  // Lazily index the review overlay only when a player asks for it. Use
  // hollow marks, not line segments: these are not validated road links.
  if(layers.roadGaps&&scale>=1.5){
    indexed.gapIndex??=spatialIndex(candidateRoadGaps(indexed.roads));
    ctx.save();ctx.strokeStyle='#a02670';ctx.lineWidth=2;ctx.fillStyle='#fff5df';
    for(const g of indexed.gapIndex.query(visible)){const [x,y]=xy(g.p);ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();ctx.stroke();}
    ctx.restore();
  }
  if(layers.crossClassGaps&&scale>=1.5&&suggestions){
    ctx.save();ctx.strokeStyle='#b85a20';ctx.lineWidth=2;ctx.fillStyle='#fff5df';
    for(const g of suggestions.cross){const p=[(g.ends[0][0]+g.ends[1][0])/2,(g.ends[0][1]+g.ends[1][1])/2];if(p[0]<visible.minX||p[0]>visible.maxX||p[1]<visible.minY||p[1]>visible.maxY)continue;const [x,y]=xy(p);ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();ctx.stroke();}
    ctx.restore();
  }
  if(scale>.85&&!navigation){ctx.beginPath();for(const l of ix.rails.query(visible))path(ctx,displayLine(l,scale),xy);ctx.lineWidth=1.15*factor;ctx.strokeStyle='#536d65';ctx.setLineDash([2,3]);ctx.stroke();ctx.setLineDash([]);}
  }
  if(layers.districts!==false&&scale>=1.1&&!navigation){
    ctx.save();ctx.lineWidth=1.2;ctx.strokeStyle='#635381a0';ctx.setLineDash([5,4]);ctx.beginPath();
    for(const d of ix.districts.query(visible))for(let i=0;i<d.rings.length;i++){if(d.areas[i]*scale*scale<240)continue;path(ctx,d.rings[i],xy);ctx.closePath();}
    ctx.stroke();ctx.restore();
  }
}
export function drawMapScene(canvas,data,view,{points=data.points,route=null,selected=null,origin=null,mode='atlas',showPins=true,found=new Set(),nextId=null}={}){
  if(!canvas)return;const rect=canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return;const dpr=Math.min(2,globalThis.window?.devicePixelRatio||1),w=rect.width,h=rect.height;const W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(dpr,0,0,dpr,0,0);const indexed=mapIndex(data.geometry);const pointData=projectedPoints(data.points),geo=Boolean(indexed&&Number.isFinite(indexed.bounds.minX)&&pointData.aligned);
  const rawBounds=geo?indexed.bounds:pointData.items.length?pointData.bounds:{minX:0,minY:0,maxX:100,maxY:100};const {scale,xy,invert}=mapTransform(rawBounds,w,h,view);const visible=boundsOf([invert(-18,-18),invert(w+18,h+18)]);const layers=view.layers||{route:true,objectives:true,points:true,terrain:true};
  const navigation=Boolean(view.navigation),palette=navigation?NAVIGATION_PALETTE:TERRAIN_PALETTE;
  const studio=geo?(view.studioEdits===undefined?publishedStudioEdits(data.geometry,indexed):view.studioEdits):null;
  // Culling and rasterization are independent of markers and mission state.
  if(geo){
    const style=[studio?.key,navigation,layers.terrain,layers.buildings,layers.roads,layers.districts,layers.isolatedRoads,layers.landRepairs,layers.allRoads,layers.roadGaps,layers.reconstructedRoads,layers.originalRoads,layers.reviewedRoadDraft,layers.majorClassDraft,layers.crossClassGaps].join('|');
    const cached=cachedBasemap(canvas,ctx,{geometry:data.geometry,w,h,dpr,scale,invert,style,interacting:view.interacting},(base,bw,bh,bxy,bounds)=>drawBaseGeometry(base,indexed,palette,layers,navigation,scale,bw,bh,bxy,bounds,studio));
    if(!cached)drawBaseGeometry(ctx,indexed,palette,layers,navigation,scale,w,h,xy,visible,studio);
  }else{ctx.fillStyle='#e9dfc4';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#c8c0a8';ctx.lineWidth=.6;for(let x=0;x<w;x+=35){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<h;y+=35){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}}
  view.drawn=[];if(showPins&&layers.points){
    const rendered=[];for(const {p,q,info,aligned} of projectedPoints(points).index.query(visible)){if(geo&&!aligned)continue;const [sx,sy]=xy(q);
      if(sx<0||sx>w||sy<0||sy>h||p.id===selected)continue;rendered.push({p,sx,sy,info});
    }
    const emphasis=mode==='atlas'?view.emphasis||'all':'all',backgroundOpacity=Math.max(.12,Math.min(.75,Number(view.backgroundOpacity)||.30));
    const {cellSize,spacing}=markerLayout(scale,rendered.length,w,h,navigation?'navigation':view.density);
    const clusters=markerClusters(rendered,cellSize,spacing,emphasis).map(c=>({...c,composition:clusterComposition(c.items,emphasis)}));
    // Dim secondary markers first; focused items and mixed clusters remain on top.
    clusters.sort((a,b)=>Number(a.composition.foreground>0)-Number(b.composition.foreground>0));
    for(const c of clusters){
      const {items,sx,sy,composition}=c,count=items.length,focused=emphasis==='all'||composition.foreground>0;
      if(count===1){
        const item=items[0],p=item.p,showIcon=focused&&(!navigation||emphasis!=='all'&&scale>=3||rendered.length<12)&&(emphasis!=='all'||scale>=2.1||rendered.length<35||view.density==='detail');
        // Background categories are compact translucent dots, not hidden.
        if(showIcon){const r=scale>4?13:11;drawMapIcon(ctx,p,sx,sy,r,mapGroupColor(item.info),found.has(p.id));view.drawn.push({id:p.id,sx,sy,r:Math.max(16,r+4),visualR:r+2});}
        else{const r=navigation?focused?5:3.5:focused?6:4.8;smallMarker(ctx,item,r,navigation?focused?.68:backgroundOpacity*.7:focused?.91:backgroundOpacity,found.has(p.id));view.drawn.push({id:p.id,sx,sy,r:navigation?17:14,visualR:r+1});}
      }else{
        // A small count and a color-composition ring replace stacks of icons.
        const displayCount=clusterDisplayCount(composition,emphasis),r=displayCount>999?15:displayCount>99?14:displayCount>9?12:11;
        clusterMarker(ctx,sx,sy,r,composition,emphasis,backgroundOpacity,navigation);
        view.drawn.push({cluster:true,ids:items.map(x=>x.p.id),sx,sy,r:r+4,visualR:r+1,spread:items.reduce((m,x)=>Math.max(m,Math.hypot(x.sx-sx,x.sy-sy)),0)});
      }
    }
  }
  if(geo&&layers.labels!==false&&!view.interacting){const reserved=drawPlaceLabels(ctx,placeLabels(data),xy,scale,w,h,view.drawn,layers,navigation);if(layers.roads!==false&&layers.streetNames!==false&&scale>=1.5)drawRoadLabels(ctx,indexed.index.roads.query(visible).flatMap(l=>applyStudioRoad(l,studio)).filter(l=>l.name&&!l.uncertain),xy,scale,w,h,reserved);}
  if(route&&layers.route){for(const leg of route.legs){const c=LEG_COLORS[leg.index%LEG_COLORS.length];if(leg.status==='routed'){for(const path of leg.roadPaths?.length?leg.roadPaths:[leg.path]){stroke(ctx,path,xy,navigation?9:8,'#fff8e3');stroke(ctx,path,xy,navigation?5.2:4.7,c);}for(const connector of [...(leg.connectors||[]),...(leg.junctionGaps||[])])stroke(ctx,connector,xy,2.5,c,[3,4]);}else{stroke(ctx,leg.path,xy,7,'#f7e7c5',[7,6]);stroke(ctx,leg.path,xy,3.3,'#a24726',[7,6]);}}}
  if(route&&layers.objectives){for(const [i,p] of route.waypoints.entries()){if(!p.projected)continue;const [sx,sy]=xy(p.projected);if(sx<0||sx>w||sy<0||sy>h)continue;const current=p.id===nextId,r=pin(ctx,sx,sy,p.name,current?'#ad3f18':'#b8441c',p.origin?'S':i+1-(route.waypoints[0]?.origin?1:0),{current,showLabel:current&&w>520});view.drawn.push({id:p.id,sx,sy:sy-13,r:r+7});}}
  if(selected){const p=pointData.byId.get(selected)?.p;const q=pointData.byId.get(selected)?.q;if(q&&(!geo||isAligned(p))){const [sx,sy]=xy(q);pin(ctx,sx,sy,p.name,mapGroupColor(atlasGroupInfo(p)),'•',{current:true,showLabel:true,glyph:iconKey(p)});view.drawn.push({id:p.id,sx,sy:sy-13,r:22});}}
  if(origin&&!route&&layers.objectives){const q=projectPoint(origin);if(q){const [sx,sy]=xy(q);pin(ctx,sx,sy,origin.name,'#245c55','S',{showLabel:w>520});}}
  compass(ctx,w,h);if(geo)scaleBar(ctx,scale,w,h);
}
export function zoomAt(view,multiplier,x,y,w,h){const old=view.zoom;view.zoom=Math.min(28,Math.max(.55,old*multiplier));const ratio=view.zoom/old;view.dx=x-w/2-(x-w/2-view.dx)*ratio;view.dy=y-h/2-(y-h/2-view.dy)*ratio;return view.zoom;}
export function bindMapCanvas(canvas,view,draw,onSelect,onCluster,onMapTap,editDrag){if(!canvas)return;
  let scheduled=false;const repaint=()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;draw();});};
  let settleTimer=null;const settle=()=>{clearTimeout(settleTimer);view.interacting=false;repaint();};
  const moving=()=>{view.interacting=true;clearTimeout(settleTimer);settleTimer=setTimeout(settle,120);repaint();};
  const pointers=new Map();let last=null,origin=null,hadMulti=false,moved=false,drag=null;
  const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  const pair=()=>{const [a,b]=pointers.values();return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:a;};
  canvas.addEventListener('keydown',e=>{const r=canvas.getBoundingClientRect(),step=55;const delta={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];if(delta){if(!view.panLocked){view.dx+=delta[0];view.dy+=delta[1];}}else if(['+','=','-'].includes(e.key))zoomAt(view,e.key==='-'?.8:1.25,r.width/2,r.height/2,r.width,r.height);else return;e.preventDefault();repaint();});
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(view.panLocked)return;const p=local(e),r=canvas.getBoundingClientRect();zoomAt(view,e.deltaY>0?.84:1.19,p.x,p.y,r.width,r.height);moving();},{passive:false});
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;const p=local(e);pointers.set(e.pointerId,p);canvas.setPointerCapture?.(e.pointerId);if(pointers.size===1){hadMulti=false;moved=false;origin=p;drag=view.panLocked?(editDrag?.start(p)??null):null;}else{hadMulti=true;if(drag!==null){editDrag?.end(drag,true,moved);drag=null;}}last=pair();});
  canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const p=local(e);pointers.set(e.pointerId,p);const now=pair();if(!last)return;const r=canvas.getBoundingClientRect();
    if(view.panLocked){if(pointers.size>=2||hadMulti){moved=true;}else if(Math.hypot(p.x-origin.x,p.y-origin.y)>3||moved){moved=true;if(drag!==null){editDrag?.move(drag,p);repaint();}}last=now;return;}
    if(pointers.size>=2){if(last.d>1&&now.d>1)zoomAt(view,now.d/last.d,last.x,last.y,r.width,r.height);view.dx+=now.x-last.x;view.dy+=now.y-last.y;moved=true;}else{const dx=now.x-last.x,dy=now.y-last.y;view.dx+=dx;view.dy+=dy;if(Math.hypot(dx,dy)>1)moved=true;}last=now;moving();});
  const end=(e,cancel=false)=>{if(!pointers.has(e.pointerId))return;const p=local(e);pointers.delete(e.pointerId);if(!pointers.size&&drag!==null){editDrag?.end(drag,cancel,moved);drag=null;}if(!cancel&&!moved&&!hadMulti&&!pointers.size){const hit=[...view.drawn].reverse().reduce((best,a)=>{const d=Math.hypot(a.sx-p.x,a.sy-p.y);return d<=(a.r||15)&&(!best||d<best.d)?{...a,d}:best;},null);if(hit?.cluster){const r=canvas.getBoundingClientRect();if(view.zoom<27&&hit.spread>2){zoomAt(view,1.85,hit.sx,hit.sy,r.width,r.height);repaint();}onCluster?.(hit.ids);}else if(hit?.id)onSelect?.(hit.id);else onMapTap?.(p);}last=pointers.size?pair():null;if(!pointers.size&&view.interacting)settle();};
  canvas.addEventListener('pointerup',e=>end(e));canvas.addEventListener('pointercancel',e=>end(e,true));canvas.addEventListener('lostpointercapture',e=>end(e,true));
}
