// Display/route quality overlay for specific disconnected source components.
// Fingerprints identify the original permitted community vectors, not new roads.
// These were reviewed against source topology and the player's screenshots,
// not verified as nonexistent in the game. Retain all original coordinates.
export function geometryFingerprint(coords){
  let h=2166136261;
  for(const c of JSON.stringify(coords))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return h.toString(16);
}
const reviewedAirport=new Set(['3f2fb9a4','c50c1d0c','dddaf36','7b2761a6','74aa8763','d89e70e0','1538e5bc','f2bba763','b9938b0b','a7173595','a98bcd2','614b75ec','50713043']);
const reviewedGloriana=new Set(['eb4384b','c083080f','9cc23eb5','eb70a757']);
const within=([x,y],a,b,c,d)=>x>=a&&x<=c&&y>=b&&y<=d;
const qualityCache=new WeakMap();
export function reviewedRoadFragment(road){
  if(!road?.coords?.length)return null;
  if(qualityCache.has(road))return qualityCache.get(road);
  const first=road.coords[0];let result=null;
  if(within(first,415,515,460,555)&&reviewedAirport.has(geometryFingerprint(road.coords)))result='Airport: disconnected community road detail';
  else if(within(first,512,542,553,580)&&reviewedGloriana.has(geometryFingerprint(road.coords)))result='Gloriana Key: disconnected community road detail';
  qualityCache.set(road,result);return result;
}
export function roadLength(coords){let length=0;for(let i=1;i<coords.length;i++)length+=Math.hypot(coords[i][0]-coords[i-1][0],coords[i][1]-coords[i-1][1]);return length;}
// Short source highway sections are drawn more lightly when their length
// approaches casing width. This retains ramps and parallel geometry without
// assigning a made-up road class, smoothing unrelated roads together, or
// widening every tiny source subdivision into a gold blob.
export function compactRoadWidth(kind,length,scale,width){
  if(kind!=='highway'&&kind!=='main')return width;
  const floor=kind==='highway'?.56:.72;
  const ratio=length*scale/(Math.max(1,width)*6);
  return width*Math.min(1,Math.max(floor,ratio));
}
