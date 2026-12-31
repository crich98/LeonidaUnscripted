const CACHE='leonida-unscripted-v0.6.11';
const ASSETS=['index.html','studio.html','studio.css','src/studio.js','src/studio-edits.js','src/studio-topology.js','src/studio-published.js','src/building-footprints.js','styles.css','manifest.webmanifest','data-cache.json','src/app.js','src/spawn-access.js','src/core.js','src/data.js','src/map-engine.js','src/map-view.js','src/map-repairs.js','src/map-performance.js','src/map-quality.js','src/road-review-draft.js','src/road-continuity-layer.js','src/road-continuity-data.js','src/road-class-audit.js','src/road-review-feedback.js','src/map-icons.js','src/location-details.js','src/scenarios.js','src/difficulty.js','src/director-engine.js','src/adaptive-director.js','src/mission-progress.js','src/progress-import.js','src/atlas-filters.js','assets/icons/icon-64.png','assets/icons/icon-192.png','assets/icons/icon-512.png','assets/fonts/Fraunces_700Bold.ttf','assets/fonts/Fraunces_400Regular_Italic.ttf','assets/fonts/DMSans_400Regular.ttf','assets/fonts/DMSans_700Bold.ttf','assets/fonts/BarlowCondensed_700Bold.ttf'];
const scope=self.registration.scope;
const studioVersioned=['src/app.js','studio.css','src/studio.js','src/map-view.js','src/studio-edits.js','src/studio-topology.js'].map(p=>p+'?v=0.6.11');
const known=new Set([...ASSETS,...studioVersioned].map(p=>new URL(p,scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...known])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('leonida-unscripted-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(scope))return;
  if(req.mode!=='navigate'&&!known.has(url.href))return;
  const navFile=[new URL('studio.html',scope).pathname,new URL('studio',scope).pathname].includes(url.pathname)?'studio.html':'index.html';
  if(req.mode==='navigate'&&url.pathname!==new URL(scope).pathname&&url.pathname!==new URL(navFile,scope).pathname&&url.pathname!==new URL('studio',scope).pathname)return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    try{const res=await fetch(req);if(res.ok)await cache.put(req.mode==='navigate'?new URL(navFile,scope).href:req,res.clone());return res;}
    catch{return (await cache.match(req.mode==='navigate'?new URL(navFile,scope).href:req))||Response.error();}
  }));
});
