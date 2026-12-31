import data from './road-continuity-data.js';
import {geometryFingerprint,roadLength} from './map-quality.js';
import {spatialIndex} from './map-performance.js';
export const roadSignature=roads=>geometryFingerprint(roads.map(r=>[r.kind,r.coords]));
const cache=new WeakMap();
export function roadContinuityLayer(roads){
 if(cache.has(roads))return cache.get(roads);
 const valid=roads.length===data.sourceCount&&roadSignature(roads)===data.signature;
 const classes=new Map(valid?data.classes.map(([i,kind])=>[roads[i],kind]):[]);
 const patches=valid?data.patches.map(([coords,kind,reason])=>({coords,kind,reason,b:{minX:Math.min(coords[0][0],coords[1][0]),maxX:Math.max(coords[0][0],coords[1][0]),minY:Math.min(coords[0][1],coords[1][1]),maxY:Math.max(coords[0][1],coords[1][1])},parts:[{coords}],length:roadLength(coords),link:true,continuous:true,draft:true})): [];
 const result={classes,patches,index:spatialIndex(patches),valid,stats:valid?data.stats:null};cache.set(roads,result);return result;
}
