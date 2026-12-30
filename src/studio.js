import {drawMapScene,makeView,mapIndex,mapTransform,studioRoadCatalog,publishedStudioEdits,bindMapCanvas,zoomAt} from './map-view.js?v=0.6.8';
import {emptyStudio,prepareStudioEdits,roadKey,nearestStudioRoads,terrainJoinRing,STUDIO_KEY} from './studio-edits.js?v=0.6.8';
import {geometryFingerprint} from './map-quality.js';
import {boundsOf} from './map-engine.js';
import {spatialIndex} from './map-performance.js';
const $=id=>document.getElementById(id),canvas=$('studio-canvas'),view=makeView('atlas');
Object.assign(view.layers,{points:false,route:false,objectives:false,allRoads:true,isolatedRoads:true,districts:false});
let data,index,catalog,roadIndex,boundaryIndex,base,raw,prepared,undo=[],redo=[],tool='road',candidates=[],selection=null,boundaries=[],boundary=null,vertices=[],vertexHistory=[],vertexMode='add',moving=-1,editingId=null,joinScale=1;
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const clone=o=>JSON.parse(JSON.stringify(o));
const status=m=>{$('save-status').textContent=m;};
const error=m=>{$('error').textContent=m||'';};
const transform=()=>mapTransform(index.bounds,canvas.clientWidth,canvas.clientHeight,view);
const box=(p,d)=>({minX:p[0]-d,minY:p[1]-d,maxX:p[0]+d,maxY:p[1]+d});
const round=p=>p.map(v=>Math.round(v*10000)/10000);
const visiblePoints=ring=>ring.length>1&&ring[0].join(',')===ring.at(-1).join(',')?ring.slice(0,-1):ring;
function commit(edits){
 try{
  const next=prepareStudioEdits(data.geometry,{...raw,edits},catalog);
  undo.push(raw);redo=[];raw=next.raw;prepared=next;persist();error('');refresh();return true;
 }catch(e){error(e.message);return false;}
}
function rebuildBoundaries(){
 const bs=[];for(const layer of ['land','surface'])data.geometry[layer].forEach((p,polygon)=>p.rings.forEach((ring,ringIndex)=>{const key=layer+':'+polygon+':'+ringIndex;bs.push({key,layer,polygon,ringIndex,ring,b:boundsOf(prepared.rings.get(key)?.ring||ring)});}));boundaryIndex=spatialIndex(bs);
}
function persist(){rebuildBoundaries();try{localStorage.setItem(STUDIO_KEY,JSON.stringify(raw));status('Draft saved on this device');}catch{status('Storage unavailable — export before closing');}}
function restore(v){raw=v;prepared=prepareStudioEdits(data.geometry,raw,catalog);clearSelection();persist();refresh();}
function clearSelection(){selection=null;candidates=[];boundary=null;boundaries=[];vertices=[];vertexHistory=[];moving=-1;editingId=null;vertexMode='add';}
function lockMap(locked){view.panLocked=locked;$('lock-map').checked=locked;canvas.dataset.locked=String(locked);}
function toolSelect(t){tool=t;if(t==='road'||t==='connect')$('show-roads').checked=true;if(t==='pan')lockMap(false);if(t==='boundary'||t==='join')lockMap(true);clearSelection();error('');refresh();}
function options(el,items,label){el.replaceChildren();if(!items.length){const o=new Option(label,'');el.add(o);el.disabled=true;}else{items.forEach((s,i)=>el.add(new Option(s,String(i))));el.disabled=false;}}
function rememberVertices(){vertexHistory.push(clone(vertices));if(vertexHistory.length>100)vertexHistory.shift();}
function selectedBoundary(b){boundary=b;lockMap(true);editingId=prepared.rings.get(b.key)?.id||null;vertices=clone(prepared.rings.get(b.key)?.ring||visiblePoints(b.ring));vertexHistory=[];vertexMode='move';moving=-1;}
function selectionRoad(i){selection=candidates[i]||null;editingId=null;refresh();}
function nearestVertex(p,max){let i=-1,d=max;vertices.forEach((q,j)=>{const dist=Math.hypot(p[0]-q[0],p[1]-q[1]);if(dist<d){d=dist;i=j;}});return i;}
function joinRing(){return terrainJoinRing(vertices[0],vertices[1],Number($('join-width').value)/joinScale);}
function tap({x,y}){
 if(!raw||$('compare').checked||tool==='pan')return;
 const t=transform(),p=t.invert(x,y),tol=12/t.scale;
 error('');
 if(tool==='road'){
  if(!$('show-roads').checked){error('Show roads to select a road.');return;}
  if(t.scale<.75){error('Zoom in before selecting a road.');return;}
  candidates=nearestStudioRoads(roadIndex.query(box(p,tol)),p,tol);selectionRoad(0);return;
 }
 if(tool==='boundary'&&!boundary){
  if(t.scale<.75){error('Zoom in before selecting a boundary.');return;}
  // Rank by distance to the actual outline, not the polygon bounding box.
  const nearby=boundaryIndex.query(box(p,tol)).map(b=>({ ...b,coords:[...visiblePoints(prepared.rings.get(b.key)?.ring||b.ring),visiblePoints(prepared.rings.get(b.key)?.ring||b.ring)[0]]}));
  boundaries=nearestStudioRoads(nearby,p,tol).map(r=>r.road);
  if(boundaries.length)selectedBoundary(boundaries[0]);else error('No boundary nearby. Click a coastline or water edge, or use Draw land / water.');
  refresh();return;
 }
 if(tool==='join'){
  if(t.scale<.75){error('Zoom in before joining shapes.');return;}
  if(vertices.length===2){error('Save the join or undo a point to change the endpoints.');return;}
  if(!vertices.length)joinScale=t.scale;rememberVertices();vertices.push(round(p));refresh();return;
 }
 if(tool==='boundary'||tool==='terrain'||tool==='connect'){
  if(vertices.length>=6000){error('Point limit reached.');return;}
  if(vertexMode==='move'){
   if(moving<0){moving=nearestVertex(p,tol);if(moving<0)error('Click an existing visible vertex first.');else status('Click the new position for the selected point.');}
   else{rememberVertices();vertices[moving]=round(p);moving=-1;}
  }else if(vertexMode==='delete'){
   const i=nearestVertex(p,tol);if(i<0){error('Click a visible vertex to delete it.');return;}
   rememberVertices();vertices.splice(i,1);
  }else{
   let q=round(p);
   if(tool==='connect'){
    let dist=tol;for(const r of roadIndex.query(box(p,tol)))for(const pt of [r.coords[0],r.coords.at(-1)]){const d=Math.hypot(pt[0]-p[0],pt[1]-p[1]);if(d<dist){dist=d;q=[...pt];}}
   }
   rememberVertices();
   if(tool==='boundary'){const closed=[...vertices,vertices[0]],hit=nearestStudioRoads([{coords:closed}],p,Infinity)[0];vertices.splice(hit.edge+1,0,q);}else{vertices.push(q);}
  }
  refresh();
 }
}
function draw(){
 if(!data)return;
 view.studioEdits=$('compare').checked?base:prepared;view.layers.landRepairs=$('source-fixes').checked;view.layers.roads=$('show-roads').checked;
 drawMapScene(canvas,data,view,{points:[],showPins:false});
 if($('compare').checked)return;
 const t=transform(),ctx=canvas.getContext('2d'),W=canvas.clientWidth,H=canvas.clientHeight;
 const line=(points,closed=false)=>{if(!points.length)return;ctx.beginPath();ctx.moveTo(...t.xy(points[0]));points.slice(1).forEach(p=>ctx.lineTo(...t.xy(p)));if(closed)ctx.closePath();};
 ctx.save();
 if(selection&&tool==='road'&&view.layers.roads){
  const c=selection.road.coords,edge=$('road-scope').value==='edge';line(edge?c.slice(selection.edge,selection.edge+2):c);
  ctx.lineWidth=7;ctx.strokeStyle='#009caa';ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
 }
 if(tool==='join'&&vertices.length){
  if(vertices.length===2){try{line(joinRing(),true);ctx.fillStyle='#10a4ae66';ctx.fill();ctx.strokeStyle='#00bfcb';ctx.lineWidth=2.5;ctx.stroke();}catch{}}
  for(const p of vertices){const [x,y]=t.xy(p);ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle='#fff8e8';ctx.fill();ctx.strokeStyle='#007d8b';ctx.lineWidth=2;ctx.stroke();}
 }
 if(vertices.length&&['boundary','terrain','connect'].includes(tool)){
  line(vertices,tool!=='connect'&&vertices.length>=3);
  if(tool!=='connect'&&vertices.length>=3){ctx.fillStyle='#10a4ae33';ctx.fill();}
  ctx.strokeStyle='#00bfcb';ctx.lineWidth=2.5;ctx.stroke();
  // Only show the selected feature's vertices, cull offscreen and suppress
  // tightly overlapping handles at low zoom. Zoom in to access each vertex.
  const occupied=new Set();
  vertices.forEach((p,i)=>{const [x,y]=t.xy(p);if(x<-7||y<-7||x>W+7||y>H+7)return;const k=Math.floor(x/9)+':'+Math.floor(y/9);if(occupied.has(k)&&i!==moving)return;occupied.add(k);ctx.beginPath();ctx.arc(x,y,i===moving?6:3.6,0,Math.PI*2);ctx.fillStyle=i===moving?'#ef9b36':'#fff8e8';ctx.fill();ctx.strokeStyle='#007d8b';ctx.lineWidth=1.5;ctx.stroke();});
 }
 ctx.restore();
}
function refresh(){
 if(!raw)return;
 document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
 const titles={road:['Edit roads','Zoom in and click a road. Choose a type or remove the whole line or one segment.'],terrain:['Draw land or water','Click points around the missing land or unwanted water. Save to close and fill the shape.'],boundary:['Edit existing boundaries','Click a coastline, island or water edge to reveal its vertices. Map locks automatically. In Move point mode, drag a vertex or click it then click its new position.'],join:['Join shapes','Click just inside the first shape, then just inside the second. Choose a matching fill and adjust the connector width. Save to fill the gap without deleting either outline.'],connect:['Connect roads','Click an existing road endpoint, add bends if needed, then click the other endpoint. Nearby endpoints snap automatically.'],pan:['Inspect map','Drag to pan. Scroll or use +/− to zoom.']};
 $('tool-title').textContent=titles[tool][0];$('tool-help').textContent=titles[tool][1];$('road-controls').hidden=tool!=='road';
 $('shape-controls').hidden=!['terrain','boundary','connect','join'].includes(tool);$('fill-wrap').hidden=!['terrain','join'].includes(tool);$('join-width-wrap').hidden=tool!=='join';$('link-fill').hidden=tool!=='connect';$('boundary-picker').hidden=tool!=='boundary'||!boundaries.length;
 options($('road-candidates'),candidates.map(c=>c.road.kind+' · '+(c.road.name||roadKey(c.road))),'Click a road first');
 if(selection)$('road-candidates').value=String(candidates.indexOf(selection));
 $('road-info').textContent=selection?selection.road.coords.length+' points · segment '+(selection.edge+1)+' of '+(selection.road.coords.length-1)+(selection.road.draft?' · Estimated connection':' · Source geometry'):'No road selected';
 $('apply-road').disabled=!selection||$('compare').checked||!$('show-roads').checked;
 options($('boundary-candidates'),boundaries.map(b=>b.layer+' · '+(b.ringIndex?'inner water ring':'outer boundary')+' · '+b.ring.length+' points'),'Click a boundary');
 if(boundary&&boundaries.includes(boundary))$('boundary-candidates').value=String(boundaries.indexOf(boundary));
 $('vertex-status').textContent=tool==='join'?(vertices.length===0?'Choose the first shape':vertices.length===1?'Choose the second shape':'Preview ready — adjust width or save'):(boundary?boundary.layer+' boundary · ':'')+vertices.length+' points'+(moving>=0?' · click new position':'');
 $('vertex-tools').hidden=tool==='join'||tool==='boundary'&&!boundary;
 for(const m of ['add','move','delete'])$('vertex-'+m).setAttribute('aria-pressed',String(vertexMode===m));
 $('vertex-back').disabled=!vertexHistory.length;$('save-shape').disabled=vertices.length<(['connect','join'].includes(tool)?2:3)||tool==='boundary'&&!boundary||$('compare').checked;
 $('save-shape').textContent=tool==='join'?'Save join':tool==='connect'?'Save connection':tool==='boundary'?'Save boundary':'Save shape';
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;$('edit-count').textContent=raw.edits.length;
 const list=$('edit-list');list.replaceChildren();
 for(const e of [...raw.edits].reverse()){
  const row=document.createElement('div');row.className='studio-edit-row';
  const show=document.createElement('button');show.className='btn small';show.textContent=e.type==='road'?e.kind+' · '+e.road:e.type==='terrain'?e.fill+' polygon':e.type==='link'?e.kind+' connection':e.layer+' boundary';show.onclick=()=>inspectEdit(e);
  const del=document.createElement('button');del.className='btn small';del.textContent='×';del.setAttribute('aria-label','Remove edit');del.onclick=()=>{clearSelection();commit(raw.edits.filter(x=>x.id!==e.id));};row.append(show,del);list.append(row);
 }
 draw();
}
function inspectEdit(e){
 clearSelection();$('compare').checked=false;if(e.type==='road'||e.type==='link')$('show-roads').checked=true;
 let points;
 if(e.type==='road'){tool='road';const road=catalog.get(e.road);if(!road)return;selection={road,edge:e.start};candidates=[selection];editingId=e.id;$('road-kind').value=e.kind;$('road-scope').value=e.end-e.start===1?'edge':'whole';points=road.coords.slice(e.start,e.end+1);}
 else if(e.type==='ring'){tool='boundary';boundary={key:e.layer+':'+e.polygon+':'+e.ringIndex,layer:e.layer,polygon:e.polygon,ringIndex:e.ringIndex,ring:data.geometry[e.layer][e.polygon].rings[e.ringIndex]};boundaries=[boundary];selectedBoundary(boundary);points=vertices;}
 else{tool=e.type==='link'?'connect':'terrain';vertices=clone(e.coords||e.ring);editingId=e.id;if(e.type==='link')$('link-kind').value=e.kind;else $('terrain-kind').value=e.fill;points=vertices;}
 const b=boundsOf(points),cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2,r=Math.max(3,(b.maxX-b.minX)/2,(b.maxY-b.minY)/2)*1.3;
 Object.assign(view,{focus:{minX:cx-r,maxX:cx+r,minY:cy-r,maxY:cy+r},zoom:1,dx:0,dy:0});refresh();
}
async function init(){
 try{
  const response=await fetch('data-cache.json');if(!response.ok)throw Error('Atlas dataset could not be loaded.');
  data=await response.json();index=mapIndex(data.geometry);catalog=studioRoadCatalog(index);roadIndex=spatialIndex([...catalog.values()]);
  base=publishedStudioEdits(data.geometry,index)||prepareStudioEdits(data.geometry,emptyStudio(data.geometry),catalog);
  raw=clone(base.raw);
  try{const saved=localStorage.getItem(STUDIO_KEY);if(saved)raw=prepareStudioEdits(data.geometry,JSON.parse(saved),catalog).raw;}catch(e){error('Could not reopen previous draft: '+e.message+' Export from the matching version first.');}
  prepared=prepareStudioEdits(data.geometry,raw,catalog);
  rebuildBoundaries();status('Ready · local draft');refresh();
 }catch(e){status('Map unavailable');error(e.message);}
}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>toolSelect(b.dataset.tool));
$('road-candidates').onchange=e=>selectionRoad(Number(e.target.value));$('road-scope').onchange=draw;
$('boundary-candidates').onchange=e=>{selectedBoundary(boundaries[Number(e.target.value)]);refresh();};
$('apply-road').onclick=()=>{if(!selection)return;const r=selection.road,edge=$('road-scope').value==='edge';commit([...raw.edits.filter(e=>e.id!==editingId),{id:editingId||uid(),type:'road',road:roadKey(r),fingerprint:geometryFingerprint(r.coords),start:edge?selection.edge:0,end:edge?selection.edge+1:r.coords.length-1,kind:$('road-kind').value}]);};
for(const m of ['add','move','delete'])$('vertex-'+m).onclick=()=>{vertexMode=m; moving=-1;refresh();};
$('vertex-back').onclick=()=>{if(vertexHistory.length)vertices=vertexHistory.pop();moving=-1;refresh();};
$('cancel-shape').onclick=()=>{clearSelection();refresh();};
$('save-shape').onclick=()=>{let e;const id=editingId||uid();if(tool==='join'){try{e={id,type:'terrain',fill:$('terrain-kind').value,ring:joinRing()};}catch(err){error(err.message);return;}}else if(tool==='boundary'){if(!boundary)return;e={id,type:'ring',layer:boundary.layer,polygon:boundary.polygon,ringIndex:boundary.ringIndex,fingerprint:geometryFingerprint(boundary.ring),ring:vertices};}else if(tool==='connect')e={id,type:'link',kind:$('link-kind').value,coords:vertices};else e={id,type:'terrain',fill:$('terrain-kind').value,ring:vertices};if(commit([...raw.edits.filter(x=>x.id!==id),e])){clearSelection();refresh();}};
$('undo').onclick=()=>{if(undo.length){redo.push(raw);restore(undo.pop());}};$('redo').onclick=()=>{if(redo.length){undo.push(raw);restore(redo.pop());}};
$('lock-map').onchange=e=>lockMap(e.target.checked);$('join-width').oninput=e=>{$('join-width-value').textContent=e.target.value+' px';draw();};$('compare').onchange=refresh;$('source-fixes').onchange=draw;$('show-roads').onchange=refresh;
$('zoom-in').onclick=()=>{zoomAt(view,1.35,canvas.clientWidth/2,canvas.clientHeight/2,canvas.clientWidth,canvas.clientHeight);draw();};
$('zoom-out').onclick=()=>{zoomAt(view,1/1.35,canvas.clientWidth/2,canvas.clientHeight/2,canvas.clientWidth,canvas.clientHeight);draw();};
$('fit-map').onclick=()=>{Object.assign(view,{focus:null,zoom:1,dx:0,dy:0});draw();};
$('export').onclick=()=>{if(!raw)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(raw,null,2)],{type:'application/json'}));a.href=url;a.download='Leonida_Map_Studio_Edits.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);};
$('import').onchange=async e=>{if(!raw)return;try{const file=e.target.files[0];if(!file)return;if(file.size>8e6)throw Error('Edit file exceeds 8 MB.');const incoming=prepareStudioEdits(data.geometry,JSON.parse(await file.text()),catalog);if(commit(incoming.raw.edits))clearSelection();refresh();}catch(err){error(err.message);}finally{e.target.value='';}};
canvas.addEventListener('pointermove',e=>{if(!index)return;const r=canvas.getBoundingClientRect(),p=transform().invert(e.clientX-r.left,e.clientY-r.top);$('map-coords').textContent=p.map(v=>v.toFixed(2)).join(', ');});
const dragVertex={
 start({x,y}){if(!raw||$('compare').checked||!['boundary','terrain','connect'].includes(tool)||vertexMode!=='move')return null;const t=transform(),i=nearestVertex(t.invert(x,y),12/t.scale);return i<0?null:{i,before:clone(vertices),priorMoving:moving};},
 move(d,{x,y}){moving=d.i;vertices[d.i]=round(transform().invert(x,y));},
 end(d,cancel,didMove){if(!didMove&&!cancel)return;if(cancel){vertices=d.before;moving=d.priorMoving;}else{vertexHistory.push(d.before);if(vertexHistory.length>100)vertexHistory.shift();moving=-1;}refresh();}
};
bindMapCanvas(canvas,view,draw,null,null,tap,dragVertex);window.addEventListener('resize',draw);init();
